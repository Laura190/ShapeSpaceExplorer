/**
 * The validation harness's average cases (ticket E7, week 5), B's half: the Space Slicer's strip and
 * square means, computed with E5's streaming reducer and compared with MATLAB's golden `mean`; then the
 * display stages run on **our** mean and compared with the golden `normalised` and `display`, end to
 * end. (The strict display cases in `cases.ts` start from MATLAB's mean and test the display code
 * alone; they stay as they are.)
 *
 * A's half (index-set and group means, the FFT fields) takes the same {@link Averager}.
 *
 * - **Gate:** plan §7.2, relative to the largest |value| of the golden array: {@link AVERAGE_TOLERANCE}.
 * - **Reference:** each slice's and square's golden `reference_index` (the `references.*` cases check
 *   it equals ours).
 * - **Empty squares:** the average is empty, as MATLAB's `[]`; anything else fails.
 * - **Partial data (the CI fixture):** a slice or square is checked only if its reference and every one
 *   of its shapes has an outline; the others are skipped and named in the case's detail.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7, week 5).
 */
import type { DataSource } from '../data/source';
import type { OutlineLayout } from '../data/outline-cache';
import type { ComplexArray } from '../engine/complex';
import { complexArray } from '../engine/complex';
import { slicerDisplay } from '../engine/display';
import { gridSquares, sliceAxis, type SliceAxis } from '../engine/slicer';
import { readOutline, streamShapeMean, streamShapeMeans, type StreamOptions } from '../engine/stream-mean';
import type { WorkerPool } from '../workers/pool';
import { relErr, type CaseResult, type GoldenComplex, type ValidationInput } from './cases';

/** Averages agree with MATLAB to this relative error (plan §7.2). */
export const AVERAGE_TOLERANCE = 1e-5;

/** One set to average: the reference shape and the shapes, 0-based, in MATLAB's order. */
export interface AverageSet {
  /** The reference shape; ignored (may be −1) when `indices` is empty. */
  reference: number;
  indices: ArrayLike<number>;
}

/**
 * Averages several sets, each as MATLAB's `shapemean`: one result per set, in order; an empty set gives
 * an empty array. A one-pass version (many accumulators, E5) and a per-set loop must give the same
 * numbers. `onProgress`, if given, gets the fraction of all shapes summed, 0 to 1 (*added 2026-12-24 by
 * Claude (Opus 5.5, claude-opus-5-5) as B, for U3's strips*).
 */
export type Averager = (sets: readonly AverageSet[], signal?: AbortSignal, onProgress?: (fraction: number) => void) => Promise<ComplexArray[]>;

/**
 * An {@link Averager} that calls `streamShapeMean` once per set, one set after another.
 *
 * @param pool - Engine workers (`shapemean-chunk` task).
 * @param source - The bundle, or anything holding the outlines `layout` points to.
 * @param layout - Where each shape's outline is.
 * @param options - Passed to each `streamShapeMean` call (window, read rule); not the signal.
 * No `sample`: the gate is for exact means (A's review of 62c76a3).
 * @returns The averager.
 */
export function perSetAverager(pool: WorkerPool, source: DataSource, layout: OutlineLayout, options: Omit<StreamOptions, 'signal' | 'onProgress' | 'sample'> = {}): Averager {
  return async (sets, signal) => {
    const means: ComplexArray[] = [];
    for (const set of sets) {
      if (set.indices.length === 0) {
        means.push(complexArray([], []));
        continue;
      }
      const reference = await readOutline(source, layout, set.reference, signal);
      means.push((await streamShapeMean(pool, source, layout, reference, set.indices, { ...options, signal })).mean);
    }
    return means;
  };
}

/**
 * An {@link Averager} that averages all the sets in one pass over the outlines (`streamShapeMeans`,
 * E5): each chunk is read once for every set that needs it. Each reference outline is read once, however
 * many sets share it; an empty set gives an empty mean and reads nothing. Gives the same bits as
 * {@link perSetAverager} (tested). *Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B, after
 * #82.*
 *
 * @param pool - Engine workers (`ENGINE_TASKS`).
 * @param source - The bundle, or anything holding the outlines `layout` points to.
 * @param layout - Where each shape's outline is.
 * @param options - Passed to `streamShapeMeans` (window, read rule); not the signal.
 * No `sample`: the gate is for exact means (A's review of 62c76a3).
 * @returns The averager.
 */
