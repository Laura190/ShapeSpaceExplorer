/**
 * BAM alignment and `shapemean` (ticket E4): MATLAB's `4-Shape_Averaging/shapemean.m`, with its local
 * `BAM` (lines 36-49), in Float64.
 *
 * @remarks
 * MATLAB semantics kept (plan E4 checklist; the numpy reference `web/converter/scripts/bam_reference.py`
 * lists the same):
 * - The FFT fields are recomputed from the outline, as `BAM_DM_frame.m:11-15` computes them:
 *   `sum_curve = sum(re² + im²)`, `fft_conj = fft(conj(c))`, `fft_flip = fft(flipud(c))`. The bundle
 *   does not store them (BUNDLE_FORMAT §6).
 * - `Xcorr = ifft(fft_conj_u .* fft_flip_v)`, with `ifft` dividing by N.
 * - `[A, I] = max(abs(Xcorr))` takes the **first** index on ties; `R = I − 1` is the 0-based index.
 *   The maximum is found on `re² + im²`, which orders as `abs` does; `A` itself is `hypot`.
 * - `phi = atan2(imag(Xcorr(I)), real(Xcorr(I)))`.
 * - The aligned shape is `exp(1i·phi)·A`, then cycled: `A([(1+R):end 1:R])`, so element k is
 *   element `(k + R) mod N` of the rotated shape.
 * - The average sums the aligned shapes in order and divides by their number; an empty selection gives
 *   an empty average (`shapemean.m:4-7`).
 * - `d = sqrt(sum_u + sum_v − 2A)` is NaN where it would be complex in MATLAB (a shape against itself
 *   can give a tiny negative number); `shapemean` does not use it.
 *
 * {@link ShapeMeanAccumulator} keeps a running sum, so the streaming reducer (E5) can add shapes chunk by
 * chunk, in workers, and merge the sums.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).
 */
import type { ComplexArray } from './complex';
import { fftInPlace, ifftInPlace } from './fft';

/** Points per outline (BUNDLE_FORMAT §6). */
export const OUTLINE_POINTS = 512;

/** The BAM fields of one outline (`BAM_DM_frame.m:11-15`). */
export interface BamFields {
  /** `sum(real(c).^2 + imag(c).^2)`. */
  sum: number;
  /** `fft(conj(c))`. */
  fftConj: ComplexArray;
  /** `fft(flipud(c))`. */
  fftFlip: ComplexArray;
}

/** How BAM aligns one shape to the reference. */
export interface Alignment {
  /** `R`: the 0-based index of the largest `|Xcorr|`, the cyclic shift. */
  shift: number;
  /** `phi`: the rotation, radians. */
  phi: number;
  /** `A`: the largest `|Xcorr|`. */
  peak: number;
  /** `d = sqrt(sum_u + sum_v − 2A)`; NaN where MATLAB's would be complex. */
  distance: number;
}

/**
 * Computes an outline's BAM fields.
 *
 * @param outline - The outline; its length must be a power of two (512).
 * @returns The fields.
 */
export function bamFields(outline: ComplexArray): BamFields {
  const n = outline.re.length;
  let sum = 0;
  for (let k = 0; k < n; k++) sum += outline.re[k] * outline.re[k] + outline.im[k] * outline.im[k];
  const conjRe = outline.re.slice();
  const conjIm = outline.im.map((v) => -v);
  fftInPlace(conjRe, conjIm);
  const flipRe = outline.re.slice().reverse();
  const flipIm = outline.im.slice().reverse();
  fftInPlace(flipRe, flipIm);
  return { sum, fftConj: { re: conjRe, im: conjIm }, fftFlip: { re: flipRe, im: flipIm } };
}

/**
 * MATLAB's `BAM` (`shapemean.m:36-49`).
 *
 * @param sumU - `sum_curve` of the shape being aligned.
 * @param sumV - `sum_curve` of the reference.
 * @param fftConjU - `fft_conj` of the shape being aligned.
 * @param fftFlipV - `fft_flip` of the reference.
 * @param scratch - Optional buffers of the same length, reused for `Xcorr`.
 * @returns The alignment.
 */
