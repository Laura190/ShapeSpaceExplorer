/**
 * The validation harness's cases (ticket E7): every golden case the engine can run so far, through
 * the real engine code, each reported with its largest error against MATLAB's golden output.
 *
 * This file only computes. `cli.node.ts` reads the inputs (a bundle through `FsSource`, or the
 * committed fixture) and prints the report; `npm run validate` runs it.
 *
 * Cases this week (brief B week 4, task 4):
 * - **slicer bins**: slice bounds, every shape's slice, step and centres; the grid square counts;
 * - **references**: every slice, square, index-set and group reference;
 * - **display**: the slicer display stages, compared as plan E7 says: `afterSign`, `normalised`
 *   and `display` strictly; `signTerm`, `theta` and `afterRotation` up to the PCA sign (near a 45°
 *   axis, closed-form PCA and MATLAB's SVD can pick opposite signs: θ moves by π and the shape after
 *   rotation is negated, and the sign step cancels it);
 * - **groups** (U6): shapes per group, "no group" and overlaps, and, when given, the client's
 *   `4_Table_Group_Histograms.csv`;
 * - **averages** (E4, A, week 5): a marked place, reported as skipped until then.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7).
 */
import { EXPERIMENT1_GROUPS, groupHistogramsCsv, groupMembership, squareGroupCounts, type Group } from '../data/groups';
import { complexArray, type ComplexArray } from '../engine/complex';
import { slicerDisplay, type DisplaySteps } from '../engine/display';
import { gatherXY, medoid } from '../engine/medoid';
import { axisDistance, gridSquares, referenceByAxisDistance, sliceAxis, type SliceAxis } from '../engine/slicer';

// ---------------------------------------------------------------------------------------------
// The golden file (F5), the parts read here

/** A complex array as the golden file stores it; an empty one is `[]`. */
export interface GoldenComplex {
  re: number[];
  im: number[];
}

/** One slice of one axis. */
export interface GoldenSlice {
  slice: number;
  n: number;
  reference_index: number;
  mean: GoldenComplex;
  pca_coeff: [[number, number], [number, number]];
  pca_theta: number;
  after_rotation: GoldenComplex;
  sign_term: number;
  after_sign: GoldenComplex;
  normalised: GoldenComplex;
  display: GoldenComplex;
}

/** One axis of the Slicer. */
export interface GoldenAxis {
  bounds: number[];
  bin: number[];
  bin_counts: number[];
  step: number;
  /** The y strip stores i · centre. */
  centres: number[] | GoldenComplex;
  slices: GoldenSlice[];
}

/** One grid square; the empty ones have `[]` for every value. */
export interface GoldenCell {
  y_slice: number;
  x_slice: number;
  n: number;
  reference_index: number | [];
  mean: GoldenComplex | [];
  pca_theta: number | [];
  sign_term: number | [];
  normalised: GoldenComplex | [];
}

/** `golden_exp1.json`, the sections this harness reads (and the fixture keeps). */
export interface GoldenFile {
  meta: { index_base: number };
  slicer: {
    x_slices: number;
    y_slices: number;
    x: GoldenAxis;
    y: GoldenAxis;
    squares: { counts: number[][]; cells: GoldenCell[] };
  };
  index_sets: { sets: { name: string; n: number; indices: number[]; reference_index: number; medoid_distance_sum: number }[] };
  groups: {
    n_no_group: number;
    n_in_more_than_one_group: number;
    groups: { name: string; stacks: number[]; n: number; reference_index: number }[];
  };
}

// ---------------------------------------------------------------------------------------------
// Results

/** What a case compares: a kind of check, for grouping the report. */
export type CaseKind = 'slicer bins' | 'references' | 'display' | 'groups' | 'averages';

/** One case's outcome. */
export interface CaseResult {
  kind: CaseKind;
  /** Stable name, such as `display.x.strict`. */
  name: string;
  status: 'pass' | 'fail' | 'skip';
  /** The largest error found; for exact cases, the number of values that differ. `null` when skipped. */
  maxError: number | null;
  /** The largest error allowed. */
  tolerance: number;
  /** What the error measures, or why the case was skipped. */
  detail: string;
}

