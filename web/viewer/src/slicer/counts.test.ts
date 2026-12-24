/**
 * The Space Slicer at slice counts other than golden's 5 × 5 (ticket U3, week 7), on Experiment 1's
 * 7,845 points (the committed fixture, so this runs in CI).
 *
 * Golden only has 5 × 5, so each count is checked against a **direct count from SCORE**, written here
 * from `SpaceSlicer.m`'s rule and not from the engine: `bounds = linspace(min, max, n + 1)`; a shape
 * is in slice `i` when its projection is above bound `i` and at most bound `i + 1` (slice 1 takes
 * everything up to bound 2). For each count:
 * - every bin matches the direct count, and the squares add up to N, row by row and column by column;
 * - each strip reference is the member nearest the slicing axis (the smallest |y| for x slices, the
 *   smallest |x| for y slices; ties to the lowest index, MATLAB's `min`), found by brute force;
 * - an empty slice is empty in the layout and has reference −1.
 *
 * If the client sends the MATLAB export at 3 × 7 (client brief, week 7, task 2), add its CSVs here as
 * the 5 × 5 ones are in `layout.test.ts`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3, week 7).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { slicerLayout } from './layout';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
const xy = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));
const N = xy.length / 2;

/** The slice each shape is in, counted directly: the last inner bound it is above (0-based). */
function directBins(values: Float64Array, bounds: Float64Array): number[] {
  const n = bounds.length - 1;
  return Array.from(values, (v) => {
    let slice = 0;
    for (let i = 1; i < n; i++) if (v > bounds[i]) slice = i;
    return slice;
  });
}

const column = (k: 0 | 1): Float64Array => Float64Array.from({ length: N }, (_, i) => xy[2 * i + k]);

/** The member with the smallest `distance`, ties to the lowest index; −1 for none. */
function nearest(members: number[], distance: (i: number) => number): number {
  let best = -1;
  for (const i of members) if (best === -1 || distance(i) < distance(best)) best = i;
  return best;
}

describe('Experiment 1 at other slice counts: bins, squares and strip references counted directly', () => {
  const x = column(0);
  const y = column(1);
  const min = (a: Float64Array): number => a.reduce((m, v) => Math.min(m, v), Infinity);
  const max = (a: Float64Array): number => a.reduce((m, v) => Math.max(m, v), -Infinity);

  it('has 7,845 shapes', () => expect(N).toBe(7845));

  for (const [nx, ny] of [
    [1, 1],
    [3, 7],
    [7, 3],
    [50, 50],
    [50, 1],
  ] as const) {
    it(`${nx} × ${ny}`, () => {
      const layout = slicerLayout(xy, 2, nx, ny);
      for (const [axis, values, n, other] of [
        ['x', x, nx, y],
        ['y', y, ny, x],
      ] as const) {
        const slices = layout[axis];
        // The outer bounds are the extremes.
        expect(slices.bounds.length).toBe(n + 1);
        expect([slices.bounds[0], slices.bounds[n]]).toEqual([min(values), max(values)]);
        // Each shape's bin, and each bin's count.
        const bins = directBins(values, slices.bounds);
        expect(Array.from(slices.bin), `${axis} bins`).toEqual(bins);
        const counts = Array.from({ length: n }, (_, k) => bins.filter((b) => b === k).length);
        expect(
          slices.members.map((m) => m.length),
          `${axis} counts`,
        ).toEqual(counts);
        // Each strip reference: nearest the slicing axis among the slice's members.
        const refs = axis === 'x' ? layout.xReferences : layout.yReferences;
        for (let k = 0; k < n; k++) {
          const members = bins.flatMap((b, i) => (b === k ? [i] : []));
          expect(refs[k], `${axis} slice ${k + 1} reference`).toBe(nearest(members, (i) => Math.abs(other[i])));
        }
      }
      // The squares add up to N, and to each slice's count along rows and columns.
      expect(layout.squareCounts.length).toBe(ny);
      expect(layout.squareCounts.flat().reduce((a, c) => a + c, 0)).toBe(N);
      for (let k = 0; k < ny; k++) expect(layout.squareCounts[k].reduce((a, c) => a + c, 0)).toBe(layout.y.members[k].length);
      for (let j = 0; j < nx; j++) expect(layout.squareCounts.reduce((a, row) => a + row[j], 0)).toBe(layout.x.members[j].length);
      // Each square holds exactly the shapes in both slices.
      for (let k = 0; k < ny; k++) {
        for (let j = 0; j < nx; j++) {
          expect(Array.from(layout.squares[k][j]).every((i) => layout.x.bin[i] === j && layout.y.bin[i] === k)).toBe(true);
        }
      }
    });
  }

  it('50 × 50 has empty slices and squares, shown as empty with reference −1', () => {
    const layout = slicerLayout(xy, 2, 50, 50);
    const emptyX = layout.x.members.flatMap((m, k) => (m.length === 0 ? [k] : []));
    const emptyY = layout.y.members.flatMap((m, k) => (m.length === 0 ? [k] : []));
    expect(emptyX.length + emptyY.length).toBeGreaterThan(0);
    for (const k of emptyX) expect(layout.xReferences[k]).toBe(-1);
    for (const k of emptyY) expect(layout.yReferences[k]).toBe(-1);
    expect(layout.squareCounts.flat().filter((c) => c === 0).length).toBeGreaterThan(0);
  });
});
