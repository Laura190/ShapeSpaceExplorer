/**
 * Tests for the Space Slicer view's layout (ticket U3).
 *
 * - Synthetic points: counts, empty slices, references, the CSV writer's format.
 * - **Committed fixture (CI):** on Experiment 1 at 5 × 5, the bounds, bins, bin counts, strip
 *   references and square counts equal the golden file's, through the view's own code path; the group
 *   CSV equals the client's file byte for byte.
 * - **With the example data:** both CSVs equal the client's `slicer_exp1_5x5_received_2026-12-23` files
 *   byte for byte, from the real bundle's points (skipped without the data).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { EXPERIMENT1_GROUPS, groupMembership } from '../data/groups';
import { GROUP_CSV, groupHistogramsCsvFor, slicerLayout, SQUARE_CSV, squareHistogramsCsv, stripItems } from './layout';

/** Points as score rows of [x, y]. */
const score = (xy: [number, number][]): Float64Array => Float64Array.from(xy.flat());

describe('slicerLayout', () => {
  it('slices both axes, counts the squares and picks each strip reference nearest its axis', () => {
    // x from 0 to 4, y from 0 to 2.
    const s = score([
      [0, 2],
      [1, 0.5],
      [2, 1],
      [3, 0.1],
      [4, 0],
      [2, 2],
    ]);
    const l = slicerLayout(s, 2, 2, 2);
    expect(Array.from(l.x.bounds)).toEqual([0, 2, 4]);
    expect(Array.from(l.y.bounds)).toEqual([0, 1, 2]);
    // x slice 0: x <= 2 (shapes 0, 1, 2, 5); slice 1: 3, 4.
    expect(l.x.members.map((m) => Array.from(m))).toEqual([
      [0, 1, 2, 5],
      [3, 4],
    ]);
    // Nearest the x axis = smallest |y|: shape 1 (0.5) in slice 0, shape 4 (0) in slice 1.
    expect(Array.from(l.xReferences)).toEqual([1, 4]);
    // y slice 0: y <= 1 (1, 2, 3, 4); slice 1: 0, 5. Nearest the y axis = smallest |x|: 1; 0.
    expect(Array.from(l.yReferences)).toEqual([1, 0]);
    expect(l.squareCounts).toEqual([
      [2, 2],
      [2, 0],
    ]);
    expect(l.squareCounts.flat().reduce((a, b) => a + b)).toBe(6);
  });

  it('gives an empty slice an empty set and reference −1, not an error', () => {
    // A gap in x: nothing between 1 and 3 when cut into 4 slices of width 1.
    const l = slicerLayout(
      score([
        [0, 0],
        [1, 1],
        [4, 0],
      ]),
      2,
      4,
      1,
    );
    expect(l.x.members.map((m) => m.length)).toEqual([2, 0, 0, 1]);
    expect(Array.from(l.xReferences)).toEqual([0, -1, -1, 2]);
    const items = stripItems(l);
    expect(items.map((i) => `${i.axis}${i.slice}:${i.set.indices.length}`)).toEqual(['x0:2', 'x1:0', 'x2:0', 'x3:1', 'y0:3']);
  });

  it('recomputes for any count from 1 to 50 on both axes, every shape in exactly one square', () => {
    const n = 500;
    const s = new Float64Array(2 * n);
    for (let i = 0; i < 2 * n; i++) s[i] = Math.sin(i * 12.9898) * 43758.5453 - Math.floor(Math.sin(i * 12.9898) * 43758.5453);
    for (const [nx, ny] of [
      [1, 1],
      [5, 5],
      [3, 7],
      [50, 50],
    ]) {
      const l = slicerLayout(s, 2, nx, ny);
      expect(l.squareCounts).toHaveLength(ny);
      expect(l.squareCounts[0]).toHaveLength(nx);
      expect(l.squareCounts.flat().reduce((a, b) => a + b)).toBe(n);
    }
  });
});

