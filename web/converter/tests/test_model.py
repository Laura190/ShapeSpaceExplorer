"""Tests for the model build (ticket C2) on the synthetic analysis folder.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C2).
"""

from __future__ import annotations

import json
import logging

import numpy as np
import pytest
from conftest import CELL_INDICES, STACKS, build
from matwriter import Cell, write

from sse_convert.cli import main
from sse_convert.model import (
    EXPERIMENT1_GROUPS,
    Group,
    ModelError,
    build_model,
    parse_ranges,
)


def test_mapping(synthetic, caplog):
    with caplog.at_level(logging.INFO, logger="sse_convert.model"):
        model = build_model(synthetic.folder)
    assert model.n_shapes == 9
    assert model.n_entries == 5
    np.testing.assert_array_equal(model.stack, STACKS)
    # Tracks are whole entries (client decision 2); ids are 0-based entry indices.
    np.testing.assert_array_equal(model.track, [0, 0, 0, 2, 2, 2, 2, 4, 4])
    np.testing.assert_array_equal(model.frame, [0, 1, 2, 0, 1, 2, 3, 0, 1])
    np.testing.assert_array_equal(model.piece, CELL_INDICES)
    assert [
        (t.id, t.stack, t.cells, t.first_shape, t.n_frames, t.pieces) for t in model.tracks
    ] == [
        (0, 1, [1], 0, 3, [1]),
        (2, 2, [2, 5], 3, 4, [2, 3]),
        (4, 46, [1], 7, 2, [4]),
    ]
    assert model.tracks[1].label == "Cell 2+5"
    # Both kinds of empty entry are dropped and logged.
    assert [(e.index, e.stack) for e in model.dropped] == [(1, None), (3, 3)]
    assert "dropped empty BigCellDataStruct entry 2 (no Stack_number" in caplog.text
    assert "dropped empty BigCellDataStruct entry 4 (Stack_number 3" in caplog.text
    assert "dropped 2 empty entries of 5" in caplog.text
    assert all(model.checks.values())
    assert "_med SCORE and coords_comp identical to _slim" in model.checks


def test_diagnostics(synthetic):
    notes = build_model(synthetic.folder, check_contours=False, check_med=False).notes
    assert notes["tracks"] == 3
    assert notes["tracks with merged cell ids"] == 1
    assert notes["tracks split into several cell_indices pieces"] == 1
    # MATLAB finds a track's shapes with cell_indices == AbsIdx: right for entry 1, wrong for
    # entry 3 (picks piece 3 only) and entry 5 (no piece 5 at all).
    assert notes["tracks whose MATLAB shape-space path differs (cell_indices != entry)"] == 2


def test_group_counts(synthetic):
    model = build_model(synthetic.folder, check_contours=False, check_med=False)
    assert model.group_counts(EXPERIMENT1_GROUPS) == {"siKif1C": 7, "siControl": 2}
    assert model.group_counts([Group.parse("two=2"), Group.parse("none=100-114")]) == {
        "two": 4,
        "none": 0,
    }


def test_parse_ranges():
    assert parse_ranges("1-3, 7,5-5") == [1, 2, 3, 5, 7]
    assert Group.parse("siKif1C = 1-45").stacks == list(range(1, 46))
    for bad in ("", "a-b", "5-3", "1-"):
        with pytest.raises(ValueError):
            parse_ranges(bad)
    with pytest.raises(ValueError):
        Group.parse("1-45")


def _rewrite_cell_array(data, cell_indices, contours=None):
    write(
        data.folder / "Bigcellarrayandindex.mat",
        {
            "BigCellArray": Cell(contours or data.contours),
            "cell_indices": np.array([cell_indices], dtype=float),
        },
        "7.3",
    )


def test_piece_spanning_two_entries_is_an_error(tmp_path):
    data = build(tmp_path, "7.3", "7.3", with_med=False)
    _rewrite_cell_array(data, [1, 1, 1, 1, 2, 3, 3, 4, 4])
    with pytest.raises(ModelError, match="cell_indices value 1 spans entries 1 and 3"):
        build_model(tmp_path)


def test_count_mismatch_is_an_error(tmp_path):
    data = build(tmp_path, "7.3", "7.3", with_med=False)
    _rewrite_cell_array(data, CELL_INDICES[:-1], data.contours[:-1])
    with pytest.raises(ModelError, match="shape counts disagree"):
        build_model(tmp_path)


def test_contour_mismatch_is_an_error(tmp_path):
    data = build(tmp_path, "7.3", "7.3", with_med=False)
    _rewrite_cell_array(data, CELL_INDICES, data.contours[::-1])
    with pytest.raises(ModelError, match="differ from BigCellArray at shape 0"):
        build_model(tmp_path)
    build_model(tmp_path, check_contours=False)  # the mapping itself does not need them


def test_parse_ranges_up_to_uint16():
    assert parse_ranges("0,65535") == [0, 65535]
    with pytest.raises(ValueError, match="stacks go up to 65,535"):
        parse_ranges("65530-65536")


def test_cli_model(tmp_path, capsys):
    build(tmp_path, "5", "7.3")
    out = tmp_path / "model.json"
    assert (
        main(
            [
                "model",
                str(tmp_path),
                "--group",
                "two=2",
                "--group",
                "late=46-88",
                "--json",
                str(out),
            ]
        )
        == 0
    )
    text = capsys.readouterr().out
    assert "dropped 2 empty entries of 5" in text and "FAIL" not in text
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["group counts"] == {"two": 4, "late": 2}
    assert data["dropped"] == [{"entry": 2, "stack": None}, {"entry": 4, "stack": 3}]


def test_cli_model_reports_errors(tmp_path, capsys):
    data = build(tmp_path, "7.3", "7.3", with_med=False)
    _rewrite_cell_array(data, [1, 1, 1, 1, 2, 3, 3, 4, 4])
    assert main(["model", str(tmp_path)]) == 1
    assert "ERROR cell_indices value 1 spans" in capsys.readouterr().out
