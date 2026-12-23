"""Which build wrote a bundle: the version and the git commit (P1 versioning).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 5).

The sources of the commit are faked here one at a time (the executable's baked module, pip's
``direct_url.json``, git in an editable checkout); the git one also runs on a real throwaway
repository, which needs ``git`` on PATH (it is on every CI runner).
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import jsonschema
import pytest

import sse_convert
from sse_convert import buildinfo
from sse_convert.buildinfo import BuildInfo, build_info
from sse_convert.cli import main
from sse_convert.writer import Options, convert

COMMIT = "0123456789abcdef0123456789abcdef01234567"
SCHEMA = Path(__file__).resolve().parents[2] / "schema" / "manifest.schema.json"
DATASET = {"id": "test-data", "revision": "1", "title": "Synthetic", "licence": "CC0-1.0"}


@pytest.fixture(autouse=True)
def fresh_cache():
    """``build_info`` is cached for a run; each test finds the build afresh."""
    build_info.cache_clear()
    yield
    build_info.cache_clear()


def fake_sources(monkeypatch, *, baked=None, direct=None, checkout=(None, False), frozen=False):
    """Replace every source of the commit with the given values.

    :param monkeypatch: pytest's monkeypatch.
    :param baked: what ``sse_convert._build.COMMIT`` holds, or ``None`` for no such module.
    :param direct: pip's ``direct_url.json``, or ``None`` for none.
    :param checkout: what git says in the source folder: (commit, uncommitted changes).
    :param frozen: whether to pretend to be a PyInstaller executable.
    """
    monkeypatch.setattr(buildinfo, "_baked_commit", lambda: baked)
    monkeypatch.setattr(buildinfo, "_direct_url", lambda: direct)
    monkeypatch.setattr(buildinfo, "_checkout_commit", lambda folder: checkout)
    monkeypatch.setattr(sys, "frozen", frozen, raising=False)


def test_a_git_install_names_its_commit(monkeypatch):
    """``pipx install "git+https://…"``: pip records the commit it built."""
    vcs = {"url": "https://github.com/x/y", "vcs_info": {"vcs": "git", "commit_id": COMMIT}}
    fake_sources(monkeypatch, direct=vcs, checkout=("f" * 40, True))
    assert build_info() == BuildInfo(sse_convert.__version__, COMMIT)


def test_an_editable_install_asks_git(monkeypatch):
    editable = {"url": "file:///src", "dir_info": {"editable": True}}
    fake_sources(monkeypatch, direct=editable, checkout=(COMMIT, True))
    assert build_info() == BuildInfo(sse_convert.__version__, COMMIT, uncommitted_changes=True)


def test_a_folder_install_does_not_guess(monkeypatch):
    """``pipx install .``: the folder may have changed since, so git is not asked."""
    fake_sources(
        monkeypatch, direct={"url": "file:///src", "dir_info": {}}, checkout=(COMMIT, False)
    )
    assert build_info() == BuildInfo(sse_convert.__version__)


def test_the_executable_uses_its_baked_commit(monkeypatch):
    vcs = {"url": "https://github.com/x/y", "vcs_info": {"vcs": "git", "commit_id": "e" * 40}}
    fake_sources(monkeypatch, baked=COMMIT, direct=vcs, frozen=True)
    assert build_info() == BuildInfo(sse_convert.__version__, COMMIT)


def test_an_executable_without_a_baked_commit_says_unknown(monkeypatch):
    """A frozen build must not read the build machine's pip records or git."""
    editable = {"url": "file:///src", "dir_info": {"editable": True}}
    fake_sources(monkeypatch, direct=editable, checkout=(COMMIT, False), frozen=True)
    assert build_info().commit is None


def test_describe_is_one_line_for_a_bug_report(monkeypatch):
    monkeypatch.setattr(buildinfo.platform, "python_version", lambda: "3.12.16")
    monkeypatch.setattr(buildinfo.platform, "system", lambda: "Windows")
    assert BuildInfo("0.2.0", COMMIT).describe() == (
        "sse-convert 0.2.0 (commit 0123456789ab; Python 3.12.16 on Windows)"
    )
    assert BuildInfo("0.2.0", COMMIT, True).describe() == (
        "sse-convert 0.2.0 (commit 0123456789ab with uncommitted changes; Python 3.12.16 on "
        "Windows)"
    )
    assert BuildInfo("0.2.0").describe() == (
        "sse-convert 0.2.0 (commit unknown; Python 3.12.16 on Windows)"
    )


