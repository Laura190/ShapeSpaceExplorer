/**
 * Unit tests for the Space Slicer's slices, squares and references (ticket E6): synthetic data and
 * edge cases. The golden comparison with MATLAB is in `golden.test.ts`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import { describe, expect, it } from 'vitest';
import { axisDistance, gridSquares, linspace, referenceByAxisDistance, sliceAxis } from './slicer';

/** A score table with 2 dims from (x, y) pairs. */
const scoreOf = (points: [number, number][]): Float64Array => Float64Array.from(points.flat());

describe('linspace', () => {
  it('starts and ends exactly at the limits, and uses d1 + (k·(d2 − d1))/(n − 1) inside', () => {
    const v = linspace(0.1, 0.7, 4);
    expect(v[0]).toBe(0.1);
    expect(v[3]).toBe(0.7);
    expect(v[1]).toBe(0.1 + (1 * (0.7 - 0.1)) / 3);
    expect(v[2]).toBe(0.1 + (2 * (0.7 - 0.1)) / 3);
    expect([...linspace(2, 2, 3)]).toEqual([2, 2, 2]);
    expect(() => linspace(0, 1, 1)).toThrow(RangeError);
  });
});

describe('sliceAxis', () => {
  it('puts the minimum in the first slice, the maximum in the last, and a shape on an inner bound in the lower slice', () => {
    // x = 0, 1, 2, 3, 4 with 4 slices: bounds 0, 1, 2, 3, 4. x = 1, 2 and 3 are exactly on inner bounds.
    const score = scoreOf([[2, 9], [0, 9], [4, 9], [1, 9], [3, 9]]);
    const s = sliceAxis(score, 2, 'x', 4);
    expect([...s.bounds]).toEqual([0, 1, 2, 3, 4]);
    expect([...s.bin]).toEqual([1, 0, 3, 0, 2]);
    expect(s.members.map((m) => [...m])).toEqual([[1, 3], [0], [4], [2]]);
    expect(s.step).toBe(1);
    expect([...s.centres]).toEqual([0.5, 1.5, 2.5, 3.5]);
  });

  it('slices along y for the y axis, with ascending members and empty slices kept', () => {
    const score = scoreOf([[0, 10], [0, 0], [0, 1], [0, 0.5]]);
    const s = sliceAxis(score, 2, 'y', 3);
    expect(s.members.map((m) => [...m])).toEqual([[1, 2, 3], [], [0]]);
  });

  it('uses only the first two of more score dimensions', () => {
    const score = Float64Array.of(0, 5, 99, 1, 6, -99); // 2 shapes, 3 dims
    expect([...sliceAxis(score, 3, 'y', 2).bin]).toEqual([0, 1]);
  });

  it('refuses a slice count outside 1 to 65535', () => {
    expect(() => sliceAxis(new Float64Array(4), 2, 'x', 0)).toThrow(RangeError);
    expect(() => sliceAxis(new Float64Array(4), 2, 'x', 2.5)).toThrow(RangeError);
  });
});

describe('gridSquares', () => {
  it('gives square (k, j) the shapes in y slice k and x slice j, ascending', () => {
    const xBin = Uint16Array.of(0, 1, 0, 1, 0);
    const yBin = Uint16Array.of(1, 1, 0, 1, 1);
    const squares = gridSquares(xBin, yBin, 2, 2);
    expect(squares.map((row) => row.map((m) => [...m]))).toEqual([
      [[2], []],
      [[0, 4], [1, 3]],
    ]);
  });
});

describe('axisDistance and referenceByAxisDistance', () => {
  const score = scoreOf([[3, -0.5], [-0.25, 2], [1, 0.5], [-1, -0.25]]);

  it('measures |y| for the x axis and |x| for the y axis', () => {
    expect([...axisDistance(score, 2, 'x')]).toEqual([0.5, 2, 0.5, 0.25]);
    expect([...axisDistance(score, 2, 'y')]).toEqual([3, 0.25, 1, 1]);
  });

  it('picks the closest member, the first one on ties, and −1 for none', () => {
    const dx = axisDistance(score, 2, 'x');
    expect(referenceByAxisDistance([0, 1, 2, 3], dx)).toBe(3);
    expect(referenceByAxisDistance([0, 1, 2], dx)).toBe(0); // 0 and 2 tie at 0.5
    expect(referenceByAxisDistance([2, 0], dx)).toBe(2); // the order given decides
    expect(referenceByAxisDistance([], dx)).toBe(-1);
  });

  it('skips NaN distances, accepts a lone Infinity, and takes the first member when all are NaN, as MATLAB min does', () => {
    const d = Float64Array.of(Number.NaN, 2, Infinity, Number.NaN);
    expect(referenceByAxisDistance([0, 1], d)).toBe(1);
    expect(referenceByAxisDistance([0], d)).toBe(0);
    expect(referenceByAxisDistance([3, 0], d)).toBe(3); // [~, i] = min([NaN NaN]) gives i = 1
    expect(referenceByAxisDistance([2], d)).toBe(2);
  });
});
