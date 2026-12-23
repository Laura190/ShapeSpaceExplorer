"""Tests for reading a user's ``groups.mat`` (``convert --groups-mat``).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (week 4).

The synthetic files copy what MATLAB's group set-up writes (``UiComponents/GroupMaking.m``): a
1 x n cell of scalar structs, ``name`` a 1 x 1 cell holding a char array and ``tracks`` a column of
doubles, saved with ``-v7.3``. The client's own file stays out of git (architecture decision
D12); the last tests read it from the team data folder and are skipped without it.
"""

from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from matwriter import Cell, write

from sse_convert.cli import main
from sse_convert.groupsfile import GROUPS_FILE, GroupsFileError, read_groups_mat
from sse_convert.model import EXPERIMENT1_GROUPS, Group
from sse_convert.writer import _warn_missing_stacks

DATA = Path(os.environ.get("SSE_DATA", Path.home() / "Documents" / "sse_example_data"))
CLIENT_GROUPS = DATA / "golden" / "slicer_exp1_5x5_received_2026-12-23" / GROUPS_FILE
EXP1 = Path(os.environ.get("SSE_EXPERIMENT1", DATA / "experiment1" / "extracted"))


def entry(name, tracks, **extra) -> dict:
    """One group as MATLAB's set-up stores it.

    :param name: the name; wrapped in a 1 x 1 cell, as ``strtrim(C(1))`` leaves it.
    :param tracks: the stack numbers; stored as a column of doubles.
    :param extra: more fields, for example ``path``.
    :returns: the struct, for :func:`matwriter.write`.
    """
    return {
        "name": Cell([name], shape=(1, 1)),
        "tracks": np.asarray(tracks, dtype=float).reshape(-1, 1),
        **extra,
    }


def groups_file(path: Path, entries: list, fmt: str = "7.3") -> Path:
    """Write a ``groups.mat`` holding ``entries`` as its ``groups`` cell.

    :returns: ``path``.
    """
    write(path, {"groups": Cell(entries)}, fmt)
    return path


EXP1_ENTRIES = [entry("siKif1C", range(1, 46)), entry("siControl", range(46, 89))]


@pytest.mark.parametrize("fmt", ["7.3", "5"])
def test_reads_matlab_layout(tmp_path, fmt):
    path = groups_file(tmp_path / GROUPS_FILE, EXP1_ENTRIES, fmt)
    assert read_groups_mat(path) == list(EXPERIMENT1_GROUPS)


def test_keeps_file_order_sorts_stacks_and_accepts_plain_names(tmp_path):
    """MATLAB's colours follow the file's order; within a group, order and repeats don't count."""
    path = groups_file(
        tmp_path / GROUPS_FILE,
        [{"name": "  late ", "tracks": np.array([[50.0, 47, 47]])}, entry("early", [3, 1, 2])],
    )
    assert read_groups_mat(path) == [Group("late", [47, 50]), Group("early", [1, 2, 3])]


def test_multi_folder_file_is_reported(tmp_path, caplog):
    path = groups_file(
        tmp_path / GROUPS_FILE,
        [entry("a", [1], path="/data/one"), entry("b", [2], path="/data/two")],
    )
    with caplog.at_level(logging.WARNING, logger="sse_convert"):
        assert [g.name for g in read_groups_mat(path)] == ["a", "b"]
    assert "multi-folder group set-up (it names 2 folder(s))" in caplog.text


@pytest.mark.parametrize(
    ("entries", "message"),
    [
        ([entry("a", [])], r"group 1 \('a'\) has no stacks"),
        (
            [entry("a", [1, 2.5])],
            r"group 1 \('a'\): stack numbers must be whole numbers from 0 to 65,535",
        ),
        ([entry("a", [np.nan])], "to 65,535 \\(nan\\)"),
        ([entry("a", [-1, 1])], "to 65,535 \\(-1\\)"),
        ([entry("a", [65536])], "to 65,535 \\(65536\\)"),
        ([entry("a", [1]), entry("a", [2])], "group names repeat: 'a'"),
        (
            [entry("a", [1, 2]), entry("b", [2, 3])],
            "groups overlap: stack 2 is in groups 'a' and 'b'",
        ),
        ([entry("", [1])], "group 1 has no name"),
        ([{"name": Cell(["a"], shape=(1, 1))}], "group 1 has no field 'tracks'"),
        ([np.array([[1.0]])], "group 1 is not a struct"),
        ([{"name": "a", "tracks": "1-45"}], "'tracks' is not a list of stack numbers"),
        ([], "the 'groups' cell is empty"),
    ],
)
def test_refusals_name_the_file_and_the_group(tmp_path, entries, message):
    path = groups_file(tmp_path / GROUPS_FILE, entries)
    with pytest.raises(GroupsFileError, match=message) as info:
        read_groups_mat(path)
    assert str(path) in str(info.value)


def test_stack_zero_is_a_stack(tmp_path):
    """0 to 65,535, as the schema, the viewer and ``--group`` allow (A's review of #71)."""
    path = groups_file(tmp_path / GROUPS_FILE, [entry("a", [0, 65535])])
    assert read_groups_mat(path) == [Group("a", [0, 65535])]


