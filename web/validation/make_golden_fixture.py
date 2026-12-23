"""Make the golden-file fixture that lets CI run E6's golden checks.

Writes ``web/fixtures/golden-exp1/`` from the example data on the development machine:

- ``score_xy.f64``: columns 1-2 of Experiment 1's ``points/score.f64``, as ``[n, 2]`` little-endian
  float64, row by row (the two columns every slicer and medoid rule uses);
- ``stack.u16``: Experiment 1's ``points/stack.u16``, unchanged (the group rule needs each shape's
  stack);
- ``golden_exp1.subset.json.gz``: the ``slicer``, ``index_sets``, ``groups`` and ``fft`` sections of
  ``golden_exp1.json`` (ticket F5), with ``format``, ``format_version`` and part of ``meta``. The
  ``tracks`` section is left out (U4 uses it). Every number is written back with Python's shortest
  round-trip form, so each double is unchanged;
- ``4_Table_Group_Histograms.csv``: the client's MATLAB Space Slicer table of group counts per grid
  square (Experiment 1, 5 x 5, siKif1C and siControl; Q11), copied unchanged from
  ``golden/slicer_exp1_5x5_received_2026-12-23/``. U6 and E7 compare the viewer's counts with it;
- ``slicer_outlines.f32`` and ``slicer_outlines.json``: the bundle's Float32 outlines of every shape
  in a Space Slicer strip or grid square of at most ``SMALL_SLICE`` shapes, and of its reference, in
  the bundle's chunk layout (interleaved re, im, 512 points a shape), with the list of their 0-based
  indices. E7 averages those slices and squares in CI (the others need the whole bundle).

Run from the repository root, with the example data in ``$SSE_EXAMPLE_DATA``::

    python web/validation/make_golden_fixture.py "$SSE_EXAMPLE_DATA" web/fixtures/golden-exp1

``web/viewer/src/engine/golden.test.ts`` reads the fixture. When ``SSE_EXAMPLE_DATA`` is set, it
also checks that the fixture still equals the full files.

Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (E6 golden checks in CI).
Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23: copies the client's group
histogram table (ticket U6); and (ticket E7, week 5) the outlines of the small slicer strips and
squares.
Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E7, week 5): keeps the
``fft`` section too, so CI checks the FFT fields.
"""

from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

SECTIONS = ("format", "format_version", "slicer", "index_sets", "groups", "fft")
META_KEYS = ("script", "script_version", "created", "analysis_folder", "index_base", "notes")
ENV_KEYS = ("matlab_version", "matlab_release", "input_files")
#: The client's Space Slicer run that Q11 checked, and the table U6 compares with.
SLICER_RUN = "slicer_exp1_5x5_received_2026-12-23"
GROUP_TABLE = "4_Table_Group_Histograms.csv"
#: Strips and squares of at most this many shapes get their outlines in the fixture (E7).
SMALL_SLICE = 64
OUTLINES = "slicer_outlines"


def small_slice_shapes(golden: dict, limit: int = SMALL_SLICE) -> list[int]:
    """The shapes of every slicer strip and grid square with at most ``limit`` shapes, and their references.

    :param golden: The parsed ``golden_exp1.json`` (1-based indices).
    :param limit: The largest strip or square to include.
    :returns: Sorted 0-based shape indices, without repeats.
    """
    slicer = golden["slicer"]
    base = golden["meta"]["index_base"]
    bin_x = np.asarray(slicer["x"]["bin"])
    bin_y = np.asarray(slicer["y"]["bin"])
    shapes: set[int] = set()
    for axis, bins in (("x", bin_x), ("y", bin_y)):
        for s in slicer[axis]["slices"]:
            if s["n"] <= limit:
                shapes.update(int(i) for i in np.flatnonzero(bins == s["slice"]))
                shapes.add(s["reference_index"] - base)
    for cell in slicer["squares"]["cells"]:
        if 0 < cell["n"] <= limit:
            members = np.flatnonzero((bin_x == cell["x_slice"]) & (bin_y == cell["y_slice"]))
            shapes.update(int(i) for i in members)
            shapes.add(cell["reference_index"] - base)
    return sorted(shapes)


