/**
 * The validation harness's average and FFT cases (ticket E7, week 5), A's half: the index-set and group
 * means, and the BAM FFT fields. B's half, the Space Slicer's strips and squares, is in `averages.ts`
 * and takes the same {@link Averager}.
 *
 * - **Index sets** (`averages.index_set.<name>`): each golden set's shapes, in its order, averaged with
 *   E5 against the set's golden `reference_index`, compared with its golden `mean`.
 * - **Groups** (`averages.group.<name>`): each group's members (U6's rule, from the stacks) averaged
 *   against the group's golden `reference_index`, compared with its golden `mean`. (`references.groups`
 *   in `cases.ts` checks that the reference equals our medoid.)
 * - **Gate:** plan §7.2, {@link AVERAGE_TOLERANCE}, relative to the largest |value| of the golden mean.
 * - **FFT fields** (`fft.*`, plan G5): `sum_curve`, `fft_conj` and `fft_flip` of the golden file's 10
 *   shapes, from `bamFields` (`engine/bam.ts`, `BAM_DM_frame.m:11-15`):
 *   - `fft.from_coords`: from the golden `coords_comp` (Float64), within {@link FFT_TOLERANCE} of
 *     MATLAB's `computed_*`;
 *   - `fft.from_outlines`: from the bundle's Float32 outlines, within the gate;
 *   - `fft.matlab_stored`: MATLAB's own `stored_*` fields (in the `.mat` file) against its `computed_*`,
 *     within {@link FFT_TOLERANCE}: the gap the browser's recomputation replaces (MATLAB's is 2e-14).
 *   Each error is relative to the largest real or imaginary component of the golden array (for
 *   `sum_curve`, to its value): BAM's cross-correlation is dominated by the large low-frequency terms,
 *   so the absolute error is what matters (C's review). A `.mat` file without stored fields (BAM never
 *   ran on it) skips `fft.matlab_stored`.
 * - **Missing data:** a set whose shapes lack outlines is skipped and named (the CI fixture has the
 *   three small sets); a golden file without the means or the FFT section fails, so an emptied section
 *   cannot pass.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E7, week 5).
 * Updated the same day after C's review: no stored FFT fields, group stacks, wording.
 */
import { EXPERIMENT1_GROUPS, groupMembership, type Group } from '../data/groups';
import { bamFields, type BamFields } from '../engine/bam';
import { complexArray, type ComplexArray } from '../engine/complex';
import { AVERAGE_TOLERANCE, type Averager, type AverageSet } from './averages';
import { relErr, type CaseResult, type GoldenComplex, type GoldenFftShape, type ValidationInput } from './cases';

/**
 * FFT fields from Float64 coordinates agree with MATLAB's to this relative error (week-5 brief A;
 * MATLAB's own stored-against-computed gap is about 1e-15 relative).
 */
export const FFT_TOLERANCE = 1e-12;

/** What the cases need beyond the golden inputs. `undefined` fields mean there are no outlines. */
export interface GoldenAverageOptions {
  /** Computes the means; without it the average cases are skipped. */
  average?: Averager;
  /** Reads one shape's outline (0-based); without it `fft.from_outlines` is skipped. */
  outline?: (shape: number, signal?: AbortSignal) => Promise<ComplexArray>;
  /** Which shapes have an outline; all of them by default. */
  available?: (shape: number) => boolean;
  /** Why the others are missing, or why there are no outlines at all, for the report. */
  missingReason?: string;
  signal?: AbortSignal;
}

/** One index set or group to average. */
interface Item {
  name: string;
  set: AverageSet;
  mean: GoldenComplex | undefined;
  /** Why the case fails before averaging, or `undefined`. */
  problem?: string;
  /** For a group: the golden shape count, for the report. */
  goldenN?: number;
}

/**
 * Runs the index-set, group and FFT cases.
 *
 * @param input - Score, stacks and the golden file, as for `runGoldenCases` (which checks the dataset
 * first; call it before this).
 * @param options - The averager and the outlines; cancellation.
 * @returns One case per index set, one per group, then `fft.from_coords`, `fft.from_outlines` and
 * `fft.matlab_stored`, in that order.
 * @throws What the averager or the outline reader throws (a read failing, a cancel).
 */