def test_manifest_fields():
    assert BuildInfo("0.2.0").manifest_fields() == {"version": "0.2.0"}
    assert BuildInfo("0.2.0", COMMIT).manifest_fields() == {"version": "0.2.0", "commit": COMMIT}
    assert BuildInfo("0.2.0", COMMIT, True).manifest_fields() == {
        "version": "0.2.0",
        "commit": COMMIT,
        "uncommitted_changes": True,
    }


def test_version_option_prints_one_line(monkeypatch, capsys):
    fake_sources(monkeypatch, direct=None)
    monkeypatch.setenv("COLUMNS", "30")  # argparse's own version action would wrap here
    with pytest.raises(SystemExit) as stopped:
        main(["--version"])
    assert stopped.value.code == 0
    out = capsys.readouterr().out
    assert out.count("\n") == 1
    assert out.startswith(f"sse-convert {sse_convert.__version__} (commit unknown; Python ")


@pytest.mark.parametrize(
    ("build", "expected"),
    [
        (BuildInfo("9.9.9"), {}),
        (BuildInfo("9.9.9", COMMIT, True), {"commit": COMMIT, "uncommitted_changes": True}),
    ],
    ids=["commit unknown", "commit known"],
)
def test_the_manifest_records_the_build(synthetic, tmp_path, monkeypatch, build, expected):
    """A bundle says which converter build wrote it, and still matches the schema."""
    monkeypatch.setattr("sse_convert.writer.build_info", lambda: build)
    m = convert(
        synthetic.folder,
        tmp_path / "bundle",
        Options(dataset=dict(DATASET), check_contours=False),
    )
    recorded = {
        k: m["converter"][k] for k in ("commit", "uncommitted_changes") if k in m["converter"]
    }
    assert m["converter"]["version"] == "9.9.9"
    assert recorded == expected
    jsonschema.validate(m, json.loads(SCHEMA.read_text(encoding="utf-8")))


# git itself, on a throwaway repository laid out like ours --------------------------------------


def git(repo: Path, *args: str) -> str:
    done = subprocess.run(
        ["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.org", *args],
        capture_output=True,
        text=True,
        check=True,
    )
    return done.stdout.strip()


@pytest.mark.skipif(shutil.which("git") is None, reason="git is not on PATH")
def test_checkout_commit_counts_only_the_converters_tracked_files(tmp_path):
    package = tmp_path / "web" / "converter" / "src" / "sse_convert"
    package.mkdir(parents=True)
    (package / "cli.py").write_text("one\n")
    (tmp_path / "web" / "viewer.ts").parent.mkdir(exist_ok=True)
    (tmp_path / "web" / "viewer.ts").write_text("one\n")
    git(tmp_path, "init", "-q")
    git(tmp_path, "add", ".")
    git(tmp_path, "commit", "-q", "-m", "one")
    head = git(tmp_path, "rev-parse", "HEAD")
    assert buildinfo._checkout_commit(package) == (head, False)

    (tmp_path / "web" / "viewer.ts").write_text("someone else's work\n")
    (package / "scratch.py").write_text("untracked\n")
    assert buildinfo._checkout_commit(package) == (head, False)

    (package / "cli.py").write_text("two\n")
    assert buildinfo._checkout_commit(package) == (head, True)


def test_checkout_commit_outside_a_repository(tmp_path):
    package = tmp_path / "web" / "converter" / "src" / "sse_convert"
    package.mkdir(parents=True)
    assert buildinfo._checkout_commit(package) == (None, False)


def test_this_install_finds_a_commit_or_says_unknown():
    """The real lookup, whichever way the converter is installed here."""
    found = build_info()
    assert found.version == sse_convert.__version__
    assert found.commit is None or re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", found.commit)
