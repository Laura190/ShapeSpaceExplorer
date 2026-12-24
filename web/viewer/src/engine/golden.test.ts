/**
 * E6's "done when": every golden reference is picked identically, compared with MATLAB R2024a's own
 * output (`golden_exp1.json`, made by `web/validation/matlab/export_golden.m`, ticket F5).
 *
 * @remarks
 * Reads the committed fixture `web/fixtures/golden-exp1/` (score columns 1-2, each shape's stack, and
 * the golden file's slicer, index-set and group sections; made by
 * `web/validation/make_golden_fixture.py`), so these checks run everywhere, CI included. When
 * `SSE_EXAMPLE_DATA` points to the example data, one more test checks that the fixture still equals
 * the full golden file and the Experiment 1 bundle; without it, that test is skipped.
 *
 * - **Identical:** slice bounds and every shape's slice (bit for bit), slice step and centres, square
 *   counts, every reference index (slices, squares, the five index sets, both groups), each sign term.
 * - **To rounding:** the medoid's distance sum (the golden one is computed vectorised, so its last bits
 *   differ), the PCA angle and every display stage (MATLAB's SVD and libm against ours).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23: reads the committed
 * fixture, so CI runs the golden checks (review of #44, finding 1).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { complexArray, type ComplexArray } from './complex';
import { slicerDisplay } from './display';
import { gatherXY, medoid } from './medoid';
import { axisDistance, gridSquares, referenceByAxisDistance, sliceAxis, type SliceAxis } from './slicer';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const DATA = process.env.SSE_EXAMPLE_DATA;
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const haveData = DATA !== undefined && existsSync(GOLDEN) && existsSync(join(BUNDLE, 'manifest.json'));

/** A file's bytes in an ArrayBuffer of their own (a Buffer may share Node's pool). */
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

/** A golden complex array; an empty one is `[]`. */
type GoldenComplex = { re: number[]; im: number[] };
interface GoldenSlice {
  slice: number;
  n: number;
  reference_index: number;
  mean: GoldenComplex;
  /** The whole 2 × 2 coefficient matrix, as a list of rows. */
  pca_coeff: [[number, number], [number, number]];
  pca_theta: number;
  after_rotation: GoldenComplex;
  sign_term: number;
  after_sign: GoldenComplex;
  normalised: GoldenComplex;
  display: GoldenComplex;
}
interface GoldenAxis {
  bounds: number[];
  bin: number[];
  bin_counts: number[];
  step: number;
  centres: number[] | GoldenComplex;
  slices: GoldenSlice[];
}
interface GoldenCell {
  y_slice: number;
  x_slice: number;
  n: number;
  reference_index: number | [];
  mean: GoldenComplex | [];
  pca_coeff: [[number, number], [number, number]] | [];
  pca_theta: number | [];
  sign_term: number | [];
  normalised: GoldenComplex | [];
}
interface Golden {
  meta: { index_base: number };
  index_sets: {
    sets: {
      name: string;
      n: number;
      indices: number[];
      reference_index: number;
      medoid_distance_sum: number;
      medoid_runner_up_gap: number;
      /** The Interactive Shape Slicer's own lookup (`findSelectedIdx`) found the same reference. */
      explorer_lookup_matches: boolean;
    }[];
  };
  slicer: { x_slices: number; y_slices: number; x: GoldenAxis; y: GoldenAxis; squares: { counts: number[][]; cells: GoldenCell[] } };
  groups: { groups: { name: string; stacks: number[]; n: number; reference_index: number }[] };
}

/** Largest absolute difference between two complex vectors, relative to the larger magnitude in `want`. */
function relativeError(got: ComplexArray, want: GoldenComplex): number {
  let scale = 0;
  let err = 0;
  for (let k = 0; k < want.re.length; k++) {
    scale = Math.max(scale, Math.abs(want.re[k]), Math.abs(want.im[k]));
    err = Math.max(err, Math.abs(got.re[k] - want.re[k]), Math.abs(got.im[k] - want.im[k]));
  }
  return err / scale;
}

/** Display stages agree with MATLAB to this relative error (measured: 2.2e-15 at worst; B's week-3 log). */
const DISPLAY_TOLERANCE = 1e-12;

