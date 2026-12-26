"""Tests for ``scripts/exp3_reference.py``: its block versions equal the plain ones.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-26 (week 9).

``shapemean_blocks`` must give ``bam_reference.shapemean``'s average, which is checked against
MATLAB on Experiment 1; ``medoid`` must pick what ``getCenterCoordinate``'s double loop picks,
first of any tie. With ``SSE_EXAMPLE_DATA`` set, the script runs on Experiment 3's
``random_500_seed_42`` selection and must cross-check with the bundle.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import bam_reference as bam
import exp3_reference as ref


def outlines(n: int, seed: int = 0) -> np.ndarray:
    """Random smooth closed outlines.

    :param n: how many.
    :param seed: the random seed.
    :returns: n x 512 complex128.
    """
    rng = np.random.default_rng(seed)
    t = np.linspace(0, 2 * np.pi, bam.POINTS, endpoint=False)
    out = np.empty((n, bam.POINTS), dtype=np.complex128)
    for k in range(n):
        a = rng.normal(size=(4, 2))
        r = 10 + sum(
            a[m, 0] * np.cos((m + 2) * t) + a[m, 1] * np.sin((m + 2) * t) for m in range(4)
        )
        out[k] = np.roll(r * np.exp(1j * (t + rng.uniform(0, 2 * np.pi))), rng.integers(bam.POINTS))
    return out


def matlab_medoid(x: np.ndarray, y: np.ndarray) -> int:
    """``getCenterCoordinate``, as MATLAB loops it.

    :param x: the first coordinates.
    :param y: the second coordinates.
    :returns: the 0-based position.
    """
    best, idx = np.inf, -1
    for i in range(len(x)):
        cd = 0.0
        for j in range(len(x)):
            cd += np.sqrt((x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2)
        if cd < best:
            best, idx = cd, i
    return idx


def test_shapemean_blocks_equals_shapemean() -> None:
    """Blocks of 7 shapes give the per-shape port's average to 1e-12."""
    o = outlines(40)
    fields = [bam.fft_fields(c) for c in o]
    idx = np.array([0, 3, 4, 9, 17, 18, 21, 22, 30, 31, 33, 39])
    want, _, _, gaps = bam.shapemean(o, fields, idx.tolist(), 17)
    got, smallest = ref.shapemean_blocks(o, idx, 17, block=7)
    assert np.max(np.abs(got - want)) / np.max(np.abs(want)) < 1e-12
    assert smallest == pytest.approx(min(gaps), rel=1e-9)


def test_medoid_equals_the_double_loop_and_takes_the_first_tie() -> None:
    """The block medoid is MATLAB's, including the first of two tied points."""
    rng = np.random.default_rng(3)
    xy = rng.normal(size=(301, 2))
    pos, gap = ref.medoid(xy, block=16)
    assert pos == matlab_medoid(xy[:, 0], xy[:, 1]) and gap > 0
    square = np.array([[0.0, 0.0], [1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
    assert ref.medoid(square, block=3) == (0, 0.0)
    assert ref.medoid(square[:1]) == (0, float("inf"))


DATA = os.environ.get("SSE_EXAMPLE_DATA")
FOLDER = Path(DATA or ".") / "experiment 3" / "extracted"
BUNDLE = Path(DATA or ".") / "bundles" / "exp3"


@pytest.mark.skipif(
    not (DATA and FOLDER.is_dir() and BUNDLE.is_dir()), reason="needs SSE_EXAMPLE_DATA"
)
def test_experiment_3_random_500(tmp_path: Path) -> None:
    """On Experiment 3, the script cross-checks the bundle and writes a valid reference."""
    assert (
        ref.main(
            [str(FOLDER), str(tmp_path), "--bundle", str(BUNDLE), "--only", "random_500_seed_42"]
        )
        == 0
    )
    out = json.loads((tmp_path / "random_500_seed_42.json").read_text(encoding="utf-8"))
    assert out["format"] == "sse-matlab-selection" and out["n"] == 500
    assert out["reference_index"] in out["indices"] and len(out["mean"]["re"]) == bam.POINTS
    csv = (tmp_path / "random_500_seed_42.csv").read_text(encoding="utf-8").splitlines()
    assert csv[1].startswith("# dataset: sse-experiment-3, revision 1")
    assert [int(line.split(",")[0]) for line in csv[7:]] == out["indices"]