export async function runGoldenAverageCases(input: ValidationInput, options: GoldenAverageOptions = {}): Promise<CaseResult[]> {
  const { golden, stack } = input;
  const base = golden.meta.index_base;
  const available = options.available ?? (() => true);
  const missingReason = options.missingReason ?? 'outlines not available';

  const items: Item[] = golden.index_sets.sets.map((s) => ({
    name: `averages.index_set.${s.name}`,
    set: { reference: s.reference_index - base, indices: s.indices.map((i) => i - base) },
    mean: s.mean,
  }));
  const groups: readonly Group[] = input.groups ?? EXPERIMENT1_GROUPS;
  const membership = groupMembership(stack, groups);
  for (const g of golden.groups.groups) {
    const k = groups.findIndex((ours) => ours.name === g.name);
    // Paired by name: a group we don't have, or one with other stacks, fails and says why (C's review).
    const problem =
      k < 0 ? 'no members: the golden file names a group this viewer does not have' : sameStacks(groups[k].stacks, g.stacks) ? undefined : `stacks differ from the golden file's: ours ${stackList(groups[k].stacks)}, golden ${stackList(g.stacks)}`;
    items.push({
      name: `averages.group.${g.name}`,
      set: { reference: g.reference_index - base, indices: k < 0 ? [] : membership.members[k] },
      mean: g.mean,
      problem,
      goldenN: g.n,
    });
  }

  const checkable = (item: Item): boolean => {
    const { indices, reference } = item.set;
    if (item.problem !== undefined || indices.length === 0 || item.mean === undefined || !available(reference)) return false;
    for (let i = 0; i < indices.length; i++) if (!available(indices[i])) return false;
    return true;
  };
  const toRun = options.average === undefined ? [] : items.filter(checkable);
  const means =
    options.average === undefined
      ? []
      : await options.average(
          toRun.map((item) => item.set),
          options.signal,
        );
  const ours = new Map(toRun.map((item, i) => [item, means[i]]));

  const results: CaseResult[] = items.map((item) => {
    const n = item.set.indices.length;
    if (item.mean === undefined) return fail(item.name, 'the golden file has no mean for it');
    if (item.problem !== undefined) return fail(item.name, item.problem);
    const count = item.goldenN === undefined ? `${n} shapes` : `${n} shapes (golden ${item.goldenN})`;
    const mean = ours.get(item);
    if (mean === undefined) {
      return skip(item.name, `${count}; ${options.average === undefined ? missingReason : `not every shape has an outline (${missingReason})`}`);
    }
    return within(item.name, measured(relErr(mean, item.mean)), AVERAGE_TOLERANCE, `relative error of the mean (largest component) of ${count}, aligned to shape ${item.set.reference + base}`);
  });

  results.push(...(await fftCases(input, options, available, missingReason)));
  return results;
}

/** The three FFT cases. */
async function fftCases(
  input: ValidationInput,
  options: GoldenAverageOptions,
  available: (shape: number) => boolean,
  missingReason: string,
): Promise<CaseResult[]> {
  const names = ['fft.from_coords', 'fft.from_outlines', 'fft.matlab_stored'];
  const shapes = input.golden.fft?.shapes ?? [];
  if (shapes.length === 0) return names.map((name) => fail(name, 'the golden file has no fft section, or it lists no shapes'));
  const base = input.golden.meta.index_base;
  const list = shapes.map((s) => s.index).join(', ');

  const fromCoords = worst(shapes, (s) => fieldsError(bamFields(complexArray(s.coords_comp.re, s.coords_comp.im)), s));
  // export_golden.m writes `stored_* = []` when the .mat file has no stored fields (C's review).
  const noStored =
    input.golden.fft?.stored_fields_in_file === false ||
    shapes.some((s) => typeof s.stored_sum_curve !== 'number' || Array.isArray(s.stored_fft_conj) || Array.isArray(s.stored_fft_flip));
  const storedCase = noStored
    ? skip(names[2], 'the .mat file has no stored FFT fields (MATLAB computes them when BAM runs)')
    : within(
        names[2],
        worst(shapes, (s) =>
          Math.max(
            relScalar(s.stored_sum_curve as number, s.computed_sum_curve),
            relErr(golden(s.stored_fft_conj as GoldenComplex), s.computed_fft_conj),
            relErr(golden(s.stored_fft_flip as GoldenComplex), s.computed_fft_flip),
          ),
        ),
        FFT_TOLERANCE,
        `MATLAB's stored fields against its computed ones (not ours), largest component, shapes ${list}`,
      );

  let fromOutlines: CaseResult;
  const missing = shapes.filter((s) => !available(s.index - base)).map((s) => s.index);
  if (options.outline === undefined) fromOutlines = skip(names[1], `shapes ${list}; ${missingReason}`);
  else if (missing.length > 0) fromOutlines = skip(names[1], `shapes ${missing.join(', ')} have no outline (${missingReason})`);
  else {
    const read = options.outline;
    const outlines = await Promise.all(shapes.map((s) => read(s.index - base, options.signal)));
    fromOutlines = within(
      names[1],
      worst(shapes, (s, k) => fieldsError(bamFields(outlines[k]), s)),
      AVERAGE_TOLERANCE,
      `relative error of sum_curve, fft_conj and fft_flip (largest component) from the Float32 outlines, shapes ${list}`,
    );
  }
  return [
    within(names[0], fromCoords, FFT_TOLERANCE, `relative error of sum_curve, fft_conj and fft_flip (largest component) from coords_comp (Float64), shapes ${list}`),
    fromOutlines,
    storedCase,
  ];
}

