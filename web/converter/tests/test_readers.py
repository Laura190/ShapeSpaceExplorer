"""Tests for the analysis-folder readers and ``sse-convert inspect`` on synthetic data.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-21 (ticket C1).
"""

from __future__ import annotations

import json

import numpy as np
from conftest import CELL_INDICES, STACKS, N, build
from matwriter import Cell, write

from sse_convert.cli import main
from sse_convert.inspection import inspect_folder
from sse_convert.readers import (
    SCALAR,
    SKIP,
    VECTOR,
    CellArrayData,
    MorphData,
    ShapeData,
    TrackData,
    stack_per_shape,
)


def test_shape_data(synthetic):
    with ShapeData(synthetic.folder / "CellShapeData_slim.mat") as s:
        assert s.n_shapes == N
        assert s.point_fields == ["SCORE", "coords_comp"]
        np.testing.assert_array_equal(s.score(), synthetic.score)
        for got, want in zip(s.iter_point_scores(), synthetic.score, strict=True):
            np.testing.assert_array_equal(got, want)
        for got, want in zip(s.iter_outlines(), synthetic.outlines, strict=True):
            assert got.shape == (512,)
            np.testing.assert_array_equal(got, want)


def test_track_entries(synthetic):
    with TrackData(synthetic.folder / "BigCellDataStruct.mat") as t:
        entries = t.entries()
        contours = list(t.iter_contours())
    assert [e.stack for e in entries] == [1, None, 2, 3, 46]
    assert [e.cells for e in entries] == [[1], [], [2, 5], [7], [1]]
    assert [e.n_frames for e in entries] == [3, 0, 4, 0, 2]
    assert [e.is_empty for e in entries] == [False, True, False, True, False]
    assert entries[2].n_bad_frames == 2
    assert len(contours) == N
    for got, want in zip(contours, synthetic.contours, strict=True):
        np.testing.assert_array_equal(got, want)
    np.testing.assert_array_equal(stack_per_shape(entries), STACKS)


def test_cell_array(synthetic):
    with CellArrayData(synthetic.folder / "Bigcellarrayandindex.mat") as c:
        np.testing.assert_array_equal(c.cell_indices(), CELL_INDICES)
        assert c.cell_indices().dtype == np.int64
        assert len(c) == N
        for got, want in zip(c.iter_contours(), synthetic.contours, strict=True):
            np.testing.assert_array_equal(got, want)


def test_morph_classification(synthetic):
    with MorphData(synthetic.folder / "Morphframe.mat") as m:
        kinds = {name: m.classify(name) for name in m.fields}
        assert len(m) == N
        np.testing.assert_array_equal(m.read_scalar("Area"), synthetic.area)
        solidity = m.read_scalar("Solidity")
    assert kinds["Area"].kind == SCALAR
    assert kinds["Centroid"].kind == VECTOR and kinds["Centroid"].shape == (1, 2)
    assert kinds["Image"].kind == SKIP and kinds["Image"].shape is None
    assert kinds["PixelIdxList"].kind == SKIP
    assert kinds["Solidity"].kind == SCALAR and kinds["Solidity"].n_empty == 1
    assert np.isnan(solidity[4]) and np.all(solidity[np.arange(N) != 4] == 0.9)


def test_inspect_passes_and_counts(synthetic):
    report = inspect_folder(synthetic.folder)
    assert report.ok, [c for c in report.checks if not c.ok]
    c = report.counts
    assert c["shapes (set.SCORE rows)"] == N
    assert c["BigCellDataStruct entries"] == 5
    assert c["entries with no frames"] == 2
    assert c["  of which with a Stack_number"] == 1
    assert c["  their Stack_number values"] == [3]
    assert c["entries with several Cell_number ids (merged)"] == 1
    assert c["total frames in Contours"] == N
    assert c["distinct Stack_number values (over shapes)"] == 3
    assert c["shapes in stacks 1-45 / 46-88"] == [7, 2]
    assert c["distinct cell_indices values"] == 4
    assert c["extra cell_indices boundaries inside entries"] == 1
    assert c["Morphframe fields"] == 5
    assert c["Morphframe scalar fields"] == 2
    names = {check.name for check in report.checks}
    assert "_med coords_comp identical to _slim" in names


def test_inspect_catches_contour_mismatch(tmp_path):
    data = build(tmp_path, "7.3", "7.3", with_med=False)
    shuffled = data.contours[1:] + data.contours[:1]
    write(
        tmp_path / "Bigcellarrayandindex.mat",
        {"BigCellArray": Cell(shuffled), "cell_indices": np.array([CELL_INDICES], float)},
        "7.3",
    )
    report = inspect_folder(tmp_path)
    failed = {c.name: c.detail for c in report.checks if not c.ok}
    assert failed == {
        "Contours concatenated in order equal BigCellArray": "first difference at shape 0"
    }


def test_cli_inspect_writes_json(tmp_path, capsys):
    build(tmp_path, "5", "7.3")
    out = tmp_path / "report.json"
    assert main(["inspect", str(tmp_path), "--json", str(out), "--skip-med"]) == 0
    text = capsys.readouterr().out
    assert "== Checks" in text and "FAIL" not in text
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["ok"] is True
    assert data["files"]["BigCellDataStruct.mat"]["format"] == "5"
    assert data["files"]["Morphframe.mat"]["format"] == "7.3"
