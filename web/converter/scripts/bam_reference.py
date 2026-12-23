"""numpy reference for BAM and ``shapemean`` (ticket E4), checked against MATLAB's golden averages.

Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).

Ports ``4-Shape_Averaging/shapemean.m`` with its local ``BAM`` (lines 38-50), and the FFT fields
of ``BAM/BAM_DM_frame.m:11-15``, to numpy in Float64. The viewer's TypeScript port (E4) is tested
against this, to 1e-12; this is tested against MATLAB through F5's golden file.

MATLAB semantics kept here, and to keep in the port (plan E4 checklist):

- ``R = I - 1`` with 1-based ``I``, so the shift is the 0-based index of the maximum, and
  ``A([(1+R):end 1:R])`` is ``concat(A[R:], A[:R])``.
- ``max`` takes the **first** index on ties (``np.argmax`` does too).
- ``phi = atan2(imag, real)`` of ``Xcorr`` at that index.
- ``flipud`` of the 512 x 1 outline reverses its order.
- ``ifft`` divides by N (numpy's default, as MATLAB).
- ``d = sqrt(sum_u + sum_v - 2A)`` can be the root of a tiny negative number (a shape against
  itself), complex in MATLAB and NaN here. ``shapemean`` never uses ``d``.

Usage, from ``web/converter`` (data on the development machine only)::

    .venv/bin/python scripts/bam_reference.py \\
        ../../../sse_example_data/experiment1/extracted/CellShapeData_med.mat \\
        ../../../sse_example_data/golden/golden_exp1.json [--float32] [--vectors out.json]
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from sse_convert.readers import ShapeData

POINTS = 512


def fft_fields(c: np.ndarray) -> tuple[float, np.ndarray, np.ndarray]:
    """The BAM fields of one outline (``BAM_DM_frame.m:11-15``).

    :param c: the outline (``coords_comp``), 512 complex values.
    :returns: ``sum(real(c).^2+imag(c).^2)``, ``fft(conj(c))`` and ``fft(flipud(c))``.
    """
    return float(np.sum(c.real**2 + c.imag**2)), np.fft.fft(np.conj(c)), np.fft.fft(c[::-1])


def bam(
    sum_u: float, sum_v: float, fft_conj_u: np.ndarray, fft_flip_v: np.ndarray
) -> tuple[float, int, float, float]:
    """MATLAB's ``BAM`` (``shapemean.m:38-50``).

    :param sum_u: ``sum_curve`` of the shape being aligned.
    :param sum_v: ``sum_curve`` of the reference shape.
    :param fft_conj_u: ``fft_conj`` of the shape being aligned.
    :param fft_flip_v: ``fft_flip`` of the reference shape.
    :returns: ``(d, R, phi, gap)``: the distance (NaN where MATLAB's would be complex), the shift
        ``R`` (0-based index of the maximum), the angle, and the gap between the largest and the
        second-largest ``|Xcorr|``, which says how fragile the choice of ``R`` is.
    """
    xcorr = np.fft.ifft(fft_conj_u * fft_flip_v)
    mag = np.abs(xcorr)
    r = int(np.argmax(mag))
    a = float(mag[r])
    phi = float(np.arctan2(xcorr[r].imag, xcorr[r].real))
    gap = a - float(np.partition(mag, -2)[-2])
    total = sum_u + sum_v - 2 * a
    d = float(np.sqrt(total)) if total >= 0 else float("nan")
    return d, r, phi, gap


def shapemean(
    outlines: np.ndarray,
    fields: list[tuple[float, np.ndarray, np.ndarray]],
    cellset_idx: list[int],
    middle_idx: int,
) -> tuple[np.ndarray, list[int], list[float], list[float]]:
    """MATLAB's ``shapemean`` (``shapemean.m:1-26``), with 0-based indices.

    :param outlines: every shape's outline, N x 512 complex.
    :param fields: every shape's :func:`fft_fields`.
    :param cellset_idx: the selected shapes.
    :param middle_idx: the reference shape.
    :returns: the average (512 complex), and each selected shape's shift, angle and ``|Xcorr|`` gap.
    """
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


def main() -> None:
    """Compare each golden ``index_sets`` average with this reference; optionally write vectors."""
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("mat", type=Path, help="CellShapeData_med.mat of the golden experiment")
    parser.add_argument("golden", type=Path, help="golden_exp1.json (F5)")
    parser.add_argument("--float32", action="store_true", help="also average Float32 outlines")
    parser.add_argument("--vectors", type=Path, help="write the first set's inputs and outputs")
    args = parser.parse_args()

    golden = json.loads(args.golden.read_text())
    if golden["meta"]["index_base"] != 1:
        raise SystemExit("expected 1-based indices in the golden file")
    started = time.perf_counter()
    o64 = read_outlines(args.mat)
    print(f"read {o64.shape[0]} outlines in {time.perf_counter() - started:.1f} s")
    variants = {"Float64": o64}
    if args.float32:
        variants["Float32"] = to_float32(o64)
    fields = {name: [fft_fields(c) for c in o] for name, o in variants.items()}

    for s in golden["index_sets"]["sets"]:
        idx = [i - 1 for i in s["indices"]]
        ref = s["reference_index"] - 1
        expected = np.asarray(s["mean"]["re"]) + 1j * np.asarray(s["mean"]["im"])
        scale = float(np.max(np.abs(expected)))
        base_shifts: list[int] = []
        for name, o in variants.items():
            mean, shifts, _, gaps = shapemean(o, fields[name], idx, ref)
            rel = float(np.max(np.abs(mean - expected))) / scale
            if name == "Float64":
                base_shifts = shifts
            changed = sum(a != b for a, b in zip(base_shifts, shifts, strict=True))
            print(
                f"{s['name']:>20} n={len(idx):5d} {name}: "
                f"max|ref - MATLAB| / max|MATLAB| = {rel:.2e}; "
                f"smallest |Xcorr| gap {min(gaps):.1e}; shifts differing from Float64: {changed}"
            )

    if args.vectors:
        s = golden["index_sets"]["sets"][0]
        idx = [i - 1 for i in s["indices"]]
        ref = s["reference_index"] - 1
        mean, shifts, angles, _ = shapemean(o64, fields["Float64"], idx, ref)
        used = sorted({*idx, ref})

        def cplx(z: np.ndarray) -> dict[str, list[float]]:
            return {"re": np.real(z).tolist(), "im": np.imag(z).tolist()}

        args.vectors.write_text(
            json.dumps(
                {
                    "source": f"{args.mat.name}, golden set {s['name']}; 0-based indices",
                    "reference": ref,
                    "indices": idx,
                    "outline_indices": used,
                    "outlines": [cplx(o64[i]) for i in used],
                    "shifts": shifts,
                    "angles": angles,
                    "mean": cplx(mean),
                }
            )
        )
        print(f"wrote {args.vectors}")


if __name__ == "__main__":
    main()
