"""Tests for the Hilbert ordering of outline chunks (``BUNDLE_FORMAT.md`` §6).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).
"""

from __future__ import annotations

import numpy as np
import pytest

from sse_convert.hilbert import hilbert_order, quantise, xy2d

#: §6's test vector: cells (x, y) in order of d = 0 to 15, for bits = 2.
TEST_VECTOR = [
    (0, 0), (1, 0), (1, 1), (0, 1), (0, 2), (0, 3), (1, 3), (1, 2),
    (2, 2), (2, 3), (3, 3), (3, 2), (3, 1), (2, 1), (2, 0), (3, 0),
]  # fmt: skip


def test_spec_test_vector():
    x = np.array([c[0] for c in TEST_VECTOR])
    y = np.array([c[1] for c in TEST_VECTOR])
    assert xy2d(x, y, 2).tolist() == list(range(16))


def test_16_bits_fit_32_bit_indices():
    n = 2**16
    corners = xy2d(np.array([0, n - 1, 0, n - 1]), np.array([0, 0, n - 1, n - 1]), 16)
    assert corners.max() == 2**32 - 1
    assert corners.min() == 0


def test_quantise_maps_min_and_max_to_the_ends():
    q = quantise(np.array([-0.3, 0.1, 0.7]), 16)
    assert q.tolist() == [0, int(np.floor(0.4 / 1.0 * 65535)), 65535]


def test_quantise_constant_values_give_zero():
    assert quantise(np.full(4, 2.5), 16).tolist() == [0, 0, 0, 0]


def test_quantise_refuses_non_finite():
    with pytest.raises(ValueError, match="not finite"):
        quantise(np.array([0.0, np.inf]), 16)


def test_order_breaks_ties_by_shape_index():
    # Shapes 0 and 2 quantise to the same cell, so they keep their index order.
    score = np.array([[0.0, 0.0], [1.0, 1.0], [0.0, 0.0], [1.0, 0.0]])
    assert hilbert_order(score, (0, 1), 1).tolist() == [0, 2, 1, 3]