describe('E6 against the golden file (Experiment 1)', () => {
  const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as Golden;
  const dims = 2; // the fixture keeps score columns 1-2
  const score = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));
  const base = golden.meta.index_base; // golden indices are 1-based

  it('uses 1-based golden indices and the right shape count', () => {
    expect(base).toBe(1);
    expect(score.length / dims).toBe(golden.slicer.x.bin.length);
  });

  for (const axis of ['x', 'y'] as SliceAxis[]) {
    it(`cuts ${axis} slices identically: bounds bit for bit, every shape's slice, step and centres`, () => {
      const g = golden.slicer[axis];
      const s = sliceAxis(score, dims, axis, g.slices.length);
      expect([...s.bounds]).toEqual(g.bounds);
      expect(Array.from(s.bin, (b) => b + base)).toEqual(g.bin);
      expect(s.members.map((m) => m.length)).toEqual(g.bin_counts);
      expect(s.step).toBe(g.step);
      const centres = Array.isArray(g.centres) ? g.centres : g.centres.im; // the y strip stores i·centre
      expect([...s.centres]).toEqual(centres);
    });

    it(`picks every ${axis}-slice reference identically and normalises its average as MATLAB does`, () => {
      const g = golden.slicer[axis];
      const s = sliceAxis(score, dims, axis, g.slices.length);
      const distance = axisDistance(score, dims, axis);
      for (const slice of g.slices) {
        const members = s.members[slice.slice - base];
        expect(members.length).toBe(slice.n);
        expect(referenceByAxisDistance(members, distance) + base).toBe(slice.reference_index);

        const steps = slicerDisplay(complexArray(slice.mean.re, slice.mean.im), s.step);
        expect(steps.signTerm).toBe(slice.sign_term);
        expect(Math.abs(steps.theta - slice.pca_theta)).toBeLessThan(1e-13);
        // c(1) and c(2): column 1 of the matrix, MATLAB's linear indexing.
        expect(Math.abs(steps.pcaCoeff[0] - slice.pca_coeff[0][0])).toBeLessThan(1e-13);
        expect(Math.abs(steps.pcaCoeff[1] - slice.pca_coeff[1][0])).toBeLessThan(1e-13);
        expect(relativeError(steps.afterRotation, slice.after_rotation)).toBeLessThan(DISPLAY_TOLERANCE);
        expect(relativeError(steps.afterSign, slice.after_sign)).toBeLessThan(DISPLAY_TOLERANCE);
        expect(relativeError(steps.normalised, slice.normalised)).toBeLessThan(DISPLAY_TOLERANCE);
        expect(relativeError(steps.display!, slice.display)).toBeLessThan(DISPLAY_TOLERANCE);
      }
    });
  }

  it('fills every grid square identically, picks its reference by smallest |x|, and normalises without scaling', () => {
    const { x_slices: nx, y_slices: ny, squares } = golden.slicer;
    const xs = sliceAxis(score, dims, 'x', nx);
    const ys = sliceAxis(score, dims, 'y', ny);
    const cells = gridSquares(xs.bin, ys.bin, nx, ny);
    expect(cells.map((row) => row.map((m) => m.length))).toEqual(squares.counts);
    const distance = axisDistance(score, dims, 'y'); // vect = [0 1] for every square (S15)
    for (const cell of squares.cells) {
      const members = cells[cell.y_slice - base][cell.x_slice - base];
      expect(members.length).toBe(cell.n);
      if (cell.n === 0) {
        expect(referenceByAxisDistance(members, distance)).toBe(-1);
        continue;
      }
      expect(referenceByAxisDistance(members, distance) + base).toBe(cell.reference_index);
      const mean = cell.mean as GoldenComplex;
      const steps = slicerDisplay(complexArray(mean.re, mean.im));
      expect(steps.signTerm).toBe(cell.sign_term);
      expect(Math.abs(steps.theta - (cell.pca_theta as number))).toBeLessThan(1e-13);
      expect(relativeError(steps.normalised, cell.normalised as GoldenComplex)).toBeLessThan(DISPLAY_TOLERANCE);
      expect(steps.display).toBeUndefined();
    }
  });

  it('picks the medoid of every golden index set identically', () => {
    for (const set of golden.index_sets.sets) {
      const { x, y } = gatherXY(score, dims, set.indices.map((i) => i - base));
      const result = medoid(x, y);
      expect(set.indices[result.position], set.name).toBe(set.reference_index);
      // Our index-based selection equals MATLAB's SCORE-matching lookup only without duplicate (x, y)
      // pairs (matlab-behaviour.md S19a): this records that Experiment 1 has none in these sets.
      expect(set.explorer_lookup_matches, set.name).toBe(true);
      expect(Math.abs(result.distanceSum - set.medoid_distance_sum) / set.medoid_distance_sum).toBeLessThan(1e-12);
      expect(Math.abs(result.runnerUpGap - set.medoid_runner_up_gap) / set.medoid_distance_sum).toBeLessThan(1e-12);
    }
  });

  it('picks the medoid of both groups identically (members: shapes of the group\'s stacks, ascending)', () => {
    const stack = new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16'))));
    for (const group of golden.groups.groups) {
      const wanted = new Set(group.stacks);
      const members: number[] = [];
      stack.forEach((s, i) => {
        if (wanted.has(s)) members.push(i);
      });
      expect(members.length, group.name).toBe(group.n);
      const { x, y } = gatherXY(score, dims, members);
      expect(members[medoid(x, y).position] + base, group.name).toBe(group.reference_index);
    }
  });
});

describe.skipIf(!haveData)('the golden fixture against the example data', () => {
  it('equals the full golden file and the Experiment 1 bundle', () => {
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Record<string, unknown>;
    const fixture = JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as Record<string, unknown>;
    for (const key of ['format', 'format_version', 'slicer', 'index_sets', 'groups', 'fft']) expect(fixture[key], key).toEqual(golden[key]);

    const manifest = JSON.parse(readFileSync(join(BUNDLE, 'manifest.json'), 'utf8')) as {
      layers: { points: { score_dims: number; files: Record<string, { path: string }> } };
    };
    const { score_dims: dims, files } = manifest.layers.points;
    const full = new Float64Array(own(readFileSync(join(BUNDLE, files.score.path))));
    const xy = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));
    expect(xy.length).toBe((full.length / dims) * 2);
    for (let i = 0; i < xy.length / 2; i++) {
      expect(xy[2 * i]).toBe(full[i * dims]);
      expect(xy[2 * i + 1]).toBe(full[i * dims + 1]);
    }
    expect(readFileSync(join(FIXTURE, 'stack.u16')).equals(readFileSync(join(BUNDLE, files.stack.path)))).toBe(true);
  });
});
