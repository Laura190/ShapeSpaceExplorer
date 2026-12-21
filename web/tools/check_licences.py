"""Check the licences of the converter's and viewer's dependencies (CI's licence report).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as A, 2026-12-21 (ticket F3).

Usage, from the repository root::

    web/converter/.venv/bin/python web/tools/check_licences.py python
    web/converter/.venv/bin/python web/tools/check_licences.py npm web/viewer

``python`` reads the metadata of every package installed for the interpreter that runs the script,
so run it with the converter's environment. ``npm`` reads ``package-lock.json``, which records
the licence of every package npm would install on any platform, development tools included, so
it needs no ``npm ci`` first.

Each licence is an SPDX expression such as ``MIT`` or ``Apache-2.0 OR BSD-2-Clause``. A package
passes when its expression is satisfied by the allow-list plus that package's exceptions: ``OR``
needs one side allowed, ``AND`` needs both. The allow-list, exceptions and corrections are in
``licence_policy.toml`` next to this script. Only the standard library is used; it needs
Python 3.11 or later (``tomllib``).

Exit status: 0 when every package passes, 1 when any does not, 2 when the input is unreadable.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tomllib
from collections import defaultdict
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from importlib import metadata
from pathlib import Path
from typing import Protocol

POLICY_FILE = Path(__file__).with_name("licence_policy.toml")
UNKNOWN = "UNKNOWN"

CLASSIFIER_TO_SPDX = {
    "License :: OSI Approved :: MIT License": "MIT",
    "License :: OSI Approved :: ISC License (ISCL)": "ISC",
    "License :: OSI Approved :: Mozilla Public License 2.0 (MPL 2.0)": "MPL-2.0",
}
"""Trove classifiers that name exactly one licence. Others (such as "BSD License", which does not
say which BSD licence) are reported as written and need a correction in the policy."""


class PackageMetadata(Protocol):
    """The part of :class:`importlib.metadata.PackageMetadata` this script reads."""

    def get(self, name: str, failobj: None = None) -> str | None:
        """Return the first value of a metadata field, or ``None``."""

    def get_all(self, name: str, failobj: None = None) -> list[str] | None:
        """Return every value of a metadata field, or ``None``."""


@dataclass(frozen=True)
class Package:
    """One installed or locked dependency.

    :param ecosystem: ``"python"`` or ``"npm"``.
    :param name: the package name as its ecosystem writes it.
    :param version: the package version.
    :param licence: the declared licence, normally an SPDX expression; :data:`UNKNOWN` if none.
    """

    ecosystem: str
    name: str
    version: str
    licence: str


@dataclass(frozen=True)
class Policy:
    """The rules from ``licence_policy.toml``.

    :param allowed: SPDX ids allowed for every package.
    :param ignored: ``(ecosystem, name)`` pairs not checked: this project's own packages.
    :param corrections: ``(ecosystem, name)`` to ``(when_declared, licence)``.
    :param exceptions: ``(ecosystem, name)`` to extra SPDX ids allowed for that package.
    :param reasons: ``(kind, ecosystem, name)`` to the entry's reason, for the report.
    """

    allowed: frozenset[str]
    ignored: frozenset[tuple[str, str]] = frozenset()
    corrections: dict[tuple[str, str], tuple[str, str]] = field(default_factory=dict)
    exceptions: dict[tuple[str, str], frozenset[str]] = field(default_factory=dict)
    reasons: dict[tuple[str, str, str], str] = field(default_factory=dict)


@dataclass(frozen=True)
class Verdict:
    """The result for one package.

    :param package: the package checked.
    :param licence: the licence judged: the declared one, or its correction.
    :param allowed: whether the licence passes.
    :param note: how the policy applied, for example ``"exception"``; empty if it did not.
    """

    package: Package
    licence: str
    allowed: bool
    note: str = ""


def canonical_name(ecosystem: str, name: str) -> str:
    """Normalise a package name so that policy entries match however the name is written.

    Python names compare case-insensitively with runs of ``-``, ``_`` and ``.`` equal (PEP 503);
    npm names are compared exactly.

    :param ecosystem: ``"python"`` or ``"npm"``.
    :param name: the package name.
    :returns: the name to compare.
    """
    if ecosystem == "python":
        return re.sub(r"[-_.]+", "-", name).lower()
    return name


# --- SPDX expressions -----------------------------------------------------------------------------

_TOKEN = re.compile(r"\(|\)|[^\s()]+")


class _ExpressionEvaluator:
    """Recursive-descent evaluator for SPDX expressions (``AND``, ``OR``, ``WITH``, brackets).

    ``AND`` binds more tightly than ``OR``, as in the SPDX specification. Operators are accepted in
    any case, since some npm packages write ``or``.
    """

    def __init__(self, expression: str, allowed: frozenset[str]) -> None:
        self.tokens = _TOKEN.findall(expression)
        self.position = 0
        self.allowed = allowed

    def evaluate(self) -> bool:
        value = self._any_of()
        if self.position != len(self.tokens):
            raise ValueError("unexpected text after the expression")
        return value

    def _peek(self) -> str | None:
        return self.tokens[self.position] if self.position < len(self.tokens) else None

    def _take(self) -> str:
        token = self._peek()
        if token is None:
            raise ValueError("expression ends too early")
        self.position += 1
        return token

    def _is_operator(self, token: str | None, operator: str) -> bool:
        return token is not None and token.upper() == operator

    def _any_of(self) -> bool:
        value = self._all_of()
        while self._is_operator(self._peek(), "OR"):
            self._take()
            right = self._all_of()
            value = value or right
        return value

    def _all_of(self) -> bool:
        value = self._licence()
        while self._is_operator(self._peek(), "AND"):
            self._take()
            right = self._licence()
            value = value and right
        return value

    def _licence(self) -> bool:
        token = self._take()
        if token == "(":
            value = self._any_of()
            if self._take() != ")":
                raise ValueError("missing closing bracket")
            return value
        if token == ")" or token.upper() in {"AND", "OR", "WITH"}:
            raise ValueError(f"unexpected {token!r}")
        if self._is_operator(self._peek(), "WITH"):
            self._take()
            token = f"{token} WITH {self._take()}"
        return token in self.allowed


def expression_is_allowed(expression: str, allowed: frozenset[str]) -> bool:
    """Tell whether an SPDX licence expression is satisfied by a set of allowed licences.

    Text that is not a valid expression (including :data:`UNKNOWN` written as prose) is not allowed.

    :param expression: for example ``"MIT"`` or ``"(MIT OR Apache-2.0) AND BSD-3-Clause"``.
    :param allowed: SPDX ids that are acceptable. A licence with an exception must be listed
        whole, for example ``"GPL-2.0-only WITH Classpath-exception-2.0"``.
    :returns: ``True`` if the expression is satisfied.
    """
    try:
        return _ExpressionEvaluator(expression, allowed).evaluate()
    except ValueError:
        return False


# --- Reading packages -----------------------------------------------------------------------------


def python_licence(meta: PackageMetadata) -> str:
    """Read a Python package's licence from its metadata.

    In order: the ``License-Expression`` field (PEP 639); the licence classifiers, joined with
    ``AND``; the ``License`` field if it is a single word (often an SPDX id); else :data:`UNKNOWN`.

    :param meta: the package's metadata.
    :returns: an SPDX expression, a classifier written as ``"<name> (classifier)"``, or
        :data:`UNKNOWN`.
    """
    expression = (meta.get("License-Expression") or "").strip()
    if expression:
        return expression
    classifiers = [c for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
    if classifiers:
        names = [
            CLASSIFIER_TO_SPDX.get(c, f"{c.rsplit(' :: ', 1)[-1]} (classifier)")
            for c in classifiers
        ]
        return " AND ".join(names)
    text = (meta.get("License") or "").strip()
    if text and len(text.split()) == 1 and len(text) <= 64:
        return text
    return UNKNOWN


def python_packages(distributions: Iterable[metadata.Distribution] | None = None) -> list[Package]:
    """List the installed Python packages with their licences.

    :param distributions: the packages to read; every package visible to this interpreter if
        ``None``.
    :returns: one :class:`Package` per distinct name and version, sorted by name.
    """
    if distributions is None:
        distributions = metadata.distributions()
    found: dict[tuple[str, str], Package] = {}
    for dist in distributions:
        name = dist.metadata["Name"]
        key = (canonical_name("python", name), dist.version)
        if key not in found:
            found[key] = Package("python", name, dist.version, python_licence(dist.metadata))
    return sorted(found.values(), key=lambda p: (p.name.lower(), p.version))


def npm_packages(viewer_dir: Path) -> list[Package]:
    """List the packages in an npm lockfile with their licences.

    :param viewer_dir: the folder holding ``package-lock.json`` (lockfile version 2 or later).
    :returns: one :class:`Package` per distinct name and version, sorted by name. The root entry
        (the viewer itself) and workspace links are left out.
    :raises ValueError: if the lockfile is older than version 2.
    """
    lock = json.loads((viewer_dir / "package-lock.json").read_text(encoding="utf-8"))
    if lock.get("lockfileVersion", 1) < 2:
        raise ValueError("package-lock.json must be lockfile version 2 or later")
    found: dict[tuple[str, str], Package] = {}
    for path, entry in lock.get("packages", {}).items():
        if not path or entry.get("link"):
            continue
        name = entry.get("name") or path.rsplit("node_modules/", 1)[-1]
        version = entry.get("version", "?")
        licence = entry.get("license")
        licence = licence.strip() if isinstance(licence, str) and licence.strip() else UNKNOWN
        found.setdefault((name, version), Package("npm", name, version, licence))
    return sorted(found.values(), key=lambda p: (p.name, p.version))


# --- Policy ---------------------------------------------------------------------------------------


def load_policy(path: Path = POLICY_FILE) -> Policy:
    """Read the policy file.

    :param path: the TOML file to read.
    :returns: the parsed :class:`Policy`.
    :raises ValueError: if an entry is missing a required field or its reason.
    """
    raw = tomllib.loads(path.read_text(encoding="utf-8"))
    reasons: dict[tuple[str, str, str], str] = {}

    def key_of(kind: str, entry: dict[str, object], required: tuple[str, ...]) -> tuple[str, str]:
        missing = [f for f in ("ecosystem", "package", "reason", *required) if not entry.get(f)]
        if missing:
            raise ValueError(f"{path.name}: a [[{kind}]] entry is missing {', '.join(missing)}")
        ecosystem, name = str(entry["ecosystem"]), str(entry["package"])
        reasons[(kind, ecosystem, canonical_name(ecosystem, name))] = str(entry["reason"])
        return ecosystem, canonical_name(ecosystem, name)

    ignored = frozenset(key_of("ignore", e, ()) for e in raw.get("ignore", []))
    corrections = {
        key_of("correction", e, ("when_declared", "licence")): (e["when_declared"], e["licence"])
        for e in raw.get("correction", [])
    }
    exceptions = {
        key_of("exception", e, ("licences", "decided_by", "date")): frozenset(e["licences"])
        for e in raw.get("exception", [])
    }
    return Policy(frozenset(raw["allowed"]), ignored, corrections, exceptions, reasons)


def judge(packages: Iterable[Package], policy: Policy) -> list[Verdict]:
    """Apply the policy to each package.

    :param packages: the packages to check.
    :param policy: the rules to apply.
    :returns: one :class:`Verdict` per package that is not ignored.
    """
    verdicts = []
    for package in packages:
        key = (package.ecosystem, canonical_name(package.ecosystem, package.name))
        if key in policy.ignored:
            continue
        licence, notes = package.licence, []
        correction = policy.corrections.get(key)
        if correction is not None and correction[0] == package.licence:
            licence = correction[1]
            notes.append(f"corrected from {package.licence!r}")
        allowed = expression_is_allowed(licence, policy.allowed)
        extra = policy.exceptions.get(key)
        if not allowed and extra and expression_is_allowed(licence, policy.allowed | extra):
            allowed = True
            notes.append(f"exception for {', '.join(sorted(extra))}")
        verdicts.append(Verdict(package, licence, allowed, "; ".join(notes)))
    return verdicts


def unused_policy_entries(packages: Iterable[Package], policy: Policy) -> list[str]:
    """Find policy entries that match no package, so they can be removed.

    :param packages: every package checked in this run.
    :param policy: the rules applied.
    :returns: descriptions such as ``"correction for python package scipy"``.
    """
    packages = list(packages)
    ecosystems = {p.ecosystem for p in packages}
    present = {(p.ecosystem, canonical_name(p.ecosystem, p.name)): p for p in packages}
    unused = []
    for kind, ecosystem, name in policy.reasons:
        if ecosystem not in ecosystems:
            continue
        package = present.get((ecosystem, name))
        stale = package is None
        if kind == "correction" and package is not None:
            stale = policy.corrections[(ecosystem, name)][0] != package.licence
        if stale:
            unused.append(f"{kind} for {ecosystem} package {name}")
    return unused


# --- Report ---------------------------------------------------------------------------------------


def report_lines(verdicts: list[Verdict], unused: list[str]) -> Iterator[str]:
    """Write the report as Markdown lines (readable as plain text too).

    :param verdicts: the results to report.
    :param unused: policy entries that matched nothing.
    :returns: the report, line by line.
    """
    by_licence: dict[str, list[Verdict]] = defaultdict(list)
    for verdict in verdicts:
        by_licence[verdict.licence].append(verdict)
    failures = [v for v in verdicts if not v.allowed]
    yield f"Checked {len(verdicts)} packages; {len(failures)} not allowed."
    yield ""
    yield "| Licence | Packages | Allowed |"
    yield "|---|---|---|"
    for licence in sorted(by_licence, key=lambda name: (-len(by_licence[name]), name)):
        group = by_licence[licence]
        status = "yes" if all(v.allowed for v in group) else "**no**"
        yield f"| `{licence}` | {len(group)} | {status} |"
    applied = [v for v in verdicts if v.note]
    if applied:
        yield ""
        yield "Policy entries applied:"
        for v in applied:
            yield f"- {v.package.name} {v.package.version}: {v.note}"
    if unused:
        yield ""
        yield "Warning: policy entries that matched nothing (remove them?):"
        yield from (f"- {entry}" for entry in unused)
    if failures:
        yield ""
        yield "**Not allowed.** Change the dependency or add a reviewed policy entry:"
        for v in failures:
            yield f"- {v.package.name} {v.package.version}: `{v.licence}`"


def main(argv: list[str] | None = None) -> int:
    """Run the check, print the report, and add it to the GitHub job summary when in CI.

    :param argv: command-line arguments without the program name; ``sys.argv[1:]`` if ``None``.
    :returns: the exit status, 0, 1 or 2.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--policy", type=Path, default=POLICY_FILE, help="policy file to apply")
    sub = parser.add_subparsers(dest="ecosystem", required=True)
    sub.add_parser("python", help="packages installed for this Python interpreter")
    npm = sub.add_parser("npm", help="packages in an npm lockfile")
    npm.add_argument("folder", type=Path, help="folder holding package-lock.json")
    args = parser.parse_args(argv)

    try:
        policy = load_policy(args.policy)
        packages = python_packages() if args.ecosystem == "python" else npm_packages(args.folder)
    except (OSError, ValueError, KeyError, tomllib.TOMLDecodeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    verdicts = judge(packages, policy)
    unused = unused_policy_entries(packages, policy)
    lines = [f"## Licence report: {args.ecosystem}", "", *report_lines(verdicts, unused)]
    text = "\n".join(lines) + "\n"
    print(text, end="")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(text + "\n")
    return 0 if all(v.allowed for v in verdicts) else 1


if __name__ == "__main__":
    sys.exit(main())
