"""Tests for the ``poly2mask`` port and the track centres of mass (``BUNDLE_FORMAT.md`` §7.2).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).

The decisive test compares with MATLAB itself: ``golden_exp1.json`` holds, for three Experiment
1 tracks, every frame's running image size, mask pixel count and centre of mass, written by
``web/validation/matlab/export_golden.m`` (F5) in MATLAB R2024a. It needs the data folder on the
development machine and is skipped elsewhere (CI has no data).
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from sse_convert.model import build_model
from sse_convert.poly2mask import mask_centre, matlab_round, poly2mask, track_centres
from sse_convert.readers import CELL_ARRAY_FILE, CellArrayData

DATA = Path("/home/camdu/Documents/sse_example_data")
GOLDEN = DATA / "golden" / "golden_exp1.json"
EXP1 = DATA / "experiment1" / "extracted"


def test_matlab_round_takes_halves_away_from_zero():
    assert matlab_round(np.array([0.5, 1.5, 2.5, -0.5, -2.5, 2.4])).tolist() == [
        1,
        2,
        3,
        -1,
        -3,
        2,
    ]


def test_rectangle_through_half_pixels():
    # Edges on half-pixel lines leave no doubt: pixels 2-4 in each direction are inside.
    x = np.array([1.5, 4.5, 4.5, 1.5, 1.5])
    y = np.array([1.5, 1.5, 4.5, 4.5, 1.5])
    bw = poly2mask(x, y, 6, 6)
    expect = np.zeros((6, 6), dtype=bool)
    expect[1:4, 1:4] = True
    np.testing.assert_array_equal(bw, expect)


def test_open_polygon_is_closed_and_direction_does_not_matter():
    x = np.array([3.0, 9.0, 7.0])
    y = np.array([2.0, 4.0, 10.0])
    forward = poly2mask(x, y, 12, 12)
    np.testing.assert_array_equal(forward, poly2mask(x[::-1], y[::-1], 12, 12))
    assert forward.sum() > 0


def test_window_centre_matches_the_full_mask():
    rng = np.random.default_rng(3)
    for _ in range(20):
        x = rng.integers(1, 60, size=8).astype(float)
        y = rng.integers(1, 40, size=8).astype(float)
        rows, cols = int(y.max()), int(x.max())
        bw = poly2mask(x, y, rows, cols)
        cx, cy, n = mask_centre(x, y, rows, cols)
        assert n == bw.sum()
        if n:
            r, c = np.nonzero(bw)
            assert cx == pytest.approx(c.mean() + 1, abs=1e-12)
            assert cy == pytest.approx(r.mean() + 1, abs=1e-12)
        else:
            assert np.isnan(cx) and np.isnan(cy)


def test_a_single_point_covers_nothing():
    cx, cy, n = mask_centre(np.array([5.0]), np.array([5.0]), 10, 10)
    assert n == 0 and np.isnan(cx) and np.isnan(cy)


@pytest.mark.skipif(not (GOLDEN.is_file() and EXP1.is_dir()), reason="needs the example data")
def test_matches_matlab_on_three_experiment1_tracks():
    golden = json.loads(GOLDEN.read_text(encoding="utf-8"))["tracks"]["tracks"]
    model = build_model(EXP1, check_contours=False, check_med=False)
    tracks = {t.id: t for t in model.tracks}
    wanted = {g["entry_index"] - 1: g for g in golden}  # 1-based entry -> 0-based track id
    ranges = {tid: range(tracks[tid].first_shape, tracks[tid].first_shape + tracks[tid].n_frames)
              for tid in wanted}  # fmt: skip
    contours: dict[int, list[np.ndarray]] = {tid: [] for tid in wanted}
    with CellArrayData(EXP1 / CELL_ARRAY_FILE) as ca:
        for i, curve in enumerate(ca.iter_contours()):
            for tid, r in ranges.items():
                if i in r:
                    contours[tid].append(curve)

    for tid, g in wanted.items():
        assert tracks[tid].stack == g["stack_number"]
        assert [c.shape[0] for c in contours[tid]] == g["points_per_frame"]
        np.testing.assert_array_equal(contours[tid][0], np.array(g["first_frame_contour"]))
        centres, pixels = track_centres(contours[tid])
        assert pixels.tolist() == g["mask_pixels"], f"track {tid}: mask pixel counts"
        np.testing.assert_allclose(centres[:, 0], g["com_x"], rtol=0, atol=1e-9)
        np.testing.assert_allclose(centres[:, 1], g["com_y"], rtol=0, atol=1e-9)
