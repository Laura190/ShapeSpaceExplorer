"""Numbers for the C4 size and time report, read from finished bundles.

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-22 (ticket C4).

Three commands, each reading only bundles (never the ``.mat`` files):

``layers BUNDLE...``
    Bytes per layer (points, features, groups, shapes, tracks, manifest).
``chunks BUNDLE... [--json FILE]``
    For each bundle, the outline chunks (and their bytes) that four selections touch: the
    median-sized stack, x slice 3 of 5 on ``score[:, 0]``, 5,000 random shapes (seed 42) and all
    shapes. ``--json`` writes the chunk lists, for B's browser read times.
``int16 BUNDLE``
    What storing outlines as Int16 would give: the bytes, and the largest rounding error when
    each chunk is quantised to its own outline bounding box, as a fraction of each shape's size
    (``max |point|``, as in the fidelity gate, implementation plan §7.2).

Run it from ``web/converter`` with the converter's environment::

    .venv/bin/python scripts/size_report.py chunks ../../../sse_example_data/bundles/exp3-c*
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np

from sse_convert.bundle import iter_file_refs, read_array, read_manifest

#: x slice 3 of 5, as the Space Slicer numbers them (1-based).
SLICES, SLICE = 5, 3
RANDOM_SHAPES, SEED = 5000, 42


def slicer_bin(values: np.ndarray, n: int) -> np.ndarray:
    """The Space Slicer's bin of each value, 1 to ``n`` (``SpaceSlicer.m`` ``compSliceGrouping``).

    Every value starts in bin 1; for ``i = 2 .. n`` values above ``bounds(i)`` move to bin ``i``,
    with ``bounds = linspace(min, max, n + 1)``. numpy's ``linspace`` can differ from MATLAB
    R2024a's in the last bit of an inner bound; that does not matter for chunk counts.

    :param values: the projection (here ``score[:, 0]``).
    :param n: the number of slices.
    :returns: the bin of each value, int64, 1-based.
    """
    bounds = np.linspace(values.min(), values.max(), n + 1)
    bins = np.ones(values.size, dtype=np.int64)
    for i in range(2, n + 1):
        bins[values > bounds[i - 1]] = i
    return bins


def selections(root: Path, manifest: dict[str, Any]) -> dict[str, np.ndarray]:
    """The four selections, as sorted shape indices.

    :param root: the bundle folder.
    :param manifest: its manifest.
    :returns: ``{name: indices}``.
    """
    files = manifest["layers"]["points"]["files"]
    score = read_array(root, files["score"])
    stack = read_array(root, files["stack"]).astype(np.int64)
    n = score.shape[0]
    labels, counts = np.unique(stack, return_counts=True)
    order = np.lexsort((labels, counts))  # by size, then label
    median = int(labels[order[(len(order) - 1) // 2]])
    rng = np.random.default_rng(SEED)
    return {
        f"stack {median} (median size)": np.flatnonzero(stack == median),
        f"x slice {SLICE} of {SLICES}": np.flatnonzero(slicer_bin(score[:, 0], SLICES) == SLICE),
        f"{RANDOM_SHAPES:,} random (seed {SEED})": np.sort(
            rng.choice(n, size=min(RANDOM_SHAPES, n), replace=False)
        ),
        "all shapes": np.arange(n),
    }


def chunk_counts(root: Path) -> dict[str, Any]:
    """Chunks and bytes each selection touches in one bundle.

    :param root: a bundle with the shapes layer.
    :returns: chunk size, chunk total and, per selection, the shape count, the chunk ids,
        their outline and index bytes, and the outline bytes the shapes themselves need. The
        random selection also lists its shape indices, since numpy's generator is not easily
        repeated elsewhere.
    """
    m = read_manifest(root)
    shapes = m["layers"]["shapes"]
    chunk_of = read_array(root, m["layers"]["points"]["files"]["chunk"]).astype(np.int64)
    outline_bytes = np.array([c["outlines"]["bytes"] for c in shapes["chunks"]])
    index_bytes = np.array([c["index"]["bytes"] for c in shapes["chunks"]])
    out: dict[str, Any] = {
        "bundle": str(root),
        "chunk_size": shapes["chunk_size"],
        "chunks": len(shapes["chunks"]),
        "selections": {},
    }
    for name, idx in selections(root, m).items():
        ids = np.unique(chunk_of[idx])
        out["selections"][name] = {
            "shapes": int(idx.size),
            "chunks": ids.tolist(),
            "outline_bytes": int(outline_bytes[ids].sum()),
            "index_bytes": int(index_bytes[ids].sum()),
            "useful_bytes": int(idx.size * shapes["points_per_outline"] * 2 * 4),
        }
        if name.startswith(f"{RANDOM_SHAPES:,} random"):  # not reproducible outside numpy
            out["selections"][name]["shape_indices"] = idx.tolist()
    return out


def layer_bytes(root: Path) -> dict[str, int]:
    """Bytes of each layer's files, plus the manifest.

    :param root: a bundle.
    :returns: ``{layer: bytes}``; the points columns written by other layers (``chunk``,
        ``slot`` by shapes; ``track``, ``frame`` by tracks) are counted with those layers.
    """
    m = read_manifest(root)
    owner = {"chunk": "shapes", "slot": "shapes", "track": "tracks", "frame": "tracks"}
    sizes: dict[str, int] = {}
    for label, ref in iter_file_refs(m):
        layer, _, rest = label.partition(".")
        if layer == "points":
            layer = owner.get(rest, "points")
        sizes[layer] = sizes.get(layer, 0) + int(ref["bytes"])
    sizes["manifest"] = (root / "manifest.json").stat().st_size
    sizes["total"] = sum(sizes.values())
    return sizes


def int16_estimate(root: Path) -> dict[str, Any]:
    """Bytes and worst rounding error if each chunk's outlines were quantised to Int16.

    Each chunk is mapped onto ``-32768 .. 32767`` over its own outline bounding box, x and y
    separately (``round``, then back to Float64). The error of a shape is its largest
    ``|dequantised - float32|`` over its points and both axes, divided by its ``max |point|``.

    :param root: a bundle with the shapes layer.
    :returns: Float32 and Int16 bytes, the largest and median relative error over all shapes,
        the number of shapes over the gate's 1e-5, the shape with the largest error, and the
        same error if each shape were quantised to its own bounding box instead.
    """
    m = read_manifest(root)
    shapes = m["layers"]["shapes"]
    worst: list[np.ndarray] = []
    own: list[np.ndarray] = []
    ids: list[np.ndarray] = []
    f32 = 0
    for c in shapes["chunks"]:
        xy = read_array(root, c["outlines"]).astype(np.float64)  # count x P x 2
        f32 += c["outlines"]["bytes"]
        lo = xy.min(axis=(0, 1))
        hi = xy.max(axis=(0, 1))
        step = (hi - lo) / 65535
        q = np.round((xy - lo) / step) - 32768
        back = (q + 32768) * step + lo
        size = np.abs(xy).reshape(xy.shape[0], -1).max(axis=1)
        err = np.abs(back - xy).reshape(xy.shape[0], -1).max(axis=1)
        worst.append(err / size)
        # The same with each shape quantised to its own box (4 more floats per shape).
        slo, shi = xy.min(axis=1, keepdims=True), xy.max(axis=1, keepdims=True)
        sstep = (shi - slo) / 65535
        sback = np.round((xy - slo) / sstep) * sstep + slo
        own.append(np.abs(sback - xy).reshape(xy.shape[0], -1).max(axis=1) / size)
        ids.append(read_array(root, c["index"]).astype(np.int64))
    rel = np.concatenate(worst)
    shape_ids = np.concatenate(ids)
    k = int(np.argmax(rel))
    return {
        "float32_bytes": f32,
        "int16_bytes": f32 // 2,
        "max_relative_error": float(rel.max()),
        "median_relative_error": float(np.median(rel)),
        "shapes_over_1e-5": int((rel > 1e-5).sum()),
        "shapes": int(rel.size),
        "worst_shape": int(shape_ids[k]),
        "per_shape_box_max_relative_error": float(np.concatenate(own).max()),
        "per_shape_box_shapes_over_1e-5": int((np.concatenate(own) > 1e-5).sum()),
    }


def main(argv: list[str] | None = None) -> int:
    """Command line.

    :param argv: arguments (default ``sys.argv[1:]``).
    :returns: exit code.
    """
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("layers")
    s.add_argument("bundles", nargs="+", type=Path)
    s = sub.add_parser("chunks")
    s.add_argument("bundles", nargs="+", type=Path)
    s.add_argument("--json", type=Path, help="write the chunk lists to this file")
    s = sub.add_parser("int16")
    s.add_argument("bundles", nargs="+", type=Path)
    args = p.parse_args(argv)

    if args.cmd == "layers":
        for b in args.bundles:
            print(b, json.dumps(layer_bytes(b)))
    elif args.cmd == "chunks":
        results = [chunk_counts(b) for b in args.bundles]
        print(
            f"{'bundle':<12} {'selection':<26} {'shapes':>7} {'chunks':>9} {'MB read':>8}"
            f" {'MB needed':>9}"
        )
        for r in results:
            for name, s in r["selections"].items():
                print(
                    f"{Path(r['bundle']).name:<12} {name:<26} {s['shapes']:>7,} "
                    f"{len(s['chunks']):>4} / {r['chunks']:<3} {s['outline_bytes'] / 1e6:>8.1f}"
                    f" {s['useful_bytes'] / 1e6:>9.1f}"
                )
        if args.json:
            args.json.write_text(json.dumps(results, separators=(",", ":")) + "\n")
    else:
        for b in args.bundles:
            print(b, json.dumps(int16_estimate(b), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
