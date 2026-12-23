"""The common user mistakes give one plain line, never a traceback (P1 groundwork).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 4).

A wrong folder, a file instead of its folder, missing files, an output folder that cannot be
written, a full disk and Ctrl-C. The full disk and Ctrl-C are simulated (a real full disk needs
a small file system, which needs root): the writer's first layer raises them.
"""

from __future__ import annotations

import errno
import os
import sys
from pathlib import Path

import pytest

from sse_convert import writer
from sse_convert.cli import main

DATASET = ("--dataset-id", "test-data", "--dataset-revision", "1", "--title", "T")
LICENCE = ("--licence", "CC-BY-4.0", "--skip-contours")


def convert(folder: Path, out: Path) -> int:
    return main(["convert", str(folder), str(out), *DATASET, *LICENCE])


@pytest.fixture
def outdir(tmp_path) -> Path:
    """An empty folder for outputs (the synthetic analysis folder is ``tmp_path`` itself)."""
    (path := tmp_path / "outputs").mkdir()
    return path


def last_line(capsys) -> str:
    out = capsys.readouterr().out
    assert "Traceback" not in out
    return out.strip().splitlines()[-1]


@pytest.mark.parametrize("command", ["inspect", "model", "convert"])
def test_no_such_folder(tmp_path, capsys, command):
    args = [command, str(tmp_path / "nope")]
    if command == "convert":
        args = ["convert", str(tmp_path / "nope"), str(tmp_path / "out"), *DATASET, *LICENCE]
    assert main(args) == 1
    assert last_line(capsys) == f"ERROR {tmp_path / 'nope'}: no such folder"
    assert not (tmp_path / "out.tmp").exists()


def test_a_file_instead_of_its_folder(synthetic, tmp_path, capsys):
    path = synthetic.folder / "CellShapeData_slim.mat"
    assert convert(path, tmp_path / "out") == 1
    assert last_line(capsys).endswith(
        "is a file, not an analysis folder (give the folder that holds it)"
    )


def test_missing_files_are_named(synthetic, tmp_path, capsys):
    (synthetic.folder / "Morphframe.mat").unlink()
    assert convert(synthetic.folder, tmp_path / "out") == 1
    assert "is missing Morphframe.mat (needed: CellShapeData_slim.mat" in last_line(capsys)
    (empty := tmp_path / "empty").mkdir()
    assert convert(empty, tmp_path / "out") == 1
    assert "is not a ShapeSpaceExplorer analysis folder: it has none of" in last_line(capsys)


@pytest.mark.skipif(
    sys.platform == "win32" or (hasattr(os, "geteuid") and os.geteuid() == 0),
    reason="POSIX permissions, not root",
)
def test_output_folder_not_writable(synthetic, tmp_path, capsys):
    locked = tmp_path / "locked"
    locked.mkdir(mode=0o555)
    try:
        assert convert(synthetic.folder, locked / "out") == 1
    finally:
        locked.chmod(0o755)
    line = last_line(capsys)
    assert line.startswith(f"ERROR permission denied ({locked / 'out.tmp'})")
    assert "Choose an output folder you can write to" in line


def stop_in_first_layer(monkeypatch, exc: BaseException) -> None:
    def fail(*args, **kwargs):
        raise exc

    monkeypatch.setattr(writer, "_write_points", fail)


@pytest.mark.parametrize(
    ("exc", "code", "message"),
    [
        (
            OSError(errno.ENOSPC, "No space left on device", "score.f64"),
            1,
            "ERROR the disk is full (score.f64). Free some space, or write to another disk, "
            "and run again",
        ),
        (KeyboardInterrupt(), 130, "Stopped."),
    ],
    ids=["disk full", "Ctrl-C"],
)
def test_stopped_run_removes_its_tmp_and_keeps_the_old_bundle(
    synthetic, outdir, capsys, monkeypatch, exc, code, message
):
    out = outdir / "out"
    assert convert(synthetic.folder, out) == 0
    before = sorted(p.name for p in out.iterdir())
    capsys.readouterr()

    stop_in_first_layer(monkeypatch, exc)
    assert convert(synthetic.folder, out) == code
    assert last_line(capsys) == message
    assert sorted(p.name for p in outdir.iterdir()) == ["out"]  # no out.tmp, no trash
    assert sorted(p.name for p in out.iterdir()) == before


def test_failed_first_run_leaves_nothing(synthetic, outdir, capsys, monkeypatch):
    stop_in_first_layer(monkeypatch, OSError(errno.ENOSPC, "No space left on device"))
    assert convert(synthetic.folder, outdir / "out") == 1
    assert (
        last_line(capsys)
        == "ERROR the disk is full. Free some space, or write to another disk, and run again"
    )
    assert list(outdir.iterdir()) == []


def test_other_errors_keep_their_traceback(synthetic, outdir, monkeypatch):
    """A bug is not a user mistake: its traceback is what a bug report needs."""
    stop_in_first_layer(monkeypatch, RuntimeError("a bug"))
    with pytest.raises(RuntimeError, match="a bug"):
        convert(synthetic.folder, outdir / "out")
    assert list(outdir.iterdir()) == []


# A's review of #72 (2026-12-23).


def test_full_disk_while_writing_the_marker_leaves_nothing(synthetic, outdir, capsys, monkeypatch):
    """A .tmp without its marker would make the next run refuse it as not ours."""
    real = Path.write_text

    def write_text(self, *args, **kwargs):
        if self.name == writer.MARKER:
            raise OSError(errno.ENOSPC, "No space left on device", str(self))
        return real(self, *args, **kwargs)

    monkeypatch.setattr(Path, "write_text", write_text)
    assert convert(synthetic.folder, outdir / "out") == 1
    assert last_line(capsys).startswith("ERROR the disk is full")
    assert list(outdir.iterdir()) == []


def test_a_failed_cleanup_does_not_replace_the_error(synthetic, outdir, capsys, monkeypatch):
    """Ctrl-C stays exit 130 even when removing the .tmp fails too."""
    stop_in_first_layer(monkeypatch, KeyboardInterrupt())

    def discard(*args):
        raise OSError(errno.EACCES, "Permission denied")

    monkeypatch.setattr(writer, "_discard", discard)
    assert convert(synthetic.folder, outdir / "out") == 130
    out = capsys.readouterr().out
    assert "WARNING could not remove out.tmp" in out
    assert out.strip().splitlines()[-1] == "Stopped."


def test_a_wrong_folder_is_named_before_its_groups_mat(tmp_path, capsys):
    args = ["convert", str(tmp_path / "nope"), str(tmp_path / "out"), *DATASET, *LICENCE]
    assert main([*args, "--groups-mat"]) == 1
    assert last_line(capsys) == f"ERROR {tmp_path / 'nope'}: no such folder"
