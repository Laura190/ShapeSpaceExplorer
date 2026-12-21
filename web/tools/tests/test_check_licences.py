"""Tests for the licence report (ticket F3).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as A, 2026-12-21.
"""

from __future__ import annotations

import json
from email.message import Message
from pathlib import Path

import pytest

import check_licences as lic

ALLOWED = frozenset({"MIT", "BSD-3-Clause", "Apache-2.0"})


def write_lockfile(folder: Path, packages: dict[str, dict[str, object]]) -> Path:
    """Write a minimal ``package-lock.json`` (version 3) with a root entry and the given packages.

    :param folder: where to write it.
    :param packages: lockfile ``packages`` entries, keyed by ``node_modules/...`` path.
    :returns: ``folder``.
    """
    lock = {
        "name": "viewer",
        "lockfileVersion": 3,
        "packages": {"": {"name": "viewer", "license": "GPL-2.0-or-later"}, **packages},
    }
    (folder / "package-lock.json").write_text(json.dumps(lock), encoding="utf-8")
    return folder


def metadata_with(**fields: str | list[str]) -> Message:
    """Build package metadata like :mod:`importlib.metadata` returns.

    :param fields: field names with ``_`` for ``-``; a list gives a repeated field.
    :returns: the metadata message.
    """
    message = Message()
    for name, value in fields.items():
        for item in value if isinstance(value, list) else [value]:
            message[name.replace("_", "-")] = item
    return message


@pytest.mark.parametrize(
    ("expression", "expected"),
    [
        ("MIT", True),
        ("GPL-3.0-only", False),
        ("MIT OR GPL-3.0-only", True),
        ("MIT AND GPL-3.0-only", False),
        ("(MIT OR GPL-3.0-only) AND BSD-3-Clause", True),
        ("GPL-3.0-only OR MIT AND BSD-3-Clause", True),
        ("(GPL-3.0-only OR MIT) AND LGPL-2.1-only", False),
        ("MIT or Apache-2.0", True),
        ("Apache-2.0 WITH LLVM-exception", False),
        ("", False),
        ("UNKNOWN", False),
        ("BSD License (classifier)", False),
        ("(MIT", False),
        ("MIT AND", False),
    ],
)
def test_expression_is_allowed(expression, expected):
    """SPDX ``AND``, ``OR``, ``WITH`` and brackets are evaluated; anything malformed fails."""
    assert lic.expression_is_allowed(expression, ALLOWED) is expected


def test_licence_with_exception_must_be_listed_whole():
    """``X WITH Y`` passes only when exactly that pair is allowed."""
    allowed = ALLOWED | {"Apache-2.0 WITH LLVM-exception"}
    assert lic.expression_is_allowed("Apache-2.0 WITH LLVM-exception", allowed)


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({"License_Expression": "BSD-3-Clause", "License": "ignored"}, "BSD-3-Clause"),
        ({"Classifier": ["License :: OSI Approved :: MIT License"]}, "MIT"),
        (
            {"Classifier": ["License :: OSI Approved :: BSD License", "Programming Language :: C"]},
            "BSD License (classifier)",
        ),
        ({"License": "BSD-3-Clause"}, "BSD-3-Clause"),
        ({"License": "Copyright (c) 2001 Someone. All rights reserved."}, "UNKNOWN"),
        ({}, "UNKNOWN"),
    ],
)
def test_python_licence(fields, expected):
    """The licence comes from License-Expression, then classifiers, then a one-word License."""
    assert lic.python_licence(metadata_with(**fields)) == expected


def test_python_packages_reads_this_environment():
    """The installed packages are listed, each once; pytest itself is among them."""
    packages = lic.python_packages()
    names = [lic.canonical_name("python", p.name) for p in packages]
    assert "pytest" in names
    assert len({(n, p.version) for n, p in zip(names, packages, strict=True)}) == len(packages)


def test_npm_packages_reads_lockfile(tmp_path):
    """Every locked package is listed once with its licence; the root entry is left out."""
    write_lockfile(
        tmp_path,
        {
            "node_modules/a": {"version": "1.0.0", "license": "MIT"},
            "node_modules/b/node_modules/a": {"version": "1.0.0", "license": "MIT"},
            "node_modules/@scope/c": {"version": "2.0.0", "license": "ISC", "dev": True},
            "node_modules/d": {"version": "3.0.0"},
        },
    )
    assert [(p.name, p.licence) for p in lic.npm_packages(tmp_path)] == [
        ("@scope/c", "ISC"),
        ("a", "MIT"),
        ("d", "UNKNOWN"),
    ]


