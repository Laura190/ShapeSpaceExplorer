"""Known values of a bundle, read from the source ``.mat`` files, for the contract test (F6).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-23 (ticket F6,
after A's review: the contract test checked structure and hashes but not values or layout).

:func:`expected_values` reads a few values straight from the analysis folder, with the readers
and the model, never from a bundle. ``web/viewer/src/data/contract.test.ts`` then checks that
the viewer finds the same values in the bundle. So a change of layout on either side fails, such
as a transposed score table, a reversed column or a different contour layout. Values are written
so that JSON round-trips them exactly. Float64 scores are kept as they are. Float32 values
(features, outlines) are first rounded to Float32, as the bundle stores them, and NaN becomes
``null``.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np

from sse_convert.model import build_model
from sse_convert.readers import (
    CELL_ARRAY_FILE,
    MORPH_FILE,
    SHAPE_FILE,
    CellArrayData,
    MorphData,
    ShapeData,
)
from sse_convert.writer import FEATURE_KINDS


def _f32(value: float) -> float | None:
    """A value as Float32 would store it, or ``None`` for NaN.

    :param value: the value.
    :returns: the Float32 value as a Python float, or ``None``.
    """
    v = float(np.float32(value))
    return None if np.isnan(v) else v


def _nth(iterator: Any, n: int) -> Any:
    """The element at position ``n`` of an iterator.

    :param iterator: the iterator.
    :param n: the 0-based position.
    :returns: that element.
    """
    for i, item in enumerate(iterator):
        if i == n:
            return item
    raise IndexError(n)


def expected_values(folder: str | Path, subset_tracks: list[int] | None = None) -> dict[str, Any]:
    """Read the values the contract test checks, from the source files.

    :param folder: the analysis folder.
    :param subset_tracks: the tracks kept, for a subset bundle (``convert --subset-tracks``).
    :returns: shape count; ``score`` rows of the first and last shapes; ``stack``, ``track`` and
        ``frame`` of the first, second and last shapes; ``Area`` of the first and last shapes;
        the first feature value that is NaN, if any; point 0 of shape 0's outline; and the first
        track's id, frame count and the point count of its first contour. Shapes are numbered
        as in the bundle.
    """
    folder = Path(folder)
    model = build_model(folder, check_contours=False, check_med=False)
    source = np.arange(model.n_shapes)
    if subset_tracks is not None:
        model, keep = model.subset(subset_tracks)
        source = source[keep]
    n = model.n_shapes
    picks = [0, 1, n - 1]

    with ShapeData(folder / SHAPE_FILE) as sd:
        score = sd.score()[source]
        outline = _nth(sd.iter_outlines(), int(source[0]))
    with MorphData(folder / MORPH_FILE) as md:
        area = md.read_scalar("Area")[source]
        missing = None
        for name in (f for f in md.fields if f in FEATURE_KINDS):
            gaps = np.flatnonzero(np.isnan(md.read_scalar(name)[source]))
            if gaps.size:
                missing = {"name": name, "shape": int(gaps[0]), "value": None}
                break
    first = model.tracks[0]
    with CellArrayData(folder / CELL_ARRAY_FILE) as ca:
        contour = _nth(ca.iter_contours(), int(source[first.first_shape]))

    return {
        "shapes": n,
        "score": {str(i): score[i].tolist() for i in (0, n - 1)},
        "stack": {str(i): int(model.stack[i]) for i in picks},
        "track": {str(i): int(model.track[i]) for i in picks},
        "frame": {str(i): int(model.frame[i]) for i in picks},
        "feature": [
            *({"name": "Area", "shape": i, "value": _f32(area[i])} for i in (0, n - 1)),
            *([missing] if missing else []),
        ],
        "outline0": [_f32(outline[0].real), _f32(outline[0].imag)],
        "first_track": {
            "id": first.id,
            "n_frames": first.n_frames,
            "first_contour_points": int(contour.shape[0]),
        },
    }


def write_expected(path: str | Path, values: dict[str, Any]) -> None:
    """Write the values as JSON.

    :param path: the output file.
    :param values: from :func:`expected_values`.
    """
    Path(path).write_text(json.dumps(values, indent=1) + "\n", encoding="utf-8")
