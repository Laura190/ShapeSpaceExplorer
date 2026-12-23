/**
 * A radix-2 complex FFT in Float64 (ticket E4; plan §3, "FFT (in the browser)").
 *
 * @remarks
 * Iterative Cooley-Tukey, decimation in time, for sizes that are a power of two (BAM uses 512).
 * Conventions are MATLAB's and numpy's: the forward transform is `X[k] = Σ x[n]·e^(−2πikn/N)`, and the
 * inverse divides by N. Twiddle factors are computed directly with `cos` and `sin` for each k (not by a
 * recurrence) and cached per size, so the transforms agree with numpy's pocketfft to about 1e-15
 * relative (`fft.test.ts`).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E4).
 */
import type { ComplexArray } from './complex';

interface Plan {
  /** `cos(2πk/N)` and `sin(2πk/N)` for k < N/2. */
  cos: Float64Array;
  sin: Float64Array;
  /** The bit-reversal permutation. */
  reversed: Uint32Array;
}

const plans = new Map<number, Plan>();

/** The cached twiddles and bit reversal for size `n`. */
function plan(n: number): Plan {
  let p = plans.get(n);
  if (p !== undefined) return p;
  if (!Number.isInteger(n) || n < 1 || (n & (n - 1)) !== 0) throw new RangeError(`FFT size must be a power of two, not ${n}`);
  const half = n >> 1;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    cos[k] = Math.cos((2 * Math.PI * k) / n);
    sin[k] = Math.sin((2 * Math.PI * k) / n);
  }
  const bits = Math.log2(n);
  const reversed = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    reversed[i] = r;
  }
  p = { cos, sin, reversed };
  plans.set(n, p);
  return p;
}

/**
 * Transforms in place.
 *
 * @param re - Real parts; changed.
 * @param im - Imaginary parts; changed.
 * @param inverse - The inverse transform (with the 1/N scaling).
 */
function transform(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  if (im.length !== n) throw new RangeError(`re has ${n} values but im has ${im.length}`);
  const { cos, sin, reversed } = plan(n);
  for (let i = 0; i < n; i++) {
    const j = reversed[i];
    if (j > i) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  // e^(∓2πik/N): the forward transform uses −sin, the inverse +sin.
  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const halfSize = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < halfSize; k++) {
        const wr = cos[k * step];
        const wi = sign * sin[k * step];
        const a = start + k;
        const b = a + halfSize;
        const tr = wr * re[b] - wi * im[b];
        const ti = wr * im[b] + wi * re[b];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

/**
 * The forward FFT, as MATLAB's `fft`.
 *
 * @param z - The input; not changed. Its length must be a power of two.
 * @returns A new vector.
 * @throws `RangeError` if the length is not a power of two.
 */
export function fft(z: ComplexArray): ComplexArray {
  const re = z.re.slice();
  const im = z.im.slice();
  transform(re, im, false);
  return { re, im };
}

/**
 * The inverse FFT, as MATLAB's `ifft` (divides by N).
 *
 * @param z - The input; not changed. Its length must be a power of two.
 * @returns A new vector.
 * @throws `RangeError` if the length is not a power of two.
 */
export function ifft(z: ComplexArray): ComplexArray {
  const re = z.re.slice();
  const im = z.im.slice();
  transform(re, im, true);
  return { re, im };
}

/**
 * The forward FFT in place, for callers that reuse buffers.
 *
 * @param re - Real parts; replaced by the transform's.
 * @param im - Imaginary parts; replaced by the transform's.
 */
export function fftInPlace(re: Float64Array, im: Float64Array): void {
  transform(re, im, false);
}

/**
 * The inverse FFT in place (divides by N), for callers that reuse buffers.
 *
 * @param re - Real parts; replaced by the transform's.
 * @param im - Imaginary parts; replaced by the transform's.
 */
export function ifftInPlace(re: Float64Array, im: Float64Array): void {
  transform(re, im, true);
}