/** What the cases run on. */
export interface ValidationInput {
  /** `points/score.f64`, row-major. */
  score: Float64Array;
  /** Values per shape in `score` (at least 2). */
  dims: number;
  /** `points/stack.u16`. */
  stack: Uint16Array;
  golden: GoldenFile;
  /** The client's `4_Table_Group_Histograms.csv`, if given. */
  groupHistogramsCsv?: string;
  /** The groups to check; Experiment 1's by default. */
  groups?: readonly Group[];
}

/**
 * Display stages agree with MATLAB to this relative error (plan E7; measured: 2.2e-15 at worst, B's
 * week-3 log).
 */
export const DISPLAY_TOLERANCE = 1e-12;

/** The medoid's distance sum agrees to this relative error (MATLAB sums it vectorised). */
export const MEDOID_SUM_TOLERANCE = 1e-12;

// ---------------------------------------------------------------------------------------------
// Running

/**
 * Runs every case.
 *
 * @param input - Score, stacks, the golden file, and optionally the client's group CSV.
 * @returns One result per case, in a fixed order; the E4 averages are reported as skipped.
 * @throws `RangeError` if the score has a different number of shapes from the golden file.
 */
export function runGoldenCases(input: ValidationInput): CaseResult[] {
  const { score, dims, golden } = input;
  const n = score.length / dims;
  if (n !== golden.slicer.x.bin.length || input.stack.length !== n) {
    throw new RangeError(
      `The bundle has ${n} shapes (and ${input.stack.length} stack labels), but the golden file has ${golden.slicer.x.bin.length}: is it the golden file's dataset?`,
    );
  }
  const base = golden.meta.index_base;
  const results: CaseResult[] = [];
  const slices = { x: sliceAxis(score, dims, 'x', golden.slicer.x_slices), y: sliceAxis(score, dims, 'y', golden.slicer.y_slices) };

  // Slicer bins.
  for (const axis of ['x', 'y'] as SliceAxis[]) {
    const g = golden.slicer[axis];
    const s = slices[axis];
    const centres = Array.isArray(g.centres) ? g.centres : g.centres.im;
    const differ =
      countDiffering([...s.bounds], g.bounds) +
      countDiffering(Array.from(s.bin, (b) => b + base), g.bin) +
      countDiffering(s.members.map((m) => m.length), g.bin_counts) +
      countDiffering([s.step], [g.step]) +
      countDiffering([...s.centres], centres);
    results.push(exact('slicer bins', `slicer.${axis}.bins`, differ, 'values that differ: bounds (bit for bit), each shape\'s slice, slice counts, step, centres'));
  }
  const squares = gridSquares(slices.x.bin, slices.y.bin, golden.slicer.x_slices, golden.slicer.y_slices);
  results.push(
    exact(
      'slicer bins',
      'slicer.squares.counts',
      countDiffering(squares.flat().map((m) => m.length), golden.slicer.squares.counts.flat()),
      'grid squares whose shape count differs',
    ),
  );

  // References, and the display stages of each slice and square.
  for (const axis of ['x', 'y'] as SliceAxis[]) {
    const g = golden.slicer[axis];
    const distance = axisDistance(score, dims, axis);
    let wrong = 0;
    let strict = 0;
    let upToSign = 0;
    for (const slice of g.slices) {
      const members = slices[axis].members[slice.slice - base];
      if (members.length !== slice.n || referenceByAxisDistance(members, distance) + base !== slice.reference_index) wrong++;
      const steps = slicerDisplay(complexArray(slice.mean.re, slice.mean.im), slices[axis].step);
      strict = Math.max(strict, relErr(steps.afterSign, slice.after_sign), relErr(steps.normalised, slice.normalised), relErr(steps.display, slice.display));
      upToSign = Math.max(upToSign, signFreeError(steps, slice.sign_term, slice.pca_theta, slice.after_rotation));
    }
    results.push(exact('references', `references.slicer.${axis}`, wrong, 'slices whose members or reference differ'));
    results.push(within('display', `display.${axis}.strict`, strict, 'relative error of afterSign, normalised and display'));
    results.push(within('display', `display.${axis}.up-to-sign`, upToSign, 'relative error of signTerm, theta (mod π) and afterRotation, each up to the PCA sign'));
  }
  {
    const distance = axisDistance(score, dims, 'y'); // vect = [0 1] for every square (S15)
    let wrong = 0;
    let strict = 0;
    let upToSign = 0;
    for (const cell of golden.slicer.squares.cells) {
      const members = squares[cell.y_slice - base][cell.x_slice - base];
      const reference = referenceByAxisDistance(members, distance);
      const want = Array.isArray(cell.reference_index) ? -1 : cell.reference_index - base;
      if (members.length !== cell.n || reference !== want) wrong++;
      if (cell.n === 0 || Array.isArray(cell.mean) || Array.isArray(cell.normalised)) continue;
      const steps = slicerDisplay(complexArray(cell.mean.re, cell.mean.im));
      strict = Math.max(strict, relErr(steps.normalised, cell.normalised), steps.display === undefined ? 0 : Infinity);
      upToSign = Math.max(upToSign, signFreeError(steps, cell.sign_term as number, cell.pca_theta as number));
    }
    results.push(exact('references', 'references.squares', wrong, 'grid squares whose members or reference differ'));
    results.push(within('display', 'display.squares.strict', strict, 'relative error of normalised (squares are not scaled)'));
    results.push(within('display', 'display.squares.up-to-sign', upToSign, 'relative error of signTerm and theta (mod π), up to the PCA sign'));
  }
  for (const set of golden.index_sets.sets) {
    const { x, y } = gatherXY(score, dims, set.indices.map((i) => i - base));
    const result = medoid(x, y);
    const sumError = Math.abs(result.distanceSum - set.medoid_distance_sum) / set.medoid_distance_sum;
    const ok = set.indices.length === set.n && set.indices[result.position] === set.reference_index && sumError <= MEDOID_SUM_TOLERANCE;
    results.push({
      kind: 'references',
      name: `references.index_set.${set.name}`,
      status: ok ? 'pass' : 'fail',
      maxError: sumError,
      tolerance: MEDOID_SUM_TOLERANCE,
      detail: `medoid ${ok ? 'identical' : `index ${set.indices[result.position]}, MATLAB ${set.reference_index}`}; relative error of its distance sum`,
    });
  }

  // Groups (U6), and each group's medoid.
  const groups = input.groups ?? EXPERIMENT1_GROUPS;
  const membership = groupMembership(input.stack, groups);
  {
    let differ = countDiffering(
      groups.map((g) => g.name),
      golden.groups.groups.map((g) => g.name),
    );
    differ += countDiffering(membership.counts, golden.groups.groups.map((g) => g.n));
    differ += countDiffering([membership.nNoGroup, membership.nInMoreThanOne], [golden.groups.n_no_group, golden.groups.n_in_more_than_one_group]);
    results.push(exact('groups', 'groups.counts', differ, 'differing names, shapes per group, "no group" and "in more than one"'));
  }
  {
    let wrong = 0;
    golden.groups.groups.forEach((g, k) => {
      const members = membership.members[k] as Uint32Array | undefined;
      if (members === undefined || members.length === 0) {
        wrong++;
        return;
      }
      const { x, y } = gatherXY(score, dims, members);
      if (members[medoid(x, y).position] + base !== g.reference_index) wrong++;
    });
    results.push(exact('references', 'references.groups', wrong, 'groups whose medoid reference differs'));
  }
  if (input.groupHistogramsCsv === undefined) {
    results.push(skip('groups', 'groups.square_csv', 'no group histogram CSV given (--group-csv)'));
  } else {
    const counts = squareGroupCounts(squares, membership);
    const ours = groupHistogramsCsv(
      groups.map((g) => g.name),
      counts,
    );
    const differ = countDiffering(csvCounts(ours), csvCounts(input.groupHistogramsCsv));
    const sameBytes = ours === input.groupHistogramsCsv;
    results.push({
      kind: 'groups',
      name: 'groups.square_csv',
      status: differ === 0 && sameBytes ? 'pass' : 'fail',
      maxError: differ,
      tolerance: 0,
      detail: `counts that differ from 4_Table_Group_Histograms.csv; the text is ${sameBytes ? 'identical, byte for byte' : 'NOT byte-identical'}`,
    });
  }

  // ---- E4: averages. A adds these in week 5: the five index-set means, the slice and square
  // means, and each group's mean against the golden `mean` fields, and the FFT section. Replace this
  // skip with the cases (keep the names `averages.*`).
  results.push(skip('averages', 'averages', 'E4 (A, week 5): index-set, slice, square and group means; FFT fields'));

  return results;
}

