"""Fail when a change to the installed converter does not raise its version (P1 versioning).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

pip, and so pipx, reinstall a package only when its version changes: ``pipx upgrade`` and
``pipx install --force`` keep the old code while the version is the same, even from a newer git
commit (checked with pip 26.3.1). So every pull request that changes what gets installed must
raise ``__version__`` in ``web/converter/src/sse_convert/__init__.py``
(``web/converter/docs/versioning.md``). What gets installed is anything under
``web/converter/src/``, and ``pyproject.toml``'s ``dependencies`` and ``requires-python``;
tests, docs and tool settings are not.

Usage, from anywhere inside the repository (CI passes the pull request's base)::

    python3 web/tools/check_converter_version.py origin/master

Only the standard library is used. Exit status: 0 when nothing installed changed or the version
was raised, 1 when it should have been, 2 when the base cannot be read.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import tomllib

CONVERTER = "web/converter"
INIT = f"{CONVERTER}/src/sse_convert/__init__.py"
PYPROJECT = f"{CONVERTER}/pyproject.toml"
VERSION = re.compile(r'^__version__ = "(\d+)\.(\d+)\.(\d+)"$', re.MULTILINE)


def git(*args: str) -> str:
    """Run git and return its output.

    :param args: git's arguments.
    :returns: standard output.
    :raises subprocess.CalledProcessError: when git fails.
    """
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout


def show(ref: str, path: str) -> str | None:
    """A file's text at a commit.

    :param ref: the commit.
    :param path: the file's path from the repository's root.
    :returns: the text, or ``None`` when the file does not exist there.
    """
    try:
        return git("show", f"{ref}:{path}")
    except subprocess.CalledProcessError:
        return None


def parse_version(init_text: str) -> tuple[int, int, int]:
    """Read ``__version__`` from ``__init__.py``.

    :param init_text: the file's text.
    :returns: the version as three numbers.
    :raises ValueError: when there is no ``__version__ = "X.Y.Z"`` line.
    """
    found = VERSION.search(init_text)
    if not found:
        raise ValueError(f'{INIT} has no line __version__ = "X.Y.Z"')
    major, minor, patch = (int(part) for part in found.groups())
    return major, minor, patch


def installed_requirements(pyproject_text: str | None) -> tuple[object, object]:
    """The parts of ``pyproject.toml`` that change what a user installs.

    :param pyproject_text: the file's text, or ``None`` when it does not exist.
    :returns: ``dependencies`` and ``requires-python``.
    """
    project = tomllib.loads(pyproject_text or "").get("project", {})
    return project.get("dependencies"), project.get("requires-python")


def reasons_to_raise(base: str, head: str = "HEAD") -> list[str]:
    """What changed between ``base`` and ``head`` that users would install.

    :param base: the commit the change is compared with (a pull request's base).
    :param head: the commit with the change.
    :returns: one line per reason; empty when nothing installed changed.
    """
    # ":(top)" makes the path count from the repository's root, not from the folder this runs in:
    # CI runs it from web/converter, where a plain path matched nothing and every change passed
    # (#83's first run). `git show REF:PATH` already counts from the root.
    changed = git("diff", "--name-only", base, head, "--", f":(top){CONVERTER}/src").split()
    reasons = [f"{path} changed" for path in changed if not path.endswith(".pyc")]
    old, new = (installed_requirements(show(ref, PYPROJECT)) for ref in (base, head))
    if old[0] != new[0]:
        reasons.append(f"{PYPROJECT}: dependencies changed")
    if old[1] != new[1]:
        reasons.append(f"{PYPROJECT}: requires-python changed")
    return reasons


def main(argv: list[str] | None = None) -> int:
    """Compare ``HEAD`` with a base commit.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: the exit status.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("base", help="the commit to compare with, e.g. origin/master")
    parser.add_argument("--head", default="HEAD", help="the commit with the change")
    args = parser.parse_args(argv)
    try:
        base_text = show(args.base, INIT)
        head_text = show(args.head, INIT)
        if head_text is None:
            print(f"ERROR {INIT} does not exist at {args.head}")
            return 2
        reasons = reasons_to_raise(args.base, args.head)
    except subprocess.CalledProcessError as exc:
        print(f"ERROR git failed: {exc.stderr.strip() or exc}")
        return 2
    new = parse_version(head_text)
    old = parse_version(base_text) if base_text is not None else (0, 0, 0)
    shown = ".".join(map(str, new))
    if not reasons:
        print(f"OK: nothing users install changed; the version is {shown}")
        return 0
    if new > old:
        was = ".".join(map(str, old))
        print(f"OK: the converter changed and its version went from {was} to {shown}")
        return 0
    print(f"The converter changed but its version is still {shown}; raise it in {INIT}:")
    for reason in reasons:
        print(f"  {reason}")
    print(
        "pip and pipx reinstall only when the version changes (web/converter/docs/versioning.md)."
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
