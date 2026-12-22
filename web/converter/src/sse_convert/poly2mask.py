"""MATLAB ``poly2mask`` and the Cell Track Viewer's centre of mass (``BUNDLE_FORMAT.md`` §7.2).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C3).

``3-ShapeFeatures/CellTrackViewer.m`` (``calculateGravityTrackFrom``) fills each frame's contour
with ``poly2mask(x, y, ymax, xmax)``, where ``xmax`` and ``ymax`` are running maxima over the
track so far, and takes the mean column and mean row of the filled pixels. scikit-image's
polygon fill decides edge pixels differently (A's review of F4), so this is a port of the
Image Processing Toolbox algorithm:

1. Close the polygon if its last vertex is not its first.
2. ``poly2edgelist``: scale the vertices onto a grid 5 times finer
   (``round(5·(v - 0.5) + 1)``), join them with ``intline`` (a digital line), and keep a
   horizontal edge wherever the fine x changes, at the smaller y of the step.
3. ``edgelist2mask``: keep edges on a pixel's centre column, move them to pixel rows
   (``ceil((y + 2) / 5)``), drop those outside the image, and fill each column by parity.

MATLAB's ``round`` rounds halves away from zero, unlike numpy's, so :func:`matlab_round` is
used throughout. The tests check the result against MATLAB's own output for three Experiment 1
tracks (``golden_exp1.json``): pixel counts and centres of mass for every frame.
"""

from __future__ import annotations

import numpy as np

#: Sub-pixels per pixel along each axis, as in MATLAB's ``poly2mask``.
SCALE = 5


def matlab_round(v: np.ndarray) -> np.ndarray:
    """Round halves away from zero, as MATLAB's ``round`` does.

    :param v: values.
    :returns: the rounded values, float64.
    """
    v = np.asarray(v, dtype=np.float64)
    return np.sign(v) * np.floor(np.abs(v) + 0.5)