export function onePassAverager(pool: WorkerPool, source: DataSource, layout: OutlineLayout, options: Omit<StreamOptions, 'signal' | 'onProgress' | 'sample'> = {}): Averager {
  return async (sets, signal, onProgress) => {
    const references = new Map<number, ComplexArray>();
    const work = sets.flatMap((set, k) => (set.indices.length === 0 ? [] : [{ set, k }]));
    for (const { set } of work) {
      if (!references.has(set.reference)) references.set(set.reference, await readOutline(source, layout, set.reference, signal));
    }
    const results = work.length === 0 ? [] : await streamShapeMeans(pool, source, layout, work.map(({ set }) => ({ reference: references.get(set.reference)!, indices: set.indices })), { ...options, signal, onProgress });
    const means: ComplexArray[] = sets.map(() => complexArray([], []));
    work.forEach(({ k }, i) => (means[k] = results[i].mean));
    return means;
  };
}

/** Options for {@link runSlicerAverageCases}. */
export interface SlicerAverageOptions {
  /** Which shapes have an outline; all of them by default. */
  available?: (shape: number) => boolean;
  /** Why the others are missing, for the report (default "outlines not available"). */
  missingReason?: string;
  signal?: AbortSignal;
}

/** One slice or square to check. */
interface Item {
  /** `x3`, `y1`, `sq(2,4)` (golden 1-based numbering: y slice, then x slice). */
  label: string;
  set: AverageSet;
  /** What the golden file has for it; `null` for an empty square. */
  mean: GoldenComplex | null;
  normalised: GoldenComplex | null;
  display: GoldenComplex | null;
  step?: number;
}

/**
 * Runs the slicer average cases: `averages.slicer.{x,y,squares}` (the mean) and
 * `averages.slicer.{x,y,squares}.display` (the display stages on that mean).
 *
 * @param input - Score, stacks and the golden file, as for `runGoldenCases` (which checks the dataset
 * first; call it before this).
 * @param average - Computes the means.
 * @param options - Which shapes have outlines; cancellation.
 * @returns Six results, in a fixed order.
 * @throws What the averager throws (a read failing, a cancel).
 */
