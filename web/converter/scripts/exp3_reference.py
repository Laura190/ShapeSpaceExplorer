"""Reference averages for Experiment 3, to check the viewer against (week 9, Experiment 3 fidelity).

Author: Claude (Opus 5.5, ``claude-opus-5-5``), working as developer C, 2026-12-26 (week 9).

MATLAB's reference results (``golden_exp1.json``) cover Experiment 1 only, so the viewer's
averages on Experiment 3, the acceptance dataset, had been checked against nothing. This script
computes, for five selections, what ``web/validation/matlab/average_selection.m`` computes:

- the reference shape: the medoid of ``SCORE(:,1:2)`` over the selection, the first of any tie
  (``getCenterCoordinate``), with ``SCORE`` built from ``point(i).SCORE`` as ``getScoreFrom``
  does;
- the average: ``shapemean`` over the selection, through the numpy port in ``bam_reference.py``
  (ticket E4), vectorised here over blocks of shapes.

Everything is read **from the .mat files, with the converter's readers**
(``sse_convert.readers`` and ``sse_convert.model``), not from the bundle, so the converter's
path (the MATLAB 5 readers, the chunking, the medoid at 37,818 shapes) is checked too. The
bundle is read only to cross-check what the converter wrote (``--bundle``).

**What this proves:** the viewer and our numpy port agree on Experiment 3. The port matches
MATLAB on Experiment 1 only (``bam_reference.py`` against ``golden_exp1.json``). So this checks
the data path at Experiment 3's scale, not MATLAB's semantics again.

For each selection it writes, into ``OUT``:

- ``<name>.csv``: the selection in the viewer's format (``selectionCsv``, 1-based);
- ``<name>.json``: ``average_selection.m``'s output format (``sse-matlab-selection``, version 1),
  with ``meta.script`` naming this script. Its ``reference_outline`` is kept for that format;
  with ``--bundle``, the script itself checks it against the bundle's stored outline.

Of ``validate``'s four cases, ``selection.indices`` and ``selection.dataset`` only confirm that
the files were paired correctly: this script writes both sides of each. The evidence is
``selection.reference`` and ``selection.mean``. The mean's difference includes the bundle's
Float32 rounding, since this script averages the ``.mat`` file's doubles.

*Updated 2026-12-26 by Claude (Opus 5.5, ``claude-opus-5-5``) as C, after A's review of #137:
point and set SCORE must agree, and each reference outline is checked against the bundle's.*

Then compare each with::

    npm run validate -- --bundle bundles/exp3 --selection OUT/<name>.csv --matlab OUT/<name>.json

Usage, from ``web/converter`` (data on the development machine only; about 3 GB of memory)::

    .venv/bin/python scripts/exp3_reference.py "$SSE_EXAMPLE_DATA/experiment 3/extracted" \\
        "$SSE_EXAMPLE_DATA/golden/exp3_reference" --bundle "$SSE_EXAMPLE_DATA/bundles/exp3"
"""

from __future__ import annotations

import argparse
import json
import platform
import sys
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from bam_reference import POINTS, read_bundle_outlines

from sse_convert.hilbert import hilbert_order
from sse_convert.model import build_model
from sse_convert.readers import SHAPE_FILE, ShapeData

#: Rows of the medoid's distance matrix computed at once: 256 x 37,818 Float64 is 77 MB.
MEDOID_BLOCK = 256
#: Shapes aligned at once in :func:`shapemean_blocks`.
MEAN_BLOCK = 1024
#: The writer's default chunk size (``Options.chunk_size``), which ``bundles/exp3`` used.
CHUNK_SIZE = 1024
#: The fixed seed of the random selection.
SEED = 42


@dataclass
class Selection:
    """One selection, and its reference result.

    :param name: a file name, without extension.
    :param what: one line saying what it is.
    :param indices: the shapes, 0-based, ascending.
    """

    name: str
    what: str
    indices: np.ndarray
    reference: int = -1
    runner_up_gap: float = float("nan")
    mean: np.ndarray | None = None
    smallest_bam_gap: float = float("nan")
    seconds: float = 0.0