export function bam(
  sumU: number,
  sumV: number,
  fftConjU: ComplexArray,
  fftFlipV: ComplexArray,
  scratch?: { re: Float64Array; im: Float64Array },
): Alignment {
  const n = fftConjU.re.length;
  const re = scratch?.re ?? new Float64Array(n);
  const im = scratch?.im ?? new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const a = fftConjU.re[k];
    const b = fftConjU.im[k];
    const c = fftFlipV.re[k];
    const d = fftFlipV.im[k];
    re[k] = a * c - b * d;
    im[k] = a * d + b * c;
  }
  ifftInPlace(re, im);
  // max takes the first index on ties: only a strictly larger value moves it.
  let shift = 0;
  let best = re[0] * re[0] + im[0] * im[0];
  for (let k = 1; k < n; k++) {
    const m = re[k] * re[k] + im[k] * im[k];
    if (m > best) {
      best = m;
      shift = k;
    }
  }
  const peak = Math.hypot(re[shift], im[shift]);
  const total = sumU + sumV - 2 * peak;
  return { shift, phi: Math.atan2(im[shift], re[shift]), peak, distance: total >= 0 ? Math.sqrt(total) : NaN };
}

/**
 * Rotates an outline by `phi` and cycles it by `shift`: `rotated([(1+R):end 1:R])` with
 * `rotated = exp(1i·phi)·outline`.
 *
 * @param outline - The outline.
 * @param alignment - From {@link bam}.
 * @returns The aligned outline.
 */
export function applyAlignment(outline: ComplexArray, alignment: Pick<Alignment, 'shift' | 'phi'>): ComplexArray {
  const n = outline.re.length;
  const c = Math.cos(alignment.phi);
  const s = Math.sin(alignment.phi);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const j = (k + alignment.shift) % n;
    const a = outline.re[j];
    const b = outline.im[j];
    re[k] = c * a - s * b;
    im[k] = c * b + s * a;
  }
  return { re, im };
}

/** A {@link ShapeMeanAccumulator}'s sums, for sending between workers. */
export interface ShapeMeanState {
  sumRe: Float64Array;
  sumIm: Float64Array;
  count: number;
}

/**
 * A running `shapemean`: aligns each shape added to the reference and adds it to a sum.
 *
 * @remarks
 * Adding the shapes of a selection in order and then calling {@link mean} is MATLAB's `shapemean`.
 * Sums from several accumulators with the same reference can be {@link merge}d (E5's workers); the
 * order of the additions then changes, which moves the result by about 1e-16 relative per shape.
 */
export class ShapeMeanAccumulator {
  /** The reference's BAM fields. */
  readonly reference: BamFields;
  private readonly n: number;
  private readonly sumRe: Float64Array;
  private readonly sumIm: Float64Array;
  private added = 0;
  // Scratch buffers, reused for every shape.
  private readonly uRe: Float64Array;
  private readonly uIm: Float64Array;
  private readonly fRe: Float64Array;
  private readonly fIm: Float64Array;
  private readonly xRe: Float64Array;
  private readonly xIm: Float64Array;

  /**
   * @param reference - The reference outline (`CSD.point(middle_idx).coords_comp`), or its fields.
   */
  constructor(reference: ComplexArray | BamFields) {
    this.reference = 'fftFlip' in reference ? reference : bamFields(reference);
    this.n = this.reference.fftFlip.re.length;
    const buffer = () => new Float64Array(this.n);
    this.sumRe = buffer();
    this.sumIm = buffer();
    this.uRe = buffer();
    this.uIm = buffer();
    this.fRe = buffer();
    this.fIm = buffer();
    this.xRe = buffer();
    this.xIm = buffer();
  }

  /** Number of shapes added. */
  get count(): number {
    return this.added;
  }

  /**
   * Aligns an outline to the reference and adds it.
   *
   * @param outline - The outline, as long as the reference's.
   * @returns Its alignment.
   * @throws `RangeError` if the length differs from the reference's.
   */
  add(outline: ComplexArray): Alignment {
    if (outline.re.length !== this.n || outline.im.length !== this.n) {
      throw new RangeError(`An outline of ${outline.re.length} points, but the reference has ${this.n}`);
    }
    this.uRe.set(outline.re);
    this.uIm.set(outline.im);
    return this.addLoaded();
  }