export async function runSlicerAverageCases(input: ValidationInput, average: Averager, options: SlicerAverageOptions = {}): Promise<CaseResult[]> {
  const { score, dims, golden } = input;
  const base = golden.meta.index_base;
  const available = options.available ?? (() => true);
  const missingReason = options.missingReason ?? 'outlines not available';
  const slices = { x: sliceAxis(score, dims, 'x', golden.slicer.x_slices), y: sliceAxis(score, dims, 'y', golden.slicer.y_slices) };
  const [nx, ny] = [golden.slicer.x_slices, golden.slicer.y_slices];
  const squares = gridSquares(slices.x.bin, slices.y.bin, nx, ny);

  // What to check, per case group. A golden entry that names no real slice or square, or names one
  // twice, or one the golden file lacks, is counted as `bad`: the case fails (as in `cases.ts`).
  const groups: { name: 'x' | 'y' | 'squares'; items: Item[]; bad: number; of: number }[] = [];
  for (const axis of ['x', 'y'] as SliceAxis[]) {
    const count = slices[axis].members.length;
    const seen = new Set<number>();
    const items: Item[] = [];
    let bad = 0;
    for (const slice of golden.slicer[axis].slices) {
      const k = slice.slice - base;
      if (!Number.isInteger(k) || k < 0 || k >= count || seen.has(k)) {
        bad++;
        continue;
      }
      seen.add(k);
      items.push({
        label: `${axis}${slice.slice}`,
        set: { reference: slice.reference_index - base, indices: slices[axis].members[k] },
        mean: slice.mean,
        normalised: slice.normalised,
        display: slice.display,
        step: slices[axis].step,
      });
    }
    groups.push({ name: axis, items, bad: bad + count - seen.size, of: count });
  }
  {
    const seen = new Set<number>();
    const items: Item[] = [];
    let bad = 0;
    for (const cell of golden.slicer.squares.cells) {
      const [k, j] = [cell.y_slice - base, cell.x_slice - base];
      if (!Number.isInteger(k) || !Number.isInteger(j) || k < 0 || k >= ny || j < 0 || j >= nx || seen.has(k * nx + j)) {
        bad++;
        continue;
      }
      seen.add(k * nx + j);
      const empty = Array.isArray(cell.mean);
      items.push({
        label: `sq(${cell.y_slice},${cell.x_slice})`,
        set: { reference: Array.isArray(cell.reference_index) ? -1 : cell.reference_index - base, indices: squares[k][j] },
        mean: empty ? null : (cell.mean as GoldenComplex),
        normalised: Array.isArray(cell.normalised) ? null : cell.normalised,
        display: null,
      });
    }
    groups.push({ name: 'squares', items, bad: bad + nx * ny - seen.size, of: nx * ny });
  }

  // Everything checkable, in one call (a one-pass averager can share the reads).
  const checkable = (item: Item): boolean => {
    const { indices, reference } = item.set;
    if (indices.length > 0 && !available(reference)) return false;
    for (let i = 0; i < indices.length; i++) if (!available(indices[i])) return false;
    return true;
  };
  const toRun = groups.flatMap((g) => g.items.filter(checkable));
  const means = await average(
    toRun.map((item) => item.set),
    options.signal,
  );
  const ours = new Map(toRun.map((item, i) => [item, means[i]]));

  const results: CaseResult[] = [];
  for (const group of groups) {
    const checked = group.items.filter((item) => ours.has(item));
    const skipped = group.items.filter((item) => !ours.has(item)).map((item) => item.label);
    const meanErr = worst(checked, (item) => compare(ours.get(item), item.mean));
    const displayErr = worst(checked, (item) => {
      const mean = ours.get(item)!;
      if (item.mean === null) return mean.re.length === 0 ? 0 : Infinity; // empty square: nothing to display
      if (mean.re.length === 0) return Infinity;
      const steps = slicerDisplay(mean, item.step);
      return Math.max(compare(steps.normalised, item.normalised), item.display === null ? 0 : compare(steps.display, item.display));
    });
    const scope = `${checked.length} of ${group.of} checked${skipped.length > 0 ? `; skipped (${missingReason}): ${skipped.join(' ')}` : ''}`;
    const what = group.name === 'squares' ? 'squares' : `${group.name} strips`;
    results.push(
      result(`averages.slicer.${group.name}`, meanErr, group.bad, checked.length, `relative error of each mean, ${what}; worst ${meanErr.at}; ${scope}`),
      result(
        `averages.slicer.${group.name}.display`,
        displayErr,
        group.bad,
        checked.length,
        `relative error of ${group.name === 'squares' ? 'normalised' : 'normalised and display'}, from our mean; worst ${displayErr.at}; ${scope}`,
      ),
    );
  }
  return results;
}

// ---------------------------------------------------------------------------------------------
// Helpers

/** Our array against the golden one; an empty golden (`null`) wants an empty result. */
function compare(got: ComplexArray | undefined, want: GoldenComplex | null): number {
  if (want === null) return got !== undefined && got.re.length === 0 ? 0 : Infinity;
  return relErr(got, want);
}

/**
 * The largest error over the items, and where. A NaN error (a NaN in our mean) counts as Infinity:
 * `>` is false for NaN, so it would otherwise be dropped and the case would pass. *Added 2026-12-23 by
 * Claude (Opus 5.5, claude-opus-5-5) as A, review of #80.*
 */
function worst(items: readonly Item[], error: (item: Item) => number): { error: number; at: string } {
  let best = { error: 0, at: '—' };
  for (const item of items) {
    const measured = error(item);
    const e = Number.isNaN(measured) ? Infinity : measured;
    if (e > best.error || (best.at === '—' && e >= best.error)) best = { error: e, at: item.label };
  }
  return best;
}

function result(name: string, measured: { error: number }, bad: number, checked: number, detail: string): CaseResult {
  if (bad > 0) {
    return { kind: 'averages', name, status: 'fail', maxError: Infinity, tolerance: AVERAGE_TOLERANCE, detail: `${bad} slices or squares missing or repeated in the golden file; ${detail}` };
  }
  if (checked === 0) return { kind: 'averages', name, status: 'skip', maxError: null, tolerance: AVERAGE_TOLERANCE, detail };
  return { kind: 'averages', name, status: measured.error <= AVERAGE_TOLERANCE ? 'pass' : 'fail', maxError: measured.error, tolerance: AVERAGE_TOLERANCE, detail };
}