// ---------------------------------------------------------------------------------------------
// Report

/**
 * The report as text: one line per case, then a summary line.
 *
 * @param results - From {@link runGoldenCases}.
 * @returns The lines, without a final newline.
 */
export function formatReport(results: readonly CaseResult[]): string {
  const width = Math.max(...results.map((r) => r.name.length));
  const lines = results.map((r) => {
    const status = r.status.toUpperCase().padEnd(4);
    const error = r.maxError === null ? '—'.padEnd(9) : formatNumber(r.maxError).padEnd(9);
    return `${status}  ${r.name.padEnd(width)}  max ${error} ≤ ${formatNumber(r.tolerance).padEnd(7)}  ${r.detail}`;
  });
  const count = (s: CaseResult['status']) => results.filter((r) => r.status === s).length;
  lines.push('', `${count('pass')} passed, ${count('fail')} failed, ${count('skip')} skipped`);
  return lines.join('\n');
}

/** True when no case failed. */
export const allPassed = (results: readonly CaseResult[]): boolean => results.every((r) => r.status !== 'fail');

// ---------------------------------------------------------------------------------------------
// Helpers

function formatNumber(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toExponential(1);
}

function exact(kind: CaseKind, name: string, differ: number, detail: string): CaseResult {
  return { kind, name, status: differ === 0 ? 'pass' : 'fail', maxError: differ, tolerance: 0, detail };
}

