/**
 * Unit tests for the display normalisation (ticket E6): synthetic shapes and edge cases. The golden
 * comparison with MATLAB is in `golden.test.ts`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import { describe, expect, it } from 'vitest';
import { complexArray, conjugate, type ComplexArray } from './complex';
import { normaliseForDisplay, pcaFirstAxis, slicerDisplay } from './display';

/** An ellipse of 64 points, semi-axes a and b, its long axis at angle `tilt`, centred at (cx, cy). */
function ellipse(a: number, b: number, tilt: number, cx = 0, cy = 0) {
  const re: number[] = [];
  const im: number[] = [];
  for (let k = 0; k < 64; k++) {
    const t = (2 * Math.PI * k) / 64;
    const u = a * Math.cos(t);
    const v = b * Math.sin(t);
    re.push(cx + u * Math.cos(tilt) - v * Math.sin(tilt));
    im.push(cy + u * Math.sin(tilt) + v * Math.cos(tilt));
  }
  return complexArray(re, im);
}

/** The angle of a shape's first principal axis. */
function axisAngle(z: ComplexArray): number {
  const [c1, c2] = pcaFirstAxis(z.re, z.im);
  return Math.atan2(c2, c1);
}

describe('pcaFirstAxis', () => {
  it('finds the long axis of an off-centre ellipse', () => {
    const e = ellipse(3, 1, 0.4, 5, -2);
    const [c1, c2] = pcaFirstAxis(e.re, e.im);
    expect(Math.atan2(c2, c1)).toBeCloseTo(0.4, 12);
    expect(Math.hypot(c1, c2)).toBeCloseTo(1, 15);
  });

  it('makes the largest-magnitude element positive (MATLAB pca sign convention)', () => {
    // Long axis at 100°: (cos, sin) = (−0.17, 0.98). sin is larger, so it must be positive.
    const e100 = ellipse(3, 1, (100 * Math.PI) / 180);
    let [c1, c2] = pcaFirstAxis(e100.re, e100.im);
    expect(c2).toBeGreaterThan(0);
    expect(c1).toBeLessThan(0);
    // Long axis at 170°: cos is larger in magnitude and negative, so the vector is flipped to −10°.
    const e170 = ellipse(3, 1, (170 * Math.PI) / 180);
    [c1, c2] = pcaFirstAxis(e170.re, e170.im);
    expect(c1).toBeGreaterThan(0);
    expect(Math.atan2(c2, c1)).toBeCloseTo((-10 * Math.PI) / 180, 12);
  });
});

describe('normaliseForDisplay', () => {
  it('lays the long axis along 45°, and scales strips to half a step', () => {
    const steps = normaliseForDisplay(ellipse(3, 1, 0.4, 0.2, 0), 2);
    expect(steps.theta).toBeCloseTo(0.4, 12);
    expect(axisAngle(steps.afterRotation)).toBeCloseTo(0, 12); // the long axis is along x
    expect(axisAngle(steps.normalised)).toBeCloseTo(Math.PI / 4, 12);
    const maxAbs = Math.max(...steps.display!.re.map((v, k) => Math.hypot(v, steps.display!.im[k])));
    expect(maxAbs).toBeCloseTo((0.5 * 2) / 1.1, 14);
    expect(steps.collapsed).toBe(false);
  });

  it('flips the shape so that max(real) + min(real) is negative before the 45° turn', () => {
    // An ellipse shifted right: max + min > 0, sign 1, so the shape is negated.
    const right = normaliseForDisplay(ellipse(3, 1, 0, 1, 0));
    expect(right.signTerm).toBe(1);
    expect(Math.max(...right.afterSign.re) + Math.min(...right.afterSign.re)).toBeLessThan(0);
    const left = normaliseForDisplay(ellipse(3, 1, 0, -1, 0));
    expect(left.signTerm).toBe(-1);
    expect([...left.afterSign.re]).toEqual([...left.afterRotation.re]);
  });

  it('collapses a shape to zeros when max(real) + min(real) is exactly 0 (S24)', () => {
    const steps = normaliseForDisplay(complexArray([-1, 1, 0, 0], [0, 0, 0.5, -0.5]));
    expect(steps.signTerm).toBe(0);
    expect(steps.collapsed).toBe(true);
    expect(steps.normalised.re.every((v) => v === 0)).toBe(true);
    expect(steps.normalised.im.every((v) => v === 0)).toBe(true);
    expect(normaliseForDisplay(complexArray([-1, 1, 0, 0], [0, 0, 0.5, -0.5])).display).toBeUndefined();
  });

  it('slicerDisplay conjugates first (S21)', () => {
    const mean = ellipse(3, 1, 0.3, 0.5, 0.2);
    expect(slicerDisplay(mean, 1)).toEqual(normaliseForDisplay(conjugate(mean), 1));
    expect(slicerDisplay(mean).theta).toBeCloseTo(-0.3, 12);
  });
});