describe('squareHistogramsCsv', () => {
  it("writes MATLAB writeToFile's format with one column, Squares", () => {
    expect(
      squareHistogramsCsv([
        [0, 9],
        [1, 189],
      ]),
    ).toBe(' , Squares\ny_1_x_1,0,\ny_1_x_2,9,\ny_2_x_1,1,\ny_2_x_2,189,\n');
  });
});

// ---------------------------------------------------------------------------------------------
// Experiment 1

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

interface GoldenAxis {
  bounds: number[];
  bin: number[];
  bin_counts: number[];
  step: number;
  slices: { slice: number; n: number; reference_index: number }[];
}
interface GoldenSlicer {
  meta: { index_base: number };
  slicer: { x_slices: number; y_slices: number; x: GoldenAxis; y: GoldenAxis; squares: { counts: number[][] } };
}

describe('Experiment 1 at 5 × 5 against MATLAB, through the view (fixture)', () => {
  const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as GoldenSlicer;
  const xy = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));
  const stack = new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16'))));
  const base = golden.meta.index_base;
  const { x_slices: nx, y_slices: ny } = golden.slicer;
  const layout = slicerLayout(xy, 2, nx, ny);

  it('is the 5 × 5 the client ran', () => expect([nx, ny]).toEqual([5, 5]));

  for (const axis of ['x', 'y'] as const) {
    it(`has the golden ${axis} bounds, bins, bin counts, step and references`, () => {
      const g = golden.slicer[axis];
      expect(Array.from(layout[axis].bounds)).toEqual(g.bounds);
      expect(Array.from(layout[axis].bin, (b) => b + base)).toEqual(g.bin);
      expect(layout[axis].members.map((m) => m.length)).toEqual(g.bin_counts);
      expect(layout[axis].step).toBe(g.step);
      const refs = axis === 'x' ? layout.xReferences : layout.yReferences;
      expect(Array.from(refs, (r) => r + base)).toEqual(g.slices.map((s) => s.reference_index));
    });
  }

  it('has the golden square counts', () => expect(layout.squareCounts).toEqual(golden.slicer.squares.counts));

  it("writes the client's group CSV byte for byte", () => {
    const csv = groupHistogramsCsvFor(
      layout,
      EXPERIMENT1_GROUPS.map((g) => g.name),
      groupMembership(stack, EXPERIMENT1_GROUPS),
    );
    expect(csv).toBe(readFileSync(join(FIXTURE, GROUP_CSV), 'utf8'));
  });
});

const DATA = process.env.SSE_EXAMPLE_DATA ?? '/home/camdu/Documents/sse_example_data';
const BUNDLE = join(DATA, 'bundles', 'exp1');
const RECEIVED = join(DATA, 'golden', 'slicer_exp1_5x5_received_2026-12-23');
const haveData = existsSync(join(BUNDLE, 'manifest.json')) && existsSync(join(RECEIVED, SQUARE_CSV)) && existsSync(join(RECEIVED, GROUP_CSV));

describe.skipIf(!haveData)("Experiment 1 at 5 × 5: both CSVs byte-identical to the client's (real bundle)", () => {
  it('writes 4_Table_Square_Histograms.csv and 4_Table_Group_Histograms.csv as MATLAB did', async () => {
    const points = await readPoints(await openFsBundle(BUNDLE));
    expect(points.n).toBe(7845);
    const layout = slicerLayout(points.score, points.dims, 5, 5);
    expect(Buffer.from(squareHistogramsCsv(layout.squareCounts))).toEqual(readFileSync(join(RECEIVED, SQUARE_CSV)));
    const csv = groupHistogramsCsvFor(
      layout,
      EXPERIMENT1_GROUPS.map((g) => g.name),
      groupMembership(points.stack, EXPERIMENT1_GROUPS),
    );
    expect(Buffer.from(csv)).toEqual(readFileSync(join(RECEIVED, GROUP_CSV)));
  });
});