def _intline(x: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """MATLAB ``intline`` for every segment of a vertex chain, concatenated.

    Segment ``k`` joins vertex ``k`` to vertex ``k + 1`` and contributes both end points, as
    ``cat(1, x_segments{:})`` does in ``poly2edgelist``. A segment is drawn along its longer
    axis (x when ``|dx| >= |dy|``) from its lower end, then reversed if that was its far end.

    :param x: vertex columns on the fine grid (whole numbers).
    :param y: vertex rows on the fine grid.
    :returns: the concatenated points ``(x, y)``, int64.
    """
    x1, x2, y1, y2 = x[:-1], x[1:], y[:-1], y[1:]
    dx, dy = np.abs(x2 - x1), np.abs(y2 - y1)
    xmajor = dx >= dy
    length = np.where(xmajor, dx, dy).astype(np.int64) + 1
    flip = np.where(xmajor, x1 > x2, y1 > y2)
    # End points in drawing order (after MATLAB's swap).
    sx1, sx2 = np.where(flip, x2, x1), np.where(flip, x1, x2)
    sy1, sy2 = np.where(flip, y2, y1), np.where(flip, y1, y2)

    seg = np.repeat(np.arange(x1.size), length)
    starts = np.cumsum(length) - length
    j = np.arange(seg.size) - starts[seg]
    k = np.where(flip[seg], length[seg] - 1 - j, j).astype(np.float64)

    # Slopes; a segment's unused slope (and a degenerate segment's 0/0) is set to 0.
    with np.errstate(divide="ignore", invalid="ignore"):
        mx = np.where(xmajor & (dx > 0), (sy2 - sy1) / (sx2 - sx1), 0.0)
        my = np.where(~xmajor, (sx2 - sx1) / (sy2 - sy1), 0.0)
    xm = xmajor[seg]
    degenerate = (dx == 0)[seg] & (dy == 0)[seg]
    # x-major: x = x1:x2, y = round(y1 + m·(x - x1)); y-major likewise with the axes swapped.
    px = np.where(xm, sx1[seg] + k, matlab_round(sx1[seg] + my[seg] * k))
    py = np.where(xm, matlab_round(sy1[seg] + mx[seg] * k), sy1[seg] + k)
    px = np.where(degenerate, x1[seg], px)
    py = np.where(degenerate, y1[seg], py)
    return px.astype(np.int64), py.astype(np.int64)


def edge_list(x: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """MATLAB ``poly2edgelist`` with its default scale of 5.

    :param x: polygon vertex columns (pixels, 1-based), closed.
    :param y: polygon vertex rows.
    :returns: the horizontal edges ``(xe, ye)`` on the fine grid, int64.
    """
    fx = matlab_round(SCALE * (np.asarray(x, dtype=np.float64) - 0.5) + 1)
    fy = matlab_round(SCALE * (np.asarray(y, dtype=np.float64) - 0.5) + 1)
    px, py = _intline(fx, fy)
    d = np.diff(px)
    idx = np.flatnonzero(d)
    xe = px[idx].copy()
    xe[d[idx] < 0] -= 1  # where x decreases, the edge is at x - 1
    ye = np.minimum(py[idx], py[idx + 1])  # same bias whichever way the polygon is traced
    return xe, ye


def _pixel_edges(
    x: np.ndarray, y: np.ndarray, rows: int, cols: int
) -> tuple[np.ndarray, np.ndarray]:
    """The first half of MATLAB ``edgelist2mask``: the edges that toggle each pixel column.

    :param x: polygon vertex columns.
    :param y: polygon vertex rows.
    :param rows: image height M.
    :param cols: image width N.
    :returns: 1-based ``(row, column)`` of each edge, int64; a pixel is inside when an odd
        number of edges lie at or above it in its column.
    """
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    if x[-1] != x[0] or y[-1] != y[0]:
        x, y = np.append(x, x[0]), np.append(y, y[0])
    xe, ye = edge_list(x, y)
    shift = (SCALE - 1) // 2
    on_centre = (xe + shift) % SCALE == 0  # only edges on a pixel's centre column count
    xe = (xe[on_centre] + shift) // SCALE
    ye = -((-(ye[on_centre] + shift)) // SCALE)  # ceil((ye + shift) / scale)
    keep = (xe >= 1) & (xe <= cols) & (ye <= rows)
    return np.maximum(ye[keep], 1), xe[keep]


def poly2mask(x: np.ndarray, y: np.ndarray, rows: int, cols: int) -> np.ndarray:
    """MATLAB ``poly2mask(x, y, M, N)``: the pixels inside a polygon.

    :param x: vertex columns, MATLAB's 1-based pixel coordinates.
    :param y: vertex rows.
    :param rows: image height M.
    :param cols: image width N.
    :returns: an M x N boolean mask; element ``[r - 1, c - 1]`` is MATLAB's ``BW(r, c)``.
    """
    er, ec = _pixel_edges(x, y, rows, cols)
    toggles = np.zeros((rows + 1, cols), dtype=np.int64)
    np.add.at(toggles, (er - 1, ec - 1), 1)
    return (np.cumsum(toggles, axis=0)[:rows] % 2).astype(bool)


def mask_centre(x: np.ndarray, y: np.ndarray, rows: int, cols: int) -> tuple[float, float, int]:
    """Centre of mass of ``poly2mask(x, y, rows, cols)`` without building the whole image.

    Only the columns the polygon's edges touch, from the highest edge row down, can hold
    pixels, so the parity fill runs on that window.

    :param x: vertex columns (1-based pixels).
    :param y: vertex rows.
    :param rows: image height M.
    :param cols: image width N.
    :returns: ``(mean column, mean row, pixel count)``, in MATLAB's 1-based coordinates;
        the means are NaN when no pixel is inside.
    """
    er, ec = _pixel_edges(x, y, rows, cols)
    if er.size == 0:
        return float("nan"), float("nan"), 0
    r0, c0, c1 = int(er.min()), int(ec.min()), int(ec.max())
    toggles = np.zeros((rows - r0 + 1, c1 - c0 + 1), dtype=np.int64)
    np.add.at(toggles, (er - r0, ec - c0), 1)
    inside = np.cumsum(toggles, axis=0) % 2 == 1
    r, c = np.nonzero(inside)
    count = int(r.size)
    if count == 0:
        return float("nan"), float("nan"), 0
    return float(c.mean() + c0), float(r.mean() + r0), count


def track_centres(contours: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
    """``calculateGravityTrackFrom`` for one track: centre of mass of every frame.

    The image size grows with the track: before frame ``i`` is filled, ``xmax`` and ``ymax``
    become the largest x and y seen in frames ``0 .. i``. The current frame is always
    included, so the mask never clips its contour.

    :param contours: one P x 2 array per frame, column 0 = x, column 1 = y (1-based pixels).
    :returns: ``(centres, pixel_counts)``: an n x 2 float64 array of (x, y) per frame, NaN
        where the filled contour covers no pixel, and an int64 array of mask pixel counts.
    """
    centres = np.empty((len(contours), 2))
    counts = np.empty(len(contours), dtype=np.int64)
    xmax = ymax = 0
    for i, curve in enumerate(contours):
        xmax = max(xmax, int(np.max(curve[:, 0])))
        ymax = max(ymax, int(np.max(curve[:, 1])))
        cx, cy, counts[i] = mask_centre(curve[:, 0], curve[:, 1], ymax, xmax)
        centres[i] = cx, cy
    return centres, counts