def test_multi_folder_overlap_is_explained(tmp_path):
    """GroupMakingNEW.m numbers each folder's stacks from 1, so its groups overlap; say why."""
    path = groups_file(
        tmp_path / GROUPS_FILE,
        [entry("A", [1, 2], path="/data/one"), entry("B", [1, 2], path="/data/two")],
    )
    with pytest.raises(GroupsFileError, match="groups overlap: stack 1") as info:
        read_groups_mat(path)
    assert "multi-folder group set-up" in str(info.value)
    assert "make a groups.mat for it with Run_GroupSetup" in str(info.value)


def test_overlap_message_is_short(tmp_path):
    path = groups_file(tmp_path / GROUPS_FILE, [entry("a", range(1, 46)), entry("b", range(1, 46))])
    with pytest.raises(GroupsFileError, match=r"; and 42 more$"):
        read_groups_mat(path)


def test_files_that_are_not_groups(tmp_path):
    with pytest.raises(GroupsFileError, match=r"no such file.*Run_GroupSetup"):
        read_groups_mat(tmp_path / GROUPS_FILE)
    (text := tmp_path / "text.mat").write_text("groups = 1-45\n")
    with pytest.raises(GroupsFileError, match=r"not a MATLAB \.mat file"):
        read_groups_mat(text)
    write(other := tmp_path / "other.mat", {"items": Cell(EXP1_ENTRIES)}, "7.3")
    with pytest.raises(GroupsFileError, match=r"no variable 'groups' \(it has items\)"):
        read_groups_mat(other)
    write(numeric := tmp_path / "numeric.mat", {"groups": np.array([[1.0, 2.0]])}, "7.3")
    with pytest.raises(GroupsFileError, match="'groups' is not a cell of groups"):
        read_groups_mat(numeric)


# The command line, on the synthetic analysis folder (stacks 1, 2 and 46; conftest.py).


def convert_args(folder: Path, out: Path, *extra: str) -> list[str]:
    return [
        "convert",
        str(folder),
        str(out),
        *("--dataset-id", "test-data", "--dataset-revision", "1"),
        *("--title", "Synthetic", "--licence", "CC-BY-4.0", "--skip-contours"),
        *extra,
    ]


def read_groups_json(out: Path) -> tuple[list, dict]:
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    groups = json.loads(
        (out / manifest["layers"]["groups"]["file"]["path"]).read_text(encoding="utf-8")
    )
    return groups["groups"], manifest["converter"]["options"]


def test_cli_reads_the_folders_groups_mat(synthetic, tmp_path, capsys):
    groups_file(synthetic.folder / GROUPS_FILE, [entry("late", [46]), entry("early", [1, 2])])
    out = tmp_path / "b"
    assert main(convert_args(synthetic.folder, out, "--groups-mat")) == 0
    groups, options = read_groups_json(out)
    assert groups == [{"name": "late", "stacks": [46]}, {"name": "early", "stacks": [1, 2]}]
    assert options["groups"] == {"late": "46", "early": "1-2"}
    assert options["groups_mat"] == GROUPS_FILE
    assert "read 2 groups from groups.mat: late, early" in capsys.readouterr().out


def test_cli_reads_a_named_file_and_adds_group(synthetic, tmp_path):
    path = groups_file(tmp_path / "mine.mat", [entry("early", [1, 2])])
    out = tmp_path / "b"
    assert (
        main(convert_args(synthetic.folder, out, f"--groups-mat={path}", "--group", "late=46")) == 0
    )
    groups, options = read_groups_json(out)
    assert [g["name"] for g in groups] == ["early", "late"]
    assert options["groups_mat"] == "mine.mat"


@pytest.mark.parametrize("command", ["convert", "model"])
def test_cli_reports_a_bad_file_without_a_traceback(synthetic, tmp_path, capsys, command):
    args = convert_args(synthetic.folder, tmp_path / "b", "--groups-mat")
    if command == "model":
        args = ["model", str(synthetic.folder), "--groups-mat"]
    assert main(args) == 1
    out = capsys.readouterr().out
    assert f"ERROR {synthetic.folder / GROUPS_FILE}: no such file" in out
    assert "Traceback" not in out
    groups_file(synthetic.folder / GROUPS_FILE, [entry("a", [1]), entry("b", [1])])
    assert main(args) == 1
    assert "groups overlap: stack 1 is in groups 'a' and 'b'" in capsys.readouterr().out


@pytest.mark.parametrize("command", ["convert", "model"])
def test_cli_groups_mat_clash_with_group(synthetic, tmp_path, capsys, command):
    """Checked after merging, for both commands (Copilot's review of #71: ``model`` counted
    groups by name, so a repeated name silently replaced a count)."""
    groups_file(synthetic.folder / GROUPS_FILE, [entry("early", [1, 2])])
    for extra, problem in [
        ("early=46", "group name 'early' is used twice (groups 1 and 2)"),
        ("late=2,46", "stack 2 is in groups 'early' and 'late'"),
    ]:
        args = convert_args(synthetic.folder, tmp_path / "b", "--groups-mat", "--group", extra)
        if command == "model":
            args = ["model", str(synthetic.folder), "--groups-mat", "--group", extra]
        assert main(args) == 1
        assert f"ERROR the groups conflict: {problem}" in capsys.readouterr().out
    assert not (tmp_path / "b").exists()