def bundle_outlines(bundle: Path, manifest: dict, shapes: list[int]) -> bytes:
    """Read shapes' outlines from a bundle's chunks, unchanged.

    :param bundle: The bundle folder.
    :param manifest: Its parsed ``manifest.json``.
    :param shapes: 0-based shape indices.
    :returns: Their outlines, one after another, as the chunks store them.
    """
    files = manifest["layers"]["points"]["files"]
    layer = manifest["layers"]["shapes"]
    chunk_of = np.fromfile(bundle / files["chunk"]["path"], dtype="<u2")
    slot_of = np.fromfile(bundle / files["slot"]["path"], dtype="<u2")
    slot_bytes = 2 * layer["points_per_outline"] * 4
    paths = {c["id"]: bundle / c["outlines"]["path"] for c in layer["chunks"]}
    out = bytearray()
    for shape in shapes:
        with paths[int(chunk_of[shape])].open("rb") as f:
            f.seek(int(slot_of[shape]) * slot_bytes)
            data = f.read(slot_bytes)
        if len(data) != slot_bytes:
            raise ValueError(f"short read for shape {shape}")
        out += data
    return bytes(out)


def golden_subset(golden: dict) -> dict:
    """Keep the parts of the golden file that E6's and E7's checks read.

    :param golden: The parsed ``golden_exp1.json``.
    :returns: A smaller dictionary with the same values.
    """
    subset = {key: golden[key] for key in SECTIONS}
    meta = {key: golden["meta"][key] for key in META_KEYS}
    meta["environment"] = {key: golden["meta"]["environment"][key] for key in ENV_KEYS}
    meta["subset_of"] = "golden_exp1.json: slicer, index_sets, groups and fft only (fixture for CI)"
    subset["meta"] = meta
    return subset


def main() -> None:
    """Write the fixture.

    :raises ValueError: If the bundle's score file isn't ``[n, d]`` float64 with ``d >= 2``.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("data", type=Path, help="the example data folder (holds golden/ and bundles/)")
    parser.add_argument("out", type=Path, help="the fixture folder to write")
    args = parser.parse_args()

    bundle = args.data / "bundles" / "exp1"
    manifest = json.loads((bundle / "manifest.json").read_text(encoding="utf-8"))
    files = manifest["layers"]["points"]["files"]
    score_file = files["score"]
    if score_file["dtype"] != "f64" or len(score_file["shape"]) != 2 or score_file["shape"][1] < 2:
        raise ValueError(f"unexpected score file: {score_file}")
    n, dims = score_file["shape"]
    score = np.fromfile(bundle / score_file["path"], dtype="<f8").reshape(n, dims)

    args.out.mkdir(parents=True, exist_ok=True)
    np.ascontiguousarray(score[:, :2]).astype("<f8").tofile(args.out / "score_xy.f64")
    (args.out / "stack.u16").write_bytes((bundle / files["stack"]["path"]).read_bytes())

    golden = json.loads((args.data / "golden" / "golden_exp1.json").read_text(encoding="utf-8"))
    text = json.dumps(golden_subset(golden), separators=(",", ":"), allow_nan=False)
    # mtime=0 keeps the file byte-identical from one run to the next.
    (args.out / "golden_exp1.subset.json.gz").write_bytes(gzip.compress(text.encode(), 9, mtime=0))
    table = args.data / "golden" / SLICER_RUN / GROUP_TABLE
    (args.out / GROUP_TABLE).write_bytes(table.read_bytes())

    shapes = small_slice_shapes(golden)
    (args.out / f"{OUTLINES}.f32").write_bytes(bundle_outlines(bundle, manifest, shapes))
    about = {
        "about": f"Float32 outlines (bundle chunk layout) of every slicer strip and grid square of at most {SMALL_SLICE} shapes, and their references, in this order. Indices are 0-based.",
        "points_per_outline": manifest["layers"]["shapes"]["points_per_outline"],
        "shapes": shapes,
    }
    (args.out / f"{OUTLINES}.json").write_text(json.dumps(about, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