// ---------------------------------------------------------------------------------------------
// Helpers

/** Our three fields against MATLAB's `computed_*`: the largest relative error. */
function fieldsError(ours: BamFields, want: GoldenFftShape): number {
  return Math.max(relScalar(ours.sum, want.computed_sum_curve), relErr(ours.fftConj, want.computed_fft_conj), relErr(ours.fftFlip, want.computed_fft_flip));
}

/** The same stacks, whatever their order or repeats. */
function sameStacks(a: readonly number[], b: readonly number[]): boolean {
  const [x, y] = [new Set(a), new Set(b)];
  return x.size === y.size && [...x].every((v) => y.has(v));
}

/** Stacks as short text: runs as `1-45`. */
function stackList(stacks: readonly number[]): string {
  const sorted = [...new Set(stacks)].sort((p, q) => p - q);
  const runs: string[] = [];
  for (let k = 0; k < sorted.length; ) {
    let j = k;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    runs.push(j === k ? `${sorted[k]}` : `${sorted[k]}-${sorted[j]}`);
    k = j + 1;
  }
  return runs.join(',');
}

const relScalar = (got: number, want: number): number => Math.abs(got - want) / (want === 0 ? 1 : Math.abs(want));

const golden = (z: GoldenComplex): ComplexArray => complexArray(z.re, z.im);

/** NaN (a NaN in ours) counts as Infinity, so it fails (`>` and `<=` are false for NaN). */
const measured = (e: number): { error: number; at: string } => ({ error: Number.isNaN(e) ? Infinity : e, at: '' });

/** The largest error over the FFT shapes, and which (golden numbering). */
function worst(shapes: readonly GoldenFftShape[], error: (shape: GoldenFftShape, k: number) => number): { error: number; at: string } {
  let best = { error: -1, at: '—' };
  shapes.forEach((s, k) => {
    const e = measured(error(s, k)).error;
    if (e > best.error) best = { error: e, at: `shape ${s.index}` };
  });
  return best;
}

function within(name: string, m: { error: number; at: string }, tolerance: number, detail: string): CaseResult {
  return {
    kind: name.startsWith('fft.') ? 'fft' : 'averages',
    name,
    status: m.error <= tolerance ? 'pass' : 'fail',
    maxError: m.error,
    tolerance,
    detail: m.at === '' ? detail : `${detail}; worst ${m.at}`,
  };
}

/** The Float64 FFT cases have the FFT tolerance; the rest, from Float32 outlines, the gate. */
const toleranceOf = (name: string): number => (name === 'fft.from_coords' || name === 'fft.matlab_stored' ? FFT_TOLERANCE : AVERAGE_TOLERANCE);

function fail(name: string, detail: string): CaseResult {
  return { kind: name.startsWith('fft.') ? 'fft' : 'averages', name, status: 'fail', maxError: Infinity, tolerance: toleranceOf(name), detail };
}

function skip(name: string, detail: string): CaseResult {
  return { kind: name.startsWith('fft.') ? 'fft' : 'averages', name, status: 'skip', maxError: null, tolerance: toleranceOf(name), detail };
}
