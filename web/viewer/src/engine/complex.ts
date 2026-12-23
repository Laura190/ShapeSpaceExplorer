/**
 * Complex outlines as two Float64 arrays, and the few operations the reference and display rules need
 * (ticket E6).
 *
 * @remarks
 * Each operation is written as MATLAB evaluates it, operand for operand, in IEEE double. Results agree
 * with MATLAB's to rounding: on the golden file the display stages are within about 2e-15, and 4 of 10
 * strip `display` arrays are bit-identical. MATLAB's complex multiply and `exp` need not round the same
 * way, so bit-for-bit agreement is not promised.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23, after A's review of #44: wording.
 */

/** A complex vector: `re[k] + i·im[k]`. Both arrays have the same length. */
export interface ComplexArray {
  readonly re: Float64Array;
  readonly im: Float64Array;
}

/**
 * Makes a complex vector from plain arrays (for example a golden file's `{re, im}`).
 *
 * @param re - Real parts.
 * @param im - Imaginary parts; same length as `re`.
 * @returns The vector, copied into Float64 arrays.
 * @throws `RangeError` if the lengths differ.
 */
export function complexArray(re: ArrayLike<number>, im: ArrayLike<number>): ComplexArray {
  if (re.length !== im.length) throw new RangeError(`re has ${re.length} values but im has ${im.length}`);
  return { re: Float64Array.from(re), im: Float64Array.from(im) };
}

/**
 * The complex conjugate: MATLAB's `'` on a complex vector (S21: the Space Slicer conjugates slice and
 * square averages, not group averages).
 *
 * @param z - The vector.
 * @returns A new vector with the imaginary parts negated.
 */
export function conjugate(z: ComplexArray): ComplexArray {
  return { re: z.re.slice(), im: z.im.map((v) => -v) };
}

/**
 * Multiplies every element by the complex number `wr + i·wi`, as MATLAB does:
 * `(a + ib)(c + id) = (ac − bd) + i(ad + bc)`.
 *
 * @param z - The vector.
 * @param wr - Real part of the factor.
 * @param wi - Imaginary part of the factor.
 * @returns A new vector.
 */
export function multiplyBy(z: ComplexArray, wr: number, wi: number): ComplexArray {
  const re = new Float64Array(z.re.length);
  const im = new Float64Array(z.re.length);
  for (let k = 0; k < re.length; k++) {
    const a = z.re[k];
    const b = z.im[k];
    re[k] = a * wr - b * wi;
    im[k] = a * wi + b * wr;
  }
  return { re, im };
}

/**
 * Multiplies every element by a real number.
 *
 * @param z - The vector.
 * @param s - The factor.
 * @returns A new vector.
 */
export function scaleBy(z: ComplexArray, s: number): ComplexArray {
  return { re: z.re.map((v) => v * s), im: z.im.map((v) => v * s) };
}