  /**
   * Aligns an outline stored as interleaved (re, im) pairs, as in a bundle's chunk, and adds it.
   *
   * @param pairs - The values, for example a chunk's `Float32Array`.
   * @param offset - Index in `pairs` of the outline's first real part.
   * @returns Its alignment.
   * @throws `RangeError` if the outline runs past the end of `pairs`.
   */
  addInterleaved(pairs: ArrayLike<number>, offset = 0): Alignment {
    if (!Number.isInteger(offset) || offset < 0 || offset + 2 * this.n > pairs.length) {
      throw new RangeError(`An outline at ${offset} runs past the ${pairs.length} values given`);
    }
    for (let k = 0; k < this.n; k++) {
      this.uRe[k] = pairs[offset + 2 * k];
      this.uIm[k] = pairs[offset + 2 * k + 1];
    }
    return this.addLoaded();
  }

  /** Aligns the outline in `uRe`/`uIm` and adds it to the sums. */
  private addLoaded(): Alignment {
    const { n, uRe, uIm, fRe, fIm } = this;
    let sumU = 0;
    for (let k = 0; k < n; k++) {
      sumU += uRe[k] * uRe[k] + uIm[k] * uIm[k];
      fRe[k] = uRe[k];
      fIm[k] = -uIm[k];
    }
    fftInPlace(fRe, fIm);
    const alignment = bam(sumU, this.reference.sum, { re: fRe, im: fIm }, this.reference.fftFlip, { re: this.xRe, im: this.xIm });
    const c = Math.cos(alignment.phi);
    const s = Math.sin(alignment.phi);
    for (let k = 0; k < n; k++) {
      const j = (k + alignment.shift) % n;
      const a = uRe[j];
      const b = uIm[j];
      this.sumRe[k] += c * a - s * b;
      this.sumIm[k] += c * b + s * a;
    }
    this.added++;
    return alignment;
  }

  /**
   * Adds another accumulator's sums (same reference).
   *
   * @param other - Its state, from {@link state}.
   * @throws `RangeError` if the lengths differ.
   */
  merge(other: ShapeMeanState): void {
    if (other.sumRe.length !== this.n || other.sumIm.length !== this.n) {
      throw new RangeError(`Sums of ${other.sumRe.length} points, but the reference has ${this.n}`);
    }
    for (let k = 0; k < this.n; k++) {
      this.sumRe[k] += other.sumRe[k];
      this.sumIm[k] += other.sumIm[k];
    }
    this.added += other.count;
  }

  /** A copy of the sums and the count. */
  state(): ShapeMeanState {
    return { sumRe: this.sumRe.slice(), sumIm: this.sumIm.slice(), count: this.added };
  }

  /**
   * The average so far: MATLAB's `mean(newcellarray, 1)`.
   *
   * @returns The average; empty (length 0) when no shape was added, as `shapemean` returns `[]`.
   */
  mean(): ComplexArray {
    if (this.added === 0) return { re: new Float64Array(0), im: new Float64Array(0) };
    return { re: this.sumRe.map((v) => v / this.added), im: this.sumIm.map((v) => v / this.added) };
  }
}

/**
 * MATLAB's `shapemean(CSD, cellset_idx, middle_idx, false)`, with 0-based indices.
 *
 * @param outline - Gives shape i's outline (`CSD.point(i).coords_comp`).
 * @param indices - The selected shapes, in order.
 * @param reference - The reference shape.
 * @returns The average; empty for an empty selection.
 */
export function shapemean(outline: (shape: number) => ComplexArray, indices: ArrayLike<number>, reference: number): ComplexArray {
  if (indices.length === 0) return { re: new Float64Array(0), im: new Float64Array(0) };
  const acc = new ShapeMeanAccumulator(outline(reference));
  for (let k = 0; k < indices.length; k++) acc.add(outline(indices[k]));
  return acc.mean();
}