def medoid(xy: np.ndarray, block: int = MEDOID_BLOCK) -> tuple[int, float]:
    """``getCenterCoordinate``: the point with the smallest sum of distances to all the others.

    MATLAB loops over ``i`` and ``j`` and keeps the first ``i`` whose sum is strictly smaller.
    Here the sums are computed a block of rows at a time (37,818 x 37,818 would be 11 GB) and
    the first minimum is taken. numpy sums each row pairwise, MATLAB in order; the difference
    is about 1e-13 relative, so the runner-up gap is returned to show it can't change the
    choice.

    :param xy: the selection's ``SCORE(:,1:2)``, n x 2 Float64.
    :param block: rows per block.
    :returns: the 0-based position of the medoid in the selection, and the gap between the
        smallest and the second-smallest sum, relative to the smallest (``inf`` for one point).
    """
    n = xy.shape[0]
    sums = np.empty(n)
    for start in range(0, n, block):
        part = xy[start : start + block]
        dx = part[:, 0, None] - xy[None, :, 0]
        dy = part[:, 1, None] - xy[None, :, 1]
        sums[start : start + block] = np.sqrt(dx * dx + dy * dy).sum(axis=1)
    best = int(np.argmin(sums))
    if n < 2:
        return best, float("inf")
    second = float(np.partition(sums, 1)[1])
    return best, (second - sums[best]) / sums[best] if sums[best] > 0 else float("inf")


def shapemean_blocks(
    outlines: np.ndarray, idx: np.ndarray, ref: int, block: int = MEAN_BLOCK
) -> tuple[np.ndarray, float]:
    """``shapemean`` (``bam_reference.shapemean``), a block of shapes at a time.

    The same steps as ``bam_reference.bam`` and ``shapemean``, on many rows at once: ``Xcorr =
    ifft(fft(conj(u)) .* fft(flipud(v)))``, the shift is the first index of the largest
    ``|Xcorr|``, ``phi`` its angle, and each shape is rotated by ``phi`` and shifted. The sum is
    kept in Float64 and divided at the end. ``tests/test_exp3_reference.py`` checks it against
    ``bam_reference.shapemean`` to 1e-12.

    :param outlines: every shape's outline, N x 512 complex128.
    :param idx: the selected shapes, 0-based.
    :param ref: the reference shape, 0-based.
    :param block: shapes per block.
    :returns: the average (512 complex128), and the smallest relative gap between the largest
        and the second-largest ``|Xcorr|`` in the selection (how near a shift was to a tie).
    """
    fft_flip_v = np.fft.fft(outlines[ref][::-1])
    total = np.zeros(POINTS, dtype=np.complex128)
    smallest_gap = float("inf")
    cols = np.arange(POINTS)
    for start in range(0, idx.size, block):
        u = outlines[idx[start : start + block]]
        xcorr = np.fft.ifft(np.fft.fft(np.conj(u), axis=1) * fft_flip_v[None, :], axis=1)
        mag = np.abs(xcorr)
        r = np.argmax(mag, axis=1)
        rows = np.arange(u.shape[0])
        top = mag[rows, r]
        second = np.partition(mag, -2, axis=1)[:, -2]
        gaps = np.where(top > 0, (top - second) / np.where(top > 0, top, 1), 0.0)
        smallest_gap = min(smallest_gap, float(gaps.min()))
        peak = xcorr[rows, r]
        phi = np.arctan2(peak.imag, peak.real)
        rotated = np.exp(1j * phi)[:, None] * u
        # concat(rotated[r:], rotated[:r]) per row: column k takes rotated[(k + r) mod 512].
        shifted = rotated[rows[:, None], (cols[None, :] + r[:, None]) % POINTS]
        total += shifted.sum(axis=0)
    return total / idx.size, smallest_gap


def to_pairs32(outline: np.ndarray) -> np.ndarray:
    """An outline as the bundle stores it: (real, imaginary) pairs in Float32.

    :param outline: 512 complex128 values.
    :returns: 512 x 2 float32.
    """
    return np.stack([outline.real, outline.imag], axis=-1).astype(np.float32)


