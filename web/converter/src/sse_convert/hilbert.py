"""Hilbert-curve ordering of shapes for outline chunks (``BUNDLE_FORMAT.md`` §6).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).

The rule is exact, so that any writer gives the same chunks: quantise two ``score`` dimensions
to ``bits``-bit integers, take each point's index ``d`` along the Hilbert curve with the
standard iterative ``xy2d``, and sort by ``(d, shape index)``. Readers do not depend on it;
tests and rebuilt bundles do.
"""

from __future__ import annotations

import numpy as np


def quantise(values: np.ndarray, bits: int) -> np.ndarray:
    """Map values onto the integers ``0 .. 2**bits - 1`` (§6, step 1).

    ``q = floor((v - min) / (max - min) x (2**bits - 1))`` in Float64, with ``min`` and ``max``
    over all values, so the maximum maps to exactly ``2**bits - 1``. If every value is equal,
    every ``q`` is 0.

    :param values: one score dimension, one value per shape.
    :param bits: bits per axis, 1 to 31.
    :returns: the quantised values as uint64.
    :raises ValueError: if a value is not finite.
    """
    v = np.asarray(values, dtype=np.float64)
    if not np.all(np.isfinite(v)):
        raise ValueError(f"{int((~np.isfinite(v)).sum())} score values are not finite")
    if v.size == 0:
        return np.zeros(0, dtype=np.uint64)
    lo, hi = v.min(), v.max()
    if hi == lo:
        return np.zeros(v.size, dtype=np.uint64)
    q = np.floor((v - lo) / (hi - lo) * float(2**bits - 1))
    return q.astype(np.uint64)


def xy2d(x: np.ndarray, y: np.ndarray, bits: int) -> np.ndarray:
    """Hilbert index of each cell ``(x, y)`` on a ``2**bits`` grid (§6, step 2).

    The standard iterative ``xy2d``, vectorised: for ``s = n/2, n/4, ..., 1`` add
    ``s·s·((3·rx) XOR ry)``, then reflect (when ``ry == 0`` and ``rx == 1``) and swap (when
    ``ry == 0``). The §6 test vector for ``bits = 2`` checks it.

    :param x: cell column, integers in ``0 .. 2**bits - 1``.
    :param y: cell row, the same range.
    :param bits: bits per axis.
    :returns: the index along the curve, uint64, in ``0 .. 4**bits - 1``.
    """
    n = np.uint64(1 << bits)
    x = np.asarray(x, dtype=np.uint64).copy()
    y = np.asarray(y, dtype=np.uint64).copy()
    d = np.zeros(x.shape, dtype=np.uint64)
    s = n >> np.uint64(1)
    while s > 0:
        rx = (x & s) > 0
        ry = (y & s) > 0
        d += s * s * ((np.uint64(3) * rx.astype(np.uint64)) ^ ry.astype(np.uint64))
        turn = ~ry
        reflect = turn & rx
        x = np.where(reflect, n - np.uint64(1) - x, x)
        y = np.where(reflect, n - np.uint64(1) - y, y)
        x, y = np.where(turn, y, x), np.where(turn, x, y)
        s >>= np.uint64(1)
    return d


def hilbert_order(score: np.ndarray, axes: tuple[int, int] = (0, 1), bits: int = 16) -> np.ndarray:
    """The order in which shapes go into chunks (§6, steps 1-3).

    :param score: the N x D score table.
    :param axes: the two score dimensions to order by: x first, then y.
    :param bits: bits per axis.
    :returns: shape indices sorted by ``(d, shape index)``, int64.
    :raises ValueError: if a score value on either axis is not finite.
    """
    qx = quantise(score[:, axes[0]], bits)
    qy = quantise(score[:, axes[1]], bits)
    d = xy2d(qx, qy, bits)
    # A stable sort on d keeps equal d in shape-index order.
    return np.argsort(d, kind="stable").astype(np.int64)
