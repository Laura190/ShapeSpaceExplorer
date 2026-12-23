"""Synthetic tests of the numpy BAM reference (``scripts/bam_reference.py``); no data needed.

Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4; C's review of
#49, finding 4).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import bam_reference as ref

N = ref.POINTS


def outline() -> np.ndarray:
    """A smooth closed outline."""
    t = 2 * np.pi * np.arange(N) / N
    r = 1 + 0.3 * np.cos(3 * t) + 0.1 * np.sin(5 * t + 1)
    return r * np.exp(1j * t)


def rotate_and_shift(v: np.ndarray, theta: float, k: int) -> np.ndarray:
    """``e^(i theta) v``, cycled so that element j is ``v[(j - k) mod N]``."""
    return np.exp(1j * theta) * np.roll(v, k)


@pytest.mark.parametrize(("k", "theta"), [(0, 0.0), (37, 0.7), (400, -2.0), (1, 3.0)])
def test_recovers_shift_and_rotation_as_matlab_numbers_them(k: int, theta: float) -> None:
    """``R`` is one less than the shift (BAM correlates with ``flipud(v)``), ``phi`` is -theta."""
    v = outline()
    u = rotate_and_shift(v, theta, k)
    fu, fv = ref.fft_fields(u), ref.fft_fields(v)
    d, r, phi, _ = ref.bam(fu[0], fv[0], fu[1], fv[2])
    assert r == (k - 1) % N
    assert np.cos(phi + theta) == pytest.approx(1, abs=1e-12)
    assert np.isnan(d) or d < 1e-6
    mean, shifts, _, _ = ref.shapemean(np.stack([u, v]), [fu, fv], [0], 1)
    assert shifts == [(k - 1) % N]
    np.testing.assert_allclose(mean, np.roll(v, 1), atol=1e-12)


def test_takes_the_first_index_on_an_exact_tie() -> None:
    """An outline with period N/2 correlates equally at two shifts; ``max`` takes the first."""
    t = 4 * np.pi * np.arange(N) / N
    c = np.cos(t) + 0.5j * np.sin(t)
    f = ref.fft_fields(c)
    _, r, _, gap = ref.bam(f[0], f[0], f[1], f[2])
    assert r < N // 2
    assert gap == pytest.approx(0, abs=1e-12)


def test_empty_selection_gives_an_empty_average() -> None:
    """``shapemean.m:4-7`` returns ``[]``; no NaN values, no warning."""
    v = outline()
    mean, shifts, angles, gaps = ref.shapemean(v[None, :], [ref.fft_fields(v)], [], 0)
    assert mean.shape == (0,)
    assert shifts == angles == gaps == []
