"""Tests for the large-file guard, on small git repositories made for each test (ticket F3).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as A, 2026-12-21.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

import check_file_sizes as guard

LIMIT = 1_000


def make_repository(root: Path, files: dict[str, int]) -> Path:
    """Create a git repository with one commit holding files of the given sizes.

    :param root: an empty folder to turn into the repository.
    :param files: repository-relative path to size in bytes.
    :returns: ``root``.
    """
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    for path, size in files.items():
        target = root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(b"x" * size)
    git = ["git", "-C", str(root), "-c", "user.name=test", "-c", "user.email=test@example.invalid"]
    subprocess.run([*git, "add", "-A"], check=True)
    subprocess.run([*git, "commit", "-q", "-m", "files"], check=True)
    return root


def test_reports_large_files_largest_first(tmp_path):
    """Files over the limit are reported, largest first; files at the limit are fine."""
    repo = make_repository(
        tmp_path,
        {"small.txt": 10, "at_limit.bin": LIMIT, "big.bin": 2_000, "sub/bigger.bin": 3_000},
    )
    found = guard.oversized_files(guard.committed_files(repo=repo), LIMIT)
    assert [(f.path, f.size) for f in found] == [("sub/bigger.bin", 3_000), ("big.bin", 2_000)]


def test_fixtures_folder_and_listed_files_are_exempt(tmp_path, monkeypatch):
    """Files under web/fixtures/ and files named in EXEMPT_FILES may be large."""
    monkeypatch.setattr(guard, "EXEMPT_FILES", {"old/library.jar": "committed long ago"})
    repo = make_repository(
        tmp_path,
        {"web/fixtures/bundle/points.bin": 5_000, "old/library.jar": 5_000, "web/data.bin": 5_000},
    )
    found = guard.oversized_files(guard.committed_files(repo=repo), LIMIT)
    assert [f.path for f in found] == ["web/data.bin"]


def test_only_committed_content_counts(tmp_path):
    """An untracked file on disk is ignored; the guard reads what git stores."""
    repo = make_repository(tmp_path, {"small.txt": 10})
    (repo / "untracked.bin").write_bytes(b"x" * 5_000)
    assert guard.oversized_files(guard.committed_files(repo=repo), LIMIT) == []


@pytest.mark.parametrize(("sizes", "status"), [({"a.txt": 10}, 0), ({"a.bin": 5_000}, 1)])
def test_exit_status(tmp_path, monkeypatch, capsys, sizes, status):
    """The command exits 1 when a file is over the limit, else 0, and names the file."""
    monkeypatch.chdir(make_repository(tmp_path, sizes))
    assert guard.main(["--limit-bytes", str(LIMIT)]) == status
    assert ("a.bin" in capsys.readouterr().out) == (status == 1)


def test_exempt_files_exist_in_this_repository():
    """Every exempt file is still committed here, so stale exemptions get noticed."""
    repo = Path(__file__).resolve().parent
    committed = {f.path for f in guard.committed_files(repo=repo)}
    assert set(guard.EXEMPT_FILES) <= committed
