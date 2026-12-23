/**
 * The Space Slicer's display normalisation of an average shape (ticket E6; inventory S21-S26).
 *
 * @remarks
 * `SpaceSlicer.m:484-489` (strips) and `:273-279` (squares), applied to the **conjugated** mean
 * (`shapemean(...)'`, S21):
 * 1. `c = pca([real(s) imag(s)])`, `θ = atan2(c(2), c(1))`: the angle of the first principal axis;
 * 2. `s = s · exp(−iθ)`;
 * 3. `s = −s · sign(max(real(s)) + min(real(s)))`; if that sum is exactly 0 the shape becomes all
 *    zeros (S24);
 * 4. `s = s · exp(iπ/4)`;
 * 5. strips only: `s = 0.5 · step · s / (1.1 · max|s|)`.
 *
 * Group averages are neither conjugated nor normalised (S26): don't call these for them.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import { conjugate, multiplyBy, scaleBy, type ComplexArray } from './complex';

/**
 * The first column of MATLAB's `pca(X)` coefficient matrix for two-column data X.
 *
 * @remarks
 * `pca` centres the columns and takes the right singular vectors of the centred data, which are the
 * eigenvectors of its scatter matrix `[sxx sxy; sxy syy]`. For a 2 × 2 symmetric matrix the first
 * (largest-eigenvalue) eigenvector has angle `½·atan2(2·sxy, sxx − syy)`. MATLAB then flips each
 * column's sign so that its largest-magnitude element is positive (S23); on equal magnitudes `max`
 * picks the first element. Agrees with MATLAB's SVD to rounding (about 1e-15 in the angle), not to the
 * bit.
 *
 * Data with no preferred direction (`sxy = 0` and `sxx = syy`, a circle) gives `[1, 0]`; MATLAB's
 * choice there depends on its SVD and is not copied.
 *
 * Near a 45° axis (`|c(1)| ≈ |c(2)|`) the sign rule can go the other way from MATLAB's, because the two
 * magnitudes differ by rounding. θ then differs by π, and so do `afterRotation` and `signTerm`; the sign
 * step cancels it, so `afterSign` and later stages still agree. Compare intermediate stages up to this
 * flip (E7); only the final stages strictly. (A's review of #44.)
 *
 * @param x - First column.
 * @param y - Second column; same length.
 * @returns `[c(1), c(2)]`, a unit vector.
 */
export function pcaFirstAxis(x: Float64Array, y: Float64Array): [number, number] {
  const n = x.length;
  let mx = 0;
  let my = 0;
  for (let k = 0; k < n; k++) {
    mx += x[k];
    my += y[k];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let k = 0; k < n; k++) {
    const dx = x[k] - mx;
    const dy = y[k] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const c1 = Math.cos(phi);
  const c2 = Math.sin(phi);
  const sign = Math.abs(c1) >= Math.abs(c2) ? Math.sign(c1) : Math.sign(c2);
  return [c1 * sign, c2 * sign];
}

/** Every stage of {@link normaliseForDisplay}, named as in the golden file. */
export interface DisplaySteps {
  /** `[c(1), c(2)]`, the first principal axis (`pca_coeff`). */
  pcaCoeff: [number, number];
  /** `atan2(c(2), c(1))` (`pca_theta`). */
  theta: number;
  /** After rotating by −θ (`after_rotation`). */
  afterRotation: ComplexArray;
  /** `sign(max(real) + min(real))` after the rotation: −1, 0 or 1 (`sign_term`). */
  signTerm: number;
  /** After multiplying by `−signTerm` (`after_sign`). */
  afterSign: ComplexArray;
  /** After rotating by +45° (`normalised`); what a grid square shows. */
  normalised: ComplexArray;
  /** Scaled to half a slice width (`display`); only for strips, when a step is given. */
  display?: ComplexArray;
  /** True if `signTerm` was 0, so every point is now 0 (S24); worth a log line. */
  collapsed: boolean;
}

/**
 * Normalises an average shape for display, as MATLAB does after conjugating it. Pass the conjugated
 * mean: see {@link slicerDisplay}.
 *
 * @param shape - The shape to normalise (already conjugated).
 * @param step - Slice width, to scale a strip shape to half of it; omit for grid squares (S25).
 * @returns Every stage, so each can be checked against the golden file.
 */
export function normaliseForDisplay(shape: ComplexArray, step?: number): DisplaySteps {
  const pcaCoeff = pcaFirstAxis(shape.re, shape.im);
  const theta = Math.atan2(pcaCoeff[1], pcaCoeff[0]);
  // exp(1i*(-theta)) = cos(-theta) + i sin(-theta)
  const afterRotation = multiplyBy(shape, Math.cos(-theta), Math.sin(-theta));

  let lo = Infinity;
  let hi = -Infinity;
  for (const v of afterRotation.re) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const total = hi + lo;
  // A shape whose real parts are all NaN gives lo = Infinity, hi = −Infinity, a NaN total and signTerm
  // 0 (collapsed), where MATLAB's max/min would give NaN and a NaN shape. Either way nothing is drawn.
  const signTerm = total > 0 ? 1 : total < 0 ? -1 : 0;
  // -avshape*sign(...): negate, then multiply.
  const afterSign = scaleBy(scaleBy(afterRotation, -1), signTerm);

  const normalised = multiplyBy(afterSign, Math.cos(Math.PI / 4), Math.sin(Math.PI / 4));
  const steps: DisplaySteps = { pcaCoeff, theta, afterRotation, signTerm, afterSign, normalised, collapsed: signTerm === 0 };
  if (step !== undefined) {
    let maxAbs = 0;
    for (let k = 0; k < normalised.re.length; k++) maxAbs = Math.max(maxAbs, Math.hypot(normalised.re[k], normalised.im[k]));
    // 0.5*step*avshape/(1.1*max(abs(avshape))), left to right.
    const half = 0.5 * step;
    const denominator = 1.1 * maxAbs;
    steps.display = {
      re: normalised.re.map((v) => (half * v) / denominator),
      im: normalised.im.map((v) => (half * v) / denominator),
    };
  }
  return steps;
}

/**
 * A slice or square average as the Space Slicer shows it: conjugated (S21), then normalised.
 *
 * @param mean - The average shape (`shapemean`'s output, not conjugated).
 * @param step - Slice width for a strip shape; omit for a grid square.
 * @returns Every stage; draw `display` for strips and `normalised` for squares.
 */
export function slicerDisplay(mean: ComplexArray, step?: number): DisplaySteps {
  return normaliseForDisplay(conjugate(mean), step);
}
