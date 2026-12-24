"""Tests for check_converter_version.py, on throwaway git repositories laid out like ours.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5, P1
versioning).
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

import check_converter_version as ccv

PYPROJECT = """[project]
name = "sse-convert"
dynamic = ["version"]
requires-python = ">=3.12,<3.15"
dependencies = ["numpy>=2.5"]

[tool.ruff]
line-length = 100
"""


def git(repo: Path, *args: str) -> str:
    done = subprocess.run(
        ["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.org", *args],
        capture_output=True,
        text=True,
        check=True,
    )
    return done.stdout.strip()


def write(repo: Path, path: str, text: str) -> None:
    (repo / path).parent.mkdir(parents=True, exist_ok=True)
    (repo / path).write_text(text, encoding="utf-8")


def commit(repo: Path, message: str) -> str:
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", message)
    return git(repo, "rev-parse", "HEAD")


@pytest.fixture
def repo(tmp_path, monkeypatch) -> Path:
    """A repository at version 0.2.0, with the base commit tagged ``base``."""
    write(tmp_path, ccv.INIT, '"""Doc."""\n\n__version__ = "0.2.0"\n')
    write(tmp_path, f"{ccv.CONVERTER}/src/sse_convert/cli.py", "one\n")
    write(tmp_path, ccv.PYPROJECT, PYPROJECT)
    write(tmp_path, f"{ccv.CONVERTER}/tests/test_cli.py", "one\n")
    git(tmp_path, "init", "-q")
    commit(tmp_path, "base")
    git(tmp_path, "tag", "base")
    monkeypatch.chdir(tmp_path)
    return tmp_path


def run(capsys) -> tuple[int, str]:
    code = ccv.main(["base"])
    return code, capsys.readouterr().out


def test_tests_docs_and_tool_settings_need_no_raise(repo, capsys):
    write(repo, f"{ccv.CONVERTER}/tests/test_cli.py", "two\n")
    write(repo, f"{ccv.CONVERTER}/docs/guide.md", "new\n")
    write(repo, ccv.PYPROJECT, PYPROJECT.replace("line-length = 100", "line-length = 99"))
    commit(repo, "no code")
    assert run(capsys) == (0, "OK: nothing users install changed; the version is 0.2.0\n")


@pytest.mark.parametrize(
    ("path", "text", "reason"),
    [
        (f"{ccv.CONVERTER}/src/sse_convert/cli.py", "two\n", "src/sse_convert/cli.py changed"),
        (
            ccv.PYPROJECT,
            PYPROJECT.replace("numpy>=2.5", "numpy>=2.6"),
            "pyproject.toml: dependencies changed",
        ),
        (
            ccv.PYPROJECT,
            PYPROJECT.replace("<3.15", "<3.16"),
            "pyproject.toml: requires-python changed",
        ),
    ],
    ids=["code", "dependencies", "requires-python"],
)
def test_an_installed_change_must_raise_the_version(repo, capsys, path, text, reason):
    write(repo, path, text)
    commit(repo, "change")
    code, out = run(capsys)
    assert code == 1
    assert "its version is still 0.2.0" in out
    assert reason in out


def test_it_works_from_a_subfolder(repo, capsys, monkeypatch):
    """CI runs it from web/converter; #83's first run passed a change from there."""
    write(repo, f"{ccv.CONVERTER}/src/sse_convert/cli.py", "two\n")
    commit(repo, "change")
    monkeypatch.chdir(repo / ccv.CONVERTER)
    code, out = run(capsys)
    assert code == 1
    assert "src/sse_convert/cli.py changed" in out


def test_a_raised_version_passes(repo, capsys):
    write(repo, f"{ccv.CONVERTER}/src/sse_convert/cli.py", "two\n")
    write(repo, ccv.INIT, '"""Doc."""\n\n__version__ = "0.2.1"\n')
    commit(repo, "change and raise")
    assert run(capsys) == (
        0,
        "OK: the converter changed and its version went from 0.2.0 to 0.2.1\n",
    )


def test_a_lowered_version_fails(repo, capsys):
    write(repo, ccv.INIT, '"""Doc."""\n\n__version__ = "0.1.9"\n')
    commit(repo, "lower")
    code, out = run(capsys)
    assert code == 1
    assert "src/sse_convert/__init__.py changed" in out


def test_versions_compare_as_numbers():
    assert ccv.parse_version('__version__ = "0.10.0"\n') > ccv.parse_version(
        '__version__ = "0.9.0"\n'
    )
    with pytest.raises(ValueError, match=r"X\.Y\.Z"):
        ccv.parse_version('__version__ = "0.2"\n')


def test_an_unknown_base_is_an_error(repo, capsys):
    assert ccv.main(["no-such-ref"]) == 2
    assert capsys.readouterr().out.startswith("ERROR git failed")
