"""numpy reference for BAM and ``shapemean`` (ticket E4), checked against MATLAB's golden averages.

Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).
Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4): C's review of
#49 (``briefs/week-03/C-review-49.md``). The Float32 margin is reported, the empty set returns an
empty array, line references are fixed, and ``--fixture`` writes the viewer's test data (Float64
vectors with a near-tie set, and the bundle's Float32 outlines) in place of ``--vectors``.

Ports ``4-Shape_Averaging/shapemean.m`` with its local ``BAM`` (lines 36-49; the average is lines
4-24), and the FFT fields of ``BAM/BAM_DM_frame.m:11-15``, to numpy in Float64. The two copies of
``BAM_DM_frame.m`` (``2-ShapeManifoldEmbedding/`` and ``BAM/``) agree on those lines. The viewer's
TypeScript port (``web/viewer/src/engine/bam.ts``) is tested against this to 1e-12; this is tested
against MATLAB through F5's golden file.

MATLAB semantics kept here, and in the port (plan E4 checklist):

- ``R = I - 1`` with 1-based ``I``, so the shift is the 0-based index of the maximum, and
  ``A([(1+R):end 1:R])`` is ``concat(A[R:], A[:R])``.
- ``max`` takes the **first** index on ties (``np.argmax`` does too).
- ``phi = atan2(imag, real)`` of ``Xcorr`` at that index.
- ``flipud`` of the 512 x 1 outline reverses its order.
- ``ifft`` divides by N (numpy's default, as MATLAB).
- ``d = sqrt(sum_u + sum_v - 2A)`` can be the root of a tiny negative number (a shape against
  itself), complex in MATLAB and NaN here. ``shapemean`` never uses ``d``.
- An empty selection gives an empty average (``shapemean.m:4-7``), not 512 NaN values.
- ``np.mean`` sums pairwise; MATLAB's ``mean`` and a plain loop sum in order. At 7,845 rows the
  difference is about 1e-15 relative, far inside 1e-12.

Usage, from ``web/converter`` (data on the development machine only)::

    .venv/bin/python scripts/bam_reference.py \\
        ../../../sse_example_data/experiment1/extracted/CellShapeData_med.mat \\
        ../../../sse_example_data/golden/golden_exp1.json --float32 \\
        [--fixture ../fixtures/bam-exp1 --bundle ../../../sse_example_data/bundles/exp1]
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from sse_convert.readers import ShapeData

POINTS = 512
#: Golden sets whose Float32 outlines go into the fixture, for the §7.2 gate in CI. The two large
#: sets (5,009 and 7,845 shapes, 20 and 32 MB of outlines) are checked locally only.
FIXTURE_GATE_SETS = ("first_50", "stack_1", "random_500_seed_42")
#: Shapes in the near-tie case: the most fragile ones in set ``all`` (C's review of #49, finding 2).
NEAR_TIE_SHAPES = 5


def fft_fields(c: np.ndarray) -> tuple[float, np.ndarray, np.ndarray]:
    """The BAM fields of one outline (``BAM_DM_frame.m:11-15``).

    :param c: the outline (``coords_comp``), 512 complex values.
    :returns: ``sum(real(c).^2+imag(c).^2)``, ``fft(conj(c))`` and ``fft(flipud(c))``.
    """
    return float(np.sum(c.real**2 + c.imag**2)), np.fft.fft(np.conj(c)), np.fft.fft(c[::-1])


def bam(
    sum_u: float, sum_v: float, fft_conj_u: np.ndarray, fft_flip_v: np.ndarray
) -> tuple[float, int, float, float]:
    """MATLAB's ``BAM`` (``shapemean.m:36-49``).

    :param sum_u: ``sum_curve`` of the shape being aligned.
    :param sum_v: ``sum_curve`` of the reference shape.
    :param fft_conj_u: ``fft_conj`` of the shape being aligned.
    :param fft_flip_v: ``fft_flip`` of the reference shape.
    :returns: ``(d, R, phi, gap)``: the distance (NaN where MATLAB's would be complex), the shift
        ``R`` (0-based index of the maximum), the angle, and the gap between the largest and the
        second-largest ``|Xcorr|``, relative to the largest.
    """
    xcorr = np.fft.ifft(fft_conj_u * fft_flip_v)
    mag = np.abs(xcorr)
    r = int(np.argmax(mag))
    a = float(mag[r])
    phi = float(np.arctan2(xcorr[r].imag, xcorr[r].real))
    gap = (a - float(np.partition(mag, -2)[-2])) / a if a > 0 else 0.0
    total = sum_u + sum_v - 2 * a
    d = float(np.sqrt(total)) if total >= 0 else float("nan")
    return d, r, phi, gap


def shapemean(
    outlines: np.ndarray,
    fields: list[tuple[float, np.ndarray, np.ndarray]],
    cellset_idx: list[int],
    middle_idx: int,
) -> tuple[np.ndarray, list[int], list[float], list[float]]:
    """MATLAB's ``shapemean`` (``shapemean.m:1-33``; the average is lines 4-24), 0-based indices.

    :param outlines: every shape's outline, N x 512 complex.
    :param fields: every shape's :func:`fft_fields`.
    :param cellset_idx: the selected shapes.
    :param middle_idx: the reference shape.
    :returns: the average (512 complex; empty for an empty selection), and each selected shape's
        shift, angle and relative ``|Xcorr|`` gap.
    """
    if len(cellset_idx) == 0:
        return np.empty(0, dtype=np.complex128), [], [], []
    sum_v, _, fft_flip_v = fields[middle_idx]
    rows = np.empty((len(cellset_idx), POINTS), dtype=np.complex128)
    shifts: list[int] = []
    angles: list[float] = []
    gaps: list[float] = []
    for k, idx in enumerate(cellset_idx):
        sum_u, fft_conj_u, _ = fields[idx]
        _, r, phi, gap = bam(sum_u, sum_v, fft_conj_u, fft_flip_v)
        rotated = np.exp(1j * phi) * outlines[idx]
        rows[k] = np.concatenate([rotated[r:], rotated[:r]])
        shifts.append(r)
        angles.append(phi)
        gaps.append(gap)
    return rows.mean(axis=0), shifts, angles, gaps


def read_outlines(mat: Path) -> np.ndarray:
    """Every ``point(i).coords_comp`` of a ``CellShapeData`` file, in Float64.

    :param mat: ``CellShapeData_med.mat`` (or the full or slim file).
    :returns: N x 512 complex128.
    """
    with ShapeData(mat) as sd:
        rows = [np.asarray(o, dtype=np.complex128).reshape(-1) for o in sd.iter_outlines()]
    return np.array(rows)


def to_float32(outlines: np.ndarray) -> np.ndarray:
    """The outlines as the bundle stores them: each coordinate rounded to Float32.

    :param outlines: N x 512 complex128.
    :returns: the same, rounded through Float32, as complex128.
    """
    return outlines.real.astype(np.float32).astype(np.float64) + 1j * outlines.imag.astype(
        np.float32
    ).astype(np.float64)


def read_bundle_outlines(bundle: Path) -> np.ndarray:
    """Every shape's outline from a bundle's shapes layer (BUNDLE_FORMAT §6), as stored.

    :param bundle: the bundle folder.
    :returns: N x 512 x 2 float32, in shape order (real, imaginary).
    """
    manifest = json.loads((bundle / "manifest.json").read_text())
    files = manifest["layers"]["points"]["files"]
    chunk_of = np.fromfile(bundle / files["chunk"]["path"], dtype="<u2")
    slot_of = np.fromfile(bundle / files["slot"]["path"], dtype="<u2")
    chunks = [
        np.fromfile(bundle / c["outlines"]["path"], dtype="<f4").reshape(c["count"], POINTS, 2)
        for c in manifest["layers"]["shapes"]["chunks"]
    ]
    return np.stack([chunks[c][s] for c, s in zip(chunk_of, slot_of, strict=True)])


def float32_margins(
    fields64: list[tuple[float, np.ndarray, np.ndarray]],
    fields32: list[tuple[float, np.ndarray, np.ndarray]],
    idx: list[int],
    ref: int,
) -> np.ndarray:
    """How far each shape's shift is from being changed by Float32 storage.

    :param fields64: every shape's :func:`fft_fields` from Float64 outlines.
    :param fields32: the same from Float32 outlines.
    :param idx: the selected shapes.
    :param ref: the reference shape.
    :returns: per shape, the relative ``|Xcorr|`` gap at Float64 divided by how much Float32 moves
        it (C's review of #49, finding 1). Above 1, Float32 cannot change the shift.
    """
    out = np.empty(len(idx))
    for k, i in enumerate(idx):
        g64 = bam(fields64[i][0], fields64[ref][0], fields64[i][1], fields64[ref][2])[3]
        g32 = bam(fields32[i][0], fields32[ref][0], fields32[i][1], fields32[ref][2])[3]
        out[k] = g64 / abs(g64 - g32) if g64 != g32 else np.inf
    return out


def write_fixture(
    out: Path,
    golden: dict,
    o64: np.ndarray,
    fields64: list[tuple[float, np.ndarray, np.ndarray]],
    b32: np.ndarray,
    near_tie: list[int],
) -> None:
    """Writes the viewer's E4 test data (``web/fixtures/bam-exp1/``).

    :param out: the folder.
    :param golden: the golden file.
    :param o64: every outline, Float64.
    :param fields64: every shape's :func:`fft_fields`.
    :param b32: every outline as the bundle stores it (N x 512 x 2 float32).
    :param near_tie: the most fragile shapes of set ``all``.
    """
    out.mkdir(parents=True, exist_ok=True)
    sets = {s["name"]: s for s in golden["index_sets"]["sets"]}
    first = sets["first_50"]
    every = sets["all"]
    cases = [
        ("first_50", [i - 1 for i in first["indices"]], first["reference_index"] - 1),
        ("near_tie", near_tie, every["reference_index"] - 1),
        ("empty", [], first["reference_index"] - 1),
    ]
    used64 = sorted({i for _, idx, ref in cases for i in (*idx, ref)})
    vectors = []
    for name, idx, ref in cases:
        mean, shifts, angles, gaps = shapemean(o64, fields64, idx, ref)
        vectors.append(
            {
                "name": name,
                "reference": ref,
                "indices": idx,
                "shifts": shifts,
                "angles": angles,
                "smallest_relative_gap": min(gaps) if gaps else None,
                "mean": {"re": mean.real.tolist(), "im": mean.imag.tolist()},
            }
        )
    gate = [sets[name] for name in FIXTURE_GATE_SETS]
    used32 = sorted({i - 1 for s in gate for i in (*s["indices"], s["reference_index"])})
    # Interleaved (re, im) per point, little-endian, as the bundle's chunks.
    pairs64 = np.stack([o64[used64].real, o64[used64].imag], axis=-1).astype("<f8")
    pairs64.tofile(out / "outlines.f64")
    b32[used32].astype("<f4").tofile(out / "outlines.f32")
    meta = {
        "about": "E4 test data: see README.md. Indices are 0-based.",
        "points": POINTS,
        "f64_shapes": used64,
        "f32_shapes": used32,
        "f32_gate_sets": list(FIXTURE_GATE_SETS),
        "vectors": vectors,
    }
    (out / "vectors.json").write_text(json.dumps(meta, indent=1) + "\n")


def main() -> None:
    """Compare the golden averages with this reference; optionally write the E4 fixture."""
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("mat", type=Path, help="CellShapeData_med.mat of the golden experiment")
    parser.add_argument("golden", type=Path, help="golden_exp1.json (F5)")
    parser.add_argument("--float32", action="store_true", help="also average Float32 outlines")
    parser.add_argument("--fixture", type=Path, help="write the viewer's E4 test data here")
    parser.add_argument("--bundle", type=Path, help="the experiment's bundle (needed by --fixture)")
    args = parser.parse_args()
    if args.fixture and not args.bundle:
        parser.error("--fixture needs --bundle")

    golden = json.loads(args.golden.read_text())
    if golden["meta"]["index_base"] != 1:
        raise SystemExit("expected 1-based indices in the golden file")
    started = time.perf_counter()
    o64 = read_outlines(args.mat)
    print(f"read {o64.shape[0]} outlines in {time.perf_counter() - started:.1f} s")
    variants = {"Float64": o64}
    b32 = None
    if args.bundle:
        b32 = read_bundle_outlines(args.bundle)
        stored = b32[..., 0].astype(np.float64) + 1j * b32[..., 1].astype(np.float64)
        same = np.array_equal(stored, to_float32(o64))
        print(f"bundle outlines equal the .mat's rounded to Float32: {same}")
        if not same:
            raise SystemExit("the bundle's outlines are not the .mat's rounded to Float32")
    if args.float32 or args.fixture:
        variants["Float32"] = to_float32(o64)
    fields = {name: [fft_fields(c) for c in o] for name, o in variants.items()}

    near_tie: list[int] = []
    for s in golden["index_sets"]["sets"]:
        idx = [i - 1 for i in s["indices"]]
        ref = s["reference_index"] - 1
        expected = np.asarray(s["mean"]["re"]) + 1j * np.asarray(s["mean"]["im"])
        scale = float(np.max(np.abs(expected)))
        base_shifts: list[int] = []
        for name, o in variants.items():
            mean, shifts, _, gaps = shapemean(o, fields[name], idx, ref)
            rel = float(np.max(np.abs(mean - expected))) / scale
            line = (
                f"{s['name']:>20} n={len(idx):5d} {name}: "
                f"max|ref - MATLAB| / max|MATLAB| = {rel:.2e}; "
                f"smallest relative |Xcorr| gap {min(gaps):.1e}"
            )
            if name == "Float64":
                base_shifts = shifts
            else:
                changed = sum(a != b for a, b in zip(base_shifts, shifts, strict=True))
                margins = float32_margins(fields["Float64"], fields[name], idx, ref)
                line += f"; shifts changed: {changed}; smallest Float32 margin {margins.min():.0f}x"
                if s["name"] == "all":
                    near_tie = [idx[k] for k in np.argsort(margins)[:NEAR_TIE_SHAPES]]
            print(line)

    if args.fixture:
        print(f"near-tie shapes (0-based): {near_tie}")
        write_fixture(args.fixture, golden, o64, fields["Float64"], b32, near_tie)
        print(f"wrote {args.fixture}")


if __name__ == "__main__":
    main()
