"""U5 reference values: four priority features for a fixed set of Experiment 3 shapes.

Author: Claude (Opus 5.5, claude-opus-5-5), working as C, 2026-12-24 (week 6, ticket U5).

U5's "done when" checks the client's four priority features against MATLAB's own values:
``Dist_ratio``, ``Solidity``, ``Eccentricity`` and ``Orientation`` (plan §6 U5). This script
reads them for about 50 shapes **straight from MATLAB's** ``Morphframe.mat`` **with h5py**, not
through ``sse_convert``, so that a test of the converter or the viewer against them is
independent of the converter's own reader. It also reads ``Dist_min`` and ``Dist_max``, to check
that ``Dist_ratio`` is ``Dist_min / Dist_max`` (``3-ShapeFeatures/Morph_Props.m:30``).

The shapes are chosen by fixed rules, so running the script again gives the same file:

1. the smallest and the largest value of each feature;
2. Orientation closest to +90° and to -90° (five each), because both ends mean the same axis
   and need a cyclic colour map, and the one closest to 0°;
3. NaN or empty values of any of the four features, if there are any (up to ten);
4. the largest difference between ``Dist_ratio`` and ``Dist_min / Dist_max``, if any differ;
5. the first and the last shape;
6. evenly spaced shapes until there are :data:`TARGET` in all.

Shape indices are 0-based positions in ``morphframe``: MATLAB's index minus one, which is also
the shape's row in a bundle (``web/schema/BUNDLE_FORMAT.md``).

Usage, from ``web/converter`` (data on the development machine only)::

    .venv/bin/python scripts/u5_reference.py \\
        "$SSE_DATA/experiment 3/extracted/Morphframe.mat" ../fixtures/u5-features/u5-features.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from collections.abc import Iterable
from pathlib import Path

import h5py
import numpy as np

#: The client's priority features (plan §6 U5), in the client's order.
FEATURES = ("Dist_ratio", "Solidity", "Eccentricity", "Orientation")
#: Also read, for the ``Dist_ratio`` check.
DIST_PARTS = ("Dist_min", "Dist_max")
#: How many shapes the reference holds.
TARGET = 50
#: How many shapes to take at each end of Orientation's range.
ORIENTATION_ENDS = 5
#: At most this many shapes with missing values.
MISSING_MAX = 10
#: The struct array in ``Morphframe.mat`` (``Morph_Props.m``'s ``save``).
VARIABLE = "morphframe"


def read_fields(path: Path, names: Iterable[str]) -> dict[str, np.ndarray]:
    """Read scalar fields of ``morphframe`` for every shape, with h5py only.

    A v7.3 struct array is an HDF5 group with one dataset per field; each holds one object
    reference per shape (an N x 1 array), pointing at that shape's value in ``#refs#``.

    :param path: ``Morphframe.mat`` (MATLAB v7.3).
    :param names: the fields to read.
    :returns: one float64 array per field, NaN where the element is empty or not one number.
    :raises KeyError: if the file has no ``morphframe`` or no such field.
    """
    values = {}
    with h5py.File(path, "r") as f:
        group = f[VARIABLE]
        for name in names:
            refs = group[name][()].reshape(-1)
            column = np.full(refs.size, np.nan)
            for i, ref in enumerate(refs):
                element = f[ref]
                if element.size == 1:
                    column[i] = float(np.asarray(element[()]).reshape(-1)[0])
            values[name] = column
    return values


def sha256(path: Path) -> str:
    """The sha256 of a file, read in 1 MiB blocks.

    :param path: the file.
    :returns: the hex digest.
    """
    digest = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(1 << 20):
            digest.update(block)
    return digest.hexdigest()


def choose(values: dict[str, np.ndarray], target: int = TARGET) -> dict[int, list[str]]:
    """Choose the shapes, by the rules in the module docstring.

    :param values: the fields from :func:`read_fields`, including :data:`DIST_PARTS`.
    :param target: how many shapes to choose.
    :returns: shape index → the reasons it was chosen, in the order the rules found them.
    """
    n = values[FEATURES[0]].size
    why: dict[int, list[str]] = {}

    def add(index: int, reason: str) -> None:
        why.setdefault(int(index), []).append(reason)

    for name in FEATURES:
        column = values[name]
        if np.isfinite(column).any():
            add(np.nanargmin(column), f"{name} smallest")
            add(np.nanargmax(column), f"{name} largest")
    orientation = values["Orientation"]
    finite = np.flatnonzero(np.isfinite(orientation))
    for end in (90.0, -90.0):
        # A stable sort, so ties keep index order.
        nearest = finite[np.argsort(np.abs(orientation[finite] - end), kind="stable")]
        for index in nearest[:ORIENTATION_ENDS]:
            add(index, f"Orientation near {end:+.0f}")
    if finite.size:
        add(finite[np.argmin(np.abs(orientation[finite]))], "Orientation nearest 0")
    missing = np.flatnonzero(~np.all([np.isfinite(values[name]) for name in FEATURES], axis=0))
    for index in missing[:MISSING_MAX]:
        add(index, "missing value")
    difference = np.abs(values["Dist_ratio"] - values["Dist_min"] / values["Dist_max"])
    if np.nanmax(difference, initial=0.0) > 0:
        add(np.nanargmax(difference), "Dist_ratio differs most from Dist_min / Dist_max")
    add(0, "first shape")
    add(n - 1, "last shape")
    for index in np.linspace(0, n - 1, target).round().astype(int):
        if len(why) >= target:
            break
        if int(index) not in why:
            add(index, "evenly spaced")
    return dict(sorted(why.items()))


def number(value: float) -> float | None:
    """A float for JSON: ``None`` for NaN (JSON has no NaN).

    :param value: the value.
    :returns: the value, or ``None``.
    """
    return None if math.isnan(value) else float(value)


def dist_ratio_check(values: dict[str, np.ndarray]) -> dict[str, object]:
    """Compare ``Dist_ratio`` with ``Dist_min / Dist_max`` for every shape.

    :param values: the fields from :func:`read_fields`.
    :returns: the counts and the largest absolute difference, for the reference file.
    """
    ratio = values["Dist_min"] / values["Dist_max"]
    stored = values["Dist_ratio"]
    both = np.isfinite(ratio) & np.isfinite(stored)
    difference = np.abs(stored[both] - ratio[both])
    return {
        "shapes": int(stored.size),
        "compared": int(both.sum()),
        "exactly_equal": int((difference == 0).sum()),
        "largest_difference": float(difference.max(initial=0.0)),
    }


def build(path: Path) -> dict[str, object]:
    """Read ``Morphframe.mat`` and build the reference.

    :param path: Experiment 3's ``Morphframe.mat``.
    :returns: the reference, as written to JSON.
    """
    values = read_fields(path, FEATURES + DIST_PARTS)
    chosen = choose(values)
    n = values[FEATURES[0]].size
    return {
        "about": (
            "U5 reference: four priority features of Experiment 3, read from MATLAB's "
            "Morphframe.mat with h5py (not through sse_convert). Written by "
            "web/converter/scripts/u5_reference.py; see README.md."
        ),
        "author": "Claude (Opus 5.5, claude-opus-5-5), working as C, 2026-12-24",
        "dataset": "sse-experiment-3",
        "source": {
            "file": path.name,
            "variable": VARIABLE,
            "bytes": path.stat().st_size,
            "sha256": sha256(path),
            "shapes": n,
        },
        "index": "0-based position in morphframe (MATLAB index - 1), the shape's bundle row",
        "features": list(FEATURES),
        "missing_in_source": {
            name: int((~np.isfinite(values[name])).sum()) for name in FEATURES + DIST_PARTS
        },
        "range_in_source": {
            name: [number(np.nanmin(values[name])), number(np.nanmax(values[name]))]
            for name in FEATURES
        },
        "dist_ratio_check": dist_ratio_check(values),
        "shapes": [
            {
                "index": index,
                "why": reasons,
                **{name: number(values[name][index]) for name in FEATURES + DIST_PARTS},
            }
            for index, reasons in chosen.items()
        ],
    }


def main(argv: list[str] | None = None) -> int:
    """Write the reference file.

    :param argv: the arguments, without the program name.
    :returns: 0.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("morphframe", type=Path, help="Experiment 3's Morphframe.mat")
    parser.add_argument("out", type=Path, help="the JSON file to write")
    args = parser.parse_args(argv)
    reference = build(args.morphframe)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    # Python's repr of a float reads back as the same float64, so values survive JSON exactly.
    args.out.write_text(json.dumps(reference, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {args.out}: {len(reference['shapes'])} shapes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