def selection_csv(
    sel: Selection, stack: np.ndarray, track: np.ndarray, frame: np.ndarray, dataset: dict[str, str]
) -> str:
    """The selection as the viewer's Explorer saves it (``selectionCsv`` in ``export.ts``).

    :param sel: the selection.
    :param stack: each shape's stack number.
    :param track: each shape's track (0-based ``BigCellDataStruct`` entry).
    :param frame: each shape's position in its track, 0-based.
    :param dataset: the bundle's ``id``, ``revision`` and ``title``.
    :returns: the file's text.
    """
    lines = [
        "# ShapeSpaceExplorer viewer: selected shapes",
        f"# dataset: {dataset['id']}, revision {dataset['revision']} ({dataset['title']})",
        f"# filters: none (written by exp3_reference.py: {sel.what})",
        f"# shapes: {sel.indices.size} listed; 0 more selected but hidden by the filters, "
        "not listed",
        "# indices are 1-based, as in MATLAB: index = CellShapeData.point index; track = "
        "BigCellDataStruct entry (AbsIdx); frame = position in the track, from 1",
        "# MATLAB: T = readtable('this-file.csv', 'CommentStyle', '#'); idx = T.index;",
        "index,stack,track,frame",
    ]
    lines += [f"{i + 1},{stack[i]},{track[i] + 1},{frame[i] + 1}" for i in sel.indices]
    return "\n".join(lines) + "\n"


def reference_json(sel: Selection, outlines: np.ndarray, csv_name: str) -> dict[str, object]:
    """The result in ``average_selection.m``'s output format (``sse-matlab-selection`` 1).

    :param sel: the selection, with its result.
    :param outlines: every outline (for ``reference_outline``).
    :param csv_name: the CSV's file name.
    :returns: the JSON object.
    """
    assert sel.mean is not None
    ref = outlines[sel.reference]
    return {
        "format": "sse-matlab-selection",
        "format_version": 1,
        "csv": csv_name,
        "shape_file": SHAPE_FILE,
        "n": int(sel.indices.size),
        "indices": [int(i) + 1 for i in sel.indices],
        "reference_index": sel.reference + 1,
        "reference_position_in_set": int(np.searchsorted(sel.indices, sel.reference)) + 1,
        "mean": {"re": sel.mean.real.tolist(), "im": sel.mean.imag.tolist()},
        "reference_outline": {"re": ref.real.tolist(), "im": ref.imag.tolist()},
        "meta": {
            "script": "web/converter/scripts/exp3_reference.py",
            "about": "numpy port of average_selection.m, not MATLAB: " + sel.what,
            "index_base": 1,
            "medoid_runner_up_gap": sel.runner_up_gap,
            "smallest_bam_gap": sel.smallest_bam_gap,
            "seconds": round(sel.seconds, 1),
            "python": platform.python_version(),
            "numpy": np.__version__,
        },
    }


