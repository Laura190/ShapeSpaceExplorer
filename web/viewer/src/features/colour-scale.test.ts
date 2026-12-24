/**
 * Tests for the feature colouring (ticket U5): percentiles as numpy computes them, the clamp, missing
 * values (synthetic: Experiment 3 has none), and the cyclic map for Orientation.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
 */
import { describe, expect, it } from 'vitest';
import {
  colourOf,
  cyclic,
  featureColouring,
  featureScale,
  LUT_SIZE,
  MISSING_COLOUR,
  palette,
  percentile,
  position,
  sortedFinite,
  step,
  viridis,
} from './colour-scale';

const hexToRgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const distance = (a: string, b: string) => Math.max(...hexToRgb(a).map((v, k) => Math.abs(v - hexToRgb(b)[k])));

describe('percentile', () => {
  it("matches numpy's linear interpolation", () => {
    // numpy.percentile([1, 2, 3, 4, 10], [0, 1, 25, 50, 99, 100]) = [1, 1.04, 2, 3, 9.76, 10]
    const sorted = [1, 2, 3, 4, 10];
    expect(percentile(sorted, 0)).toBe(1);
    expect(percentile(sorted, 1)).toBeCloseTo(1.04, 12);
    expect(percentile(sorted, 25)).toBe(2);
    expect(percentile(sorted, 50)).toBe(3);
    expect(percentile(sorted, 99)).toBeCloseTo(9.76, 12);
    expect(percentile(sorted, 100)).toBe(10);
  });

  it('is NaN with no values, and the value itself with one', () => {
    expect(percentile([], 50)).toBeNaN();
    expect(percentile([7], 1)).toBe(7);
  });
});

describe('missing values (synthetic data)', () => {
  const values = Float32Array.from([NaN, 0, 1, 2, NaN, 3, 4, 5, 6, 7, 8, 9, 1000, NaN]);

  it('are left out of the percentiles', () => {
    expect(Array.from(sortedFinite(values))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1000]);
    const scale = featureScale(values, null, [0, 100]);
    expect(scale).toMatchObject({ kind: 'linear', lo: 0, hi: 1000 });
    // With NaN counted as a value, or as 0, the 50th percentile would not be 5.
    expect(featureScale(values, null, [50, 60])).toMatchObject({ lo: 5, hi: 6 });
  });

  it('get the missing colour, and are counted', () => {
    const scale = featureScale(values, null);
    const colouring = featureColouring(values, scale);
    expect(colouring.missing).toBe(3);
    expect(colouring.colours).toHaveLength(LUT_SIZE + 1);
    expect(colouring.colours[LUT_SIZE]).toBe(MISSING_COLOUR);
    for (const i of [0, 4, 13]) expect(colouring.category[i]).toBe(LUT_SIZE);
    for (const i of [1, 2, 3, 5, 12]) expect(colouring.category[i]).toBeLessThan(LUT_SIZE);
    expect(colourOf(scale, NaN)).toBe(MISSING_COLOUR);
  });

  it('a column with every value missing colours every point missing', () => {
    const all = Float32Array.from([NaN, NaN]);
    const colouring = featureColouring(all, featureScale(all, null));
    expect(colouring.missing).toBe(2);
    expect(Array.from(colouring.category)).toEqual([LUT_SIZE, LUT_SIZE]);
  });

  it('the missing colour is not a colour of either map', () => {
    for (const kind of ['linear', 'cyclic'] as const) {
      const colours = palette(kind).slice(0, LUT_SIZE);
      expect(Math.min(...colours.map((c) => distance(c, MISSING_COLOUR)))).toBeGreaterThan(20);
    }
  });
});

describe('the clamp', () => {
  const values = Float32Array.from({ length: 101 }, (_, k) => k); // 0..100: percentile p is p
  const scale = featureScale(values, null, [10, 90]);

  it('gives the end colours outside it, and spreads the colours inside it', () => {
    expect(scale).toMatchObject({ lo: 10, hi: 90 });
    expect(colourOf(scale, 0)).toBe(colourOf(scale, 10));
    expect(colourOf(scale, 100)).toBe(colourOf(scale, 90));
    expect(step(scale, position(scale, 10))).toBe(0);
    expect(step(scale, position(scale, 90))).toBe(LUT_SIZE - 1);
    expect(step(scale, position(scale, 50))).toBe(Math.round(0.5 * (LUT_SIZE - 1)));
  });

  it('defaults to the 1st and 99th percentiles', () => {
    expect(featureScale(values, null)).toMatchObject({ lo: 1, hi: 99, percentiles: [1, 99] });
  });

  it('a constant column gets the middle colour', () => {
    const flat = Float32Array.from([3, 3, 3]);
    const s = featureScale(flat, null);
    expect(position(s, 3)).toBe(0.5);
  });

  it("viridis is within 4/255 of matplotlib's first, middle and last colours", () => {
    expect(distance(colourOf(scale, 0), '#440154')).toBeLessThanOrEqual(4);
    expect(distance(colourOf(scale, 100), '#fde725')).toBeLessThanOrEqual(4);
    const mid = viridis(0.5).map((c) => Math.round(c * 255));
    expect(Math.max(...mid.map((v, k) => Math.abs(v - [33, 145, 140][k])))).toBeLessThanOrEqual(4);
  });
});

describe('the cyclic map (Orientation, period 180°)', () => {
  // Experiment 3's Orientation runs from −89.998° to +89.992° (web/fixtures/u5-features/README.md).
  const values = Float32Array.from([-89.998, -45, 0, 45, 89.992]);
  const scale = featureScale(values, 180);

  it('covers −90° to +90°, with no clamp', () => {
    expect(scale).toEqual({ kind: 'cyclic', start: -90, period: 180 });
  });

  it('gives both ends the same colour', () => {
    expect(colourOf(scale, -90)).toBe(colourOf(scale, 90));
    expect(position(scale, -90)).toBe(0);
    expect(position(scale, 90)).toBe(0);
    // Experiment 3's extremes are 0.01° apart as axes: the same or neighbouring steps, nearly the same colour.
    expect(distance(colourOf(scale, -89.998), colourOf(scale, 89.992))).toBeLessThanOrEqual(3);
    expect(cyclic(0)).toEqual(cyclic(1));
  });

  it('gives perpendicular axes clearly different colours', () => {
    expect(distance(colourOf(scale, 0), colourOf(scale, 90))).toBeGreaterThan(60);
    expect(distance(colourOf(scale, -45), colourOf(scale, 45))).toBeGreaterThan(40);
  });

  it('wraps values outside one period', () => {
    expect(colourOf(scale, 100)).toBe(colourOf(scale, -80));
  });

  it('starts at the smallest value when the values do not fit within ±period/2', () => {
    expect(featureScale(Float32Array.from([10, 200, 350]), 360)).toEqual({ kind: 'cyclic', start: 10, period: 360 });
  });

  it('stays inside the sRGB gamut (no channel clipped) all round', () => {
    // A clipped channel would show as a flat band; every step differs from its neighbour.
    const colours = palette('cyclic').slice(0, LUT_SIZE);
    for (let k = 0; k < LUT_SIZE; k++) expect(distance(colours[k], colours[(k + 1) % LUT_SIZE])).toBeLessThanOrEqual(6);
    expect(new Set(colours).size).toBeGreaterThan(LUT_SIZE * 0.9);
  });
});