@pytest.mark.parametrize("fmt", ["7.3", "5"])
def test_names_outside_the_bmp(synthetic, tmp_path, fmt):
    """MATLAB stores char as UTF-16 code units: 🧪 is a surrogate pair (Copilot's review of #71)."""
    groups_file(synthetic.folder / GROUPS_FILE, [entry("🧪 assay", [1, 2])], fmt)
    assert read_groups_mat(synthetic.folder / GROUPS_FILE) == [Group("🧪 assay", [1, 2])]
    out = tmp_path / "b"
    assert main(convert_args(synthetic.folder, out, "--groups-mat")) == 0
    assert read_groups_json(out)[0] == [{"name": "🧪 assay", "stacks": [1, 2]}]


def test_groups_mat_before_the_folders_gets_a_hint(synthetic, tmp_path, capsys):
    """``--groups-mat`` takes the next word as FILE; argparse then misses ``out`` (A's review)."""
    args = convert_args(synthetic.folder, tmp_path / "b")
    with pytest.raises(SystemExit):
        main([args[0], "--groups-mat", *args[1:]])
    assert (
        "put --groups-mat after the folders, or write --groups-mat=FILE" in capsys.readouterr().err
    )
    # Last, or followed by a file: the error is about something else, so no note.
    for groups_args in (["--groups-mat"], ["--groups-mat", str(tmp_path / "g.mat")]):
        with pytest.raises(SystemExit):
            main([*args[:3], *groups_args])  # the dataset options are missing
        assert "note:" not in capsys.readouterr().err


def test_stacks_without_shapes_are_a_warning(synthetic, tmp_path, capsys):
    """For ``--group`` and ``--groups-mat`` alike: a gap is logged, a number past the end warned."""
    out = tmp_path / "b"
    args = convert_args(synthetic.folder, out, "--group", "a=1-3,99", "--group", "b=60-61")
    assert main(args) == 0
    text = capsys.readouterr().out
    assert "INFO group a: stacks 3,99 have no shapes in this folder" in text
    assert "WARNING group a: stacks 99 are above this folder's largest stack (46)" in text
    assert "WARNING group b: none of its stacks has shapes in this folder" in text


def test_dropped_stacks_count_for_the_largest_stack(caplog):
    """A stack whose entries were all dropped is still the folder's (Copilot's review of #71)."""
    model = SimpleNamespace(
        stack=np.array([1, 1, 2]), dropped=[SimpleNamespace(stack=88), SimpleNamespace(stack=None)]
    )
    with caplog.at_level(logging.INFO, logger="sse_convert"):
        _warn_missing_stacks([Group("a", [1, 88]), Group("b", [2, 89])], model)
    assert "group a: stacks 88 have no shapes in this folder" in caplog.text
    assert "group a: stacks 88 are above" not in caplog.text
    assert "group b: stacks 89 are above this folder's largest stack (88)" in caplog.text


# The client's own file (2026-12-23, briefs/week-03/Q11-slicer-csv-check.md), not in git.


@pytest.mark.skipif(not CLIENT_GROUPS.is_file(), reason=f"no client groups.mat at {CLIENT_GROUPS}")
def test_client_groups_mat_is_experiment1s_groups():
    assert read_groups_mat(CLIENT_GROUPS) == list(EXPERIMENT1_GROUPS)


@pytest.mark.skipif(
    not (CLIENT_GROUPS.is_file() and EXP1.is_dir()), reason="needs Experiment 1 and its groups.mat"
)
def test_client_groups_mat_gives_the_same_groups_json(tmp_path, capsys):
    """Experiment 1 with the client's file, then with ``--experiment1-groups``: same groups.json."""
    fast = ("--layers", "groups", "--skip-med")
    from_file, built_in = tmp_path / "file", tmp_path / "builtin"
    t0 = time.perf_counter()
    assert main(convert_args(EXP1, from_file, *fast, f"--groups-mat={CLIENT_GROUPS}")) == 0
    log = capsys.readouterr().out
    assert main(convert_args(EXP1, built_in, *fast, "--experiment1-groups")) == 0
    print(f"two Experiment 1 conversions: {time.perf_counter() - t0:.0f} s")
    a, b = read_groups_json(from_file)[0], read_groups_json(built_in)[0]
    assert (
        a
        == b
        == [
            {"name": "siKif1C", "stacks": list(range(1, 46))},
            {"name": "siControl", "stacks": list(range(46, 89))},
        ]
    )
    # Experiment 1 has no shapes in 10 of stacks 1-88 (found 2026-12-23): logged, not warned.
    assert "INFO group siKif1C: stacks 15,18,22-23,40-41,43 have no shapes" in log
    assert "INFO group siControl: stacks 59,64,85 have no shapes" in log
    assert "WARNING" not in log