def selections(
    n: int, stack: np.ndarray, track: np.ndarray, chunk_of: np.ndarray
) -> list[Selection]:
    """The five selections of the brief.

    :param n: the number of shapes.
    :param stack: each shape's stack number.
    :param track: each shape's track.
    :param chunk_of: each shape's outline chunk.
    :returns: the selections.
    """
    rng = np.random.default_rng(SEED)
    stacks = np.unique(stack)
    lo, hi = int(stacks[len(stacks) // 2]), int(stacks[len(stacks) // 2 + 9])
    counts = np.bincount(track)
    longest = int(np.argmax(counts))
    last = int(chunk_of.max())
    return [
        Selection("all", f"all {n} shapes", np.arange(n)),
        Selection(
            f"stacks_{lo}_{hi}",
            f"stacks {lo} to {hi}",
            np.flatnonzero((stack >= lo) & (stack <= hi)),
        ),
        Selection(
            f"random_500_seed_{SEED}",
            f"500 shapes drawn with numpy default_rng({SEED}), without replacement",
            np.sort(rng.choice(n, 500, replace=False)),
        ),
        Selection(
            f"track_{longest + 1}",
            f"track {longest + 1} (BigCellDataStruct entry, 1-based), the longest",
            np.flatnonzero(track == longest),
        ),
        Selection(
            f"chunk_{last}", f"the last outline chunk ({last})", np.flatnonzero(chunk_of == last)
        ),
    ]


def main(argv: list[str] | None = None) -> int:
    """Compute and write the five references.

    :param argv: the command line (default: ``sys.argv[1:]``).
    :returns: 0, or 1 when a cross-check with the bundle fails.
    """
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("folder", type=Path, help="Experiment 3's analysis folder")
    parser.add_argument("out", type=Path, help="where to write the CSVs and JSONs")
    parser.add_argument("--bundle", type=Path, help="the converted bundle, to cross-check")
    parser.add_argument("--only", nargs="*", help="compute only these selections, by name")
    args = parser.parse_args(argv)
    started = time.perf_counter()
    failures = 0

    model = build_model(args.folder, check_contours=False, check_med=False)
    with ShapeData(args.folder / SHAPE_FILE) as sd:
        point_score = np.array(list(sd.iter_point_scores()))
        set_score = sd.score()
        outlines = np.array(list(sd.iter_outlines()))
    n = outlines.shape[0]
    print(f"read {n} shapes in {time.perf_counter() - started:.0f} s; model: {model.n_shapes}")
    same = np.array_equal(point_score, set_score)
    print(f"point(i).SCORE equals set.SCORE: {same}")
    # The medoid here uses point(i).SCORE, as getScoreFrom does; the viewer uses score.f64, the
    # converter's set.SCORE. If they ever differed, the reference case could fail for that alone
    # (A's review of #137).
    failures += not same
    chunk_of = np.empty(n, dtype=np.int64)
    order = hilbert_order(set_score, (0, 1))
    for cid, start in enumerate(range(0, n, CHUNK_SIZE)):
        chunk_of[order[start : start + CHUNK_SIZE]] = cid

    dataset = {"id": "sse-experiment-3", "revision": "1", "title": "Experiment 3"}
    if args.bundle:
        manifest = json.loads((args.bundle / "manifest.json").read_text(encoding="utf-8"))
        dataset = manifest["dataset"]
        files = manifest["layers"]["points"]["files"]
        checks = {
            "score.f64 equals set.SCORE": np.array_equal(
                np.fromfile(args.bundle / files["score"]["path"], "<f8").reshape(n, -1), set_score
            ),
            "stack.u16 equals the model's": np.array_equal(
                np.fromfile(args.bundle / files["stack"]["path"], "<u2"), model.stack
            ),
            "chunk.u16 equals the Hilbert chunks": np.array_equal(
                np.fromfile(args.bundle / files["chunk"]["path"], "<u2"), chunk_of
            ),
        }
        for what, ok in checks.items():
            print(f"bundle: {what}: {ok}")
            failures += not ok
        # Each reference shape's outline is checked against the bundle's below: the converter's
        # Float32 write, shape by shape (A's review of #137).
        stored = read_bundle_outlines(args.bundle)

    args.out.mkdir(parents=True, exist_ok=True)
    for sel in selections(n, model.stack, model.track, chunk_of):
        if args.only and sel.name not in args.only:
            continue
        t0 = time.perf_counter()
        pos, sel.runner_up_gap = medoid(point_score[sel.indices, :2])
        sel.reference = int(sel.indices[pos])
        sel.mean, sel.smallest_bam_gap = shapemean_blocks(outlines, sel.indices, sel.reference)
        sel.seconds = time.perf_counter() - t0
        if args.bundle:
            ok = np.array_equal(stored[sel.reference], to_pairs32(outlines[sel.reference]))
            print(f"bundle: the reference shape's outline is the .mat's in Float32: {ok}")
            failures += not ok
        csv_name = f"{sel.name}.csv"
        (args.out / csv_name).write_text(
            selection_csv(sel, model.stack, model.track, model.frame, dataset), encoding="utf-8"
        )
        (args.out / f"{sel.name}.json").write_text(
            json.dumps(reference_json(sel, outlines, csv_name)) + "\n", encoding="utf-8"
        )
        print(
            f"{sel.name:>22}: n={sel.indices.size:6d}, reference {sel.reference + 1} "
            f"(runner-up gap {sel.runner_up_gap:.1e}), smallest BAM gap "
            f"{sel.smallest_bam_gap:.1e}, {sel.seconds:.1f} s"
        )
    print(f"wrote {args.out} in {time.perf_counter() - started:.0f} s")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