function within(kind: CaseKind, name: string, error: number, detail: string): CaseResult {
  return { kind, name, status: error <= DISPLAY_TOLERANCE ? 'pass' : 'fail', maxError: error, tolerance: DISPLAY_TOLERANCE, detail };
}

function skip(kind: CaseKind, name: string, detail: string): CaseResult {
  return { kind, name, status: 'skip', maxError: null, tolerance: 0, detail };
}

/** How many positions differ (`Object.is`, so bit-for-bit for numbers), counting a length difference. */
function countDiffering<T>(a: readonly T[], b: readonly T[]): number {
  let n = Math.abs(a.length - b.length);
  for (let k = 0; k < Math.min(a.length, b.length); k++) if (!Object.is(a[k], b[k])) n++;
  return n;
}

/** Largest absolute difference relative to the largest magnitude in `want`; Infinity on a length mismatch or a missing stage. */
function relErr(got: ComplexArray | undefined, want: GoldenComplex, sign = 1): number {
  if (got === undefined || got.re.length !== want.re.length) return Infinity;
  let scale = 0;
  let err = 0;
  for (let k = 0; k < want.re.length; k++) {
    scale = Math.max(scale, Math.abs(want.re[k]), Math.abs(want.im[k]));
    err = Math.max(err, Math.abs(sign * got.re[k] - want.re[k]), Math.abs(sign * got.im[k] - want.im[k]));
  }
  return scale === 0 ? err : err / scale;
}

/** The sign-free error of the intermediate stages: signTerm and θ (mod π), and afterRotation up to −1. */
function signFreeError(steps: DisplaySteps, signTerm: number, theta: number, afterRotation?: GoldenComplex): number {
  const sign = Math.min(Math.abs(steps.signTerm - signTerm), Math.abs(steps.signTerm + signTerm));
  let dTheta = Math.abs(steps.theta - theta) % Math.PI;
  dTheta = Math.min(dTheta, Math.PI - dTheta) / Math.PI;
  const rotation = afterRotation === undefined ? 0 : Math.min(relErr(steps.afterRotation, afterRotation), relErr(steps.afterRotation, afterRotation, -1));
  return Math.max(sign, dTheta, rotation);
}

/** The numbers of a group histogram CSV, row by row (the header and row names left out). */
function csvCounts(text: string): number[] {
  return text
    .split('\n')
    .slice(1)
    .flatMap((line) => line.split(',').slice(1))
    .filter((cell) => cell.trim() !== '')
    .map(Number);
}