def test_npm_packages_rejects_old_lockfile(tmp_path):
    """Lockfile version 1 has no per-package licences, so it is refused."""
    (tmp_path / "package-lock.json").write_text('{"lockfileVersion": 1}', encoding="utf-8")
    with pytest.raises(ValueError, match="version 2"):
        lic.npm_packages(tmp_path)


def test_judge_applies_ignore_correction_and_exception():
    """Ignored packages are skipped; corrections and exceptions apply only where they match."""
    policy = lic.Policy(
        allowed=ALLOWED,
        ignored=frozenset({("python", "own-tool")}),
        corrections={("python", "sci-py"): ("BSD License (classifier)", "BSD-3-Clause")},
        exceptions={("python", "num-py"): frozenset({"Zlib"})},
    )
    packages = [
        lic.Package("python", "Own_Tool", "1", "GPL-2.0-or-later"),
        lic.Package("python", "sci.py", "1", "BSD License (classifier)"),
        lic.Package("python", "num-py", "1", "MIT AND Zlib"),
        lic.Package("python", "other", "1", "MIT AND Zlib"),
        lic.Package("python", "sci-py", "2", "GPL-3.0-only"),
    ]
    verdicts = {(v.package.name, v.package.version): v for v in lic.judge(packages, policy)}
    assert ("Own_Tool", "1") not in verdicts
    assert verdicts[("sci.py", "1")].allowed
    assert verdicts[("sci.py", "1")].licence == "BSD-3-Clause"
    assert verdicts[("num-py", "1")].allowed
    assert "exception" in verdicts[("num-py", "1")].note
    assert not verdicts[("other", "1")].allowed
    assert not verdicts[("sci-py", "2")].allowed


def test_unused_policy_entries_are_reported():
    """An entry for a missing package, or a correction whose metadata changed, is flagged."""
    policy = lic.load_policy()
    packages = [lic.Package("python", "scipy", "9", "BSD-3-Clause")]
    unused = lic.unused_policy_entries(packages, policy)
    assert "correction for python package scipy" in unused
    assert "exception for python package numpy" in unused
    assert not any(entry.startswith("exception for npm") for entry in unused)


def test_disallowed_test_dependency_fails(tmp_path, capsys):
    """A development-only npm package with a disallowed licence makes the report fail."""
    write_lockfile(
        tmp_path,
        {
            "node_modules/fine": {"version": "1.0.0", "license": "MIT", "dev": True},
            "node_modules/copyleft-test-helper": {
                "version": "0.1.0",
                "license": "GPL-3.0-only",
                "dev": True,
            },
        },
    )
    assert lic.main(["npm", str(tmp_path)]) == 1
    output = capsys.readouterr().out
    assert "copyleft-test-helper 0.1.0: `GPL-3.0-only`" in output


def test_allowed_lockfile_passes_and_writes_job_summary(tmp_path, monkeypatch, capsys):
    """An all-allowed lockfile passes, and the report is appended to the GitHub job summary."""
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    write_lockfile(tmp_path, {"node_modules/fine": {"version": "1.0.0", "license": "MIT"}})
    assert lic.main(["npm", str(tmp_path)]) == 0
    assert "Checked 1 packages; 0 not allowed." in capsys.readouterr().out
    assert "## Licence report: npm" in summary.read_text(encoding="utf-8")


def test_unreadable_input_exits_2(tmp_path, capsys):
    """A missing lockfile is an input error, not a licence failure."""
    assert lic.main(["npm", str(tmp_path)]) == 2
    assert "error:" in capsys.readouterr().err


def test_policy_file_is_valid():
    """The project's policy file loads, and every entry has a reason."""
    policy = lic.load_policy()
    assert "MIT" in policy.allowed
    assert all(policy.reasons.values())
    assert ("python", "sse-convert") in policy.ignored


def test_policy_entry_without_reason_is_refused(tmp_path):
    """An exception without a reason is a policy error."""
    bad = tmp_path / "policy.toml"
    bad.write_text(
        'allowed = ["MIT"]\n[[exception]]\necosystem = "npm"\npackage = "x"\nlicences = ["Zlib"]\n',
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="reason"):
        lic.load_policy(bad)
