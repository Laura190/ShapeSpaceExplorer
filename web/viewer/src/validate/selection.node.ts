/**
 * `npm run validate -- --bundle <dir> --selection <csv> --matlab <json>` (ticket U2): the client's
 * three-selection check. The selection CSV the Explorer saved is averaged here as the Explorer
 * averages it, and compared with what `web/validation/matlab/average_selection.m` wrote for the same
 * CSV.
 *
 * Cases:
 * - `selection.dataset`: the CSV names the bundle's dataset and revision (otherwise the inputs are
 *   wrong: exit 2);
 * - `selection.indices`: MATLAB read the same shapes, in the same (ascending) order;
 * - `selection.reference`: the same reference shape (the medoid of `SCORE(:,1:2)`);
 * - `selection.mean`: the averages agree within the gate (plan §7.2, `AVERAGE_TOLERANCE`).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readOutlineLayout } from '../data/outline-cache';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { parseSelectionCsv } from '../explorer/export';
import { averageSelection, type SelectionAverage } from '../explorer/selection-average';
import { inProcessPool } from '../workers/in-process-worker';
import { AVERAGE_TOLERANCE } from './averages';
import { relErr, type CaseResult, type GoldenComplex } from './cases';

/** What `average_selection.m` writes (format `sse-matlab-selection`, version 1). */
export interface MatlabSelection {
  format: string;
  format_version: number;
  n: number;
  /** 1-based, as MATLAB averaged them. */
  indices: number[] | number;
  reference_index: number;
  mean: GoldenComplex;
}

/** The selection's side as the viewer computes it, for {@link selectionCases}. */
export interface ViewerSelection {
  /** The dataset named in the CSV header, or `null`. */
  csvDataset: { id: string; revision: string } | null;
  /** The bundle's dataset. */
  bundleDataset: { id: string; revision: string };
  /** The shapes, 0-based, ascending (as the store's `selectedVisible`). */
  indices: Uint32Array;
  average: SelectionAverage;
}

/**
 * Compares the viewer's average of a selection with MATLAB's.
 *
 * @param ours - The viewer's side.
 * @param matlab - `average_selection.m`'s output.
 * @returns One result per case.
 */
export function selectionCases(ours: ViewerSelection, matlab: MatlabSelection): CaseResult[] {
  const kind = 'averages' as const;
  const theirs = (Array.isArray(matlab.indices) ? matlab.indices : [matlab.indices]).map((i) => i - 1);
  let differ = Math.abs(theirs.length - ours.indices.length);
  for (let k = 0; k < Math.min(theirs.length, ours.indices.length); k++) if (theirs[k] !== ours.indices[k]) differ++;
  const { csvDataset: csv, bundleDataset: bundle } = ours;
  const sameDataset = csv !== null && csv.id === bundle.id && csv.revision === bundle.revision;
  const error = relErr(ours.average.mean, matlab.mean);
  return [
    {
      kind,
      name: 'selection.dataset',
      exact: true,
      status: sameDataset ? 'pass' : 'fail',
      maxError: sameDataset ? 0 : 1,
      tolerance: 0,
      detail: csv === null ? 'the CSV names no dataset' : `CSV ${csv.id} revision ${csv.revision}; bundle ${bundle.id} revision ${bundle.revision}`,
    },
    {
      kind,
      name: 'selection.indices',
      exact: true,
      status: differ === 0 ? 'pass' : 'fail',
      maxError: differ,
      tolerance: 0,
      detail: `${ours.indices.length} shapes (MATLAB ${theirs.length})`,
    },
    {
      kind,
      name: 'selection.reference',
      exact: true,
      status: ours.average.reference + 1 === matlab.reference_index ? 'pass' : 'fail',
      maxError: ours.average.reference + 1 === matlab.reference_index ? 0 : 1,
      tolerance: 0,
      detail: `shape ${ours.average.reference + 1} (MATLAB ${matlab.reference_index}), 1-based; runner-up gap ${ours.average.runnerUpGap.toExponential(2)}`,
    },
    {
      kind,
      name: 'selection.mean',
      status: error <= AVERAGE_TOLERANCE ? 'pass' : 'fail',
      maxError: error,
      tolerance: AVERAGE_TOLERANCE,
      detail: 'largest difference, relative to the largest |value| of MATLAB\'s mean',
    },
  ];
}

/** The usage line for this mode. */
export const SELECTION_USAGE = 'npm run validate -- --bundle <dir> --selection <selection.csv> --matlab <average_selection output.json>';

/**
 * Reads the bundle, the CSV and MATLAB's JSON, averages the selection with the Explorer's own code
 * (in-process workers), and compares.
 *
 * @param args - The arguments after `--`.
 * @returns The results, or an `Error` (exit 2) for wrong inputs.
 * @throws What reading or averaging throws, other than wrong inputs.
 */
export async function runSelection(args: string[]): Promise<{ from: string; results: CaseResult[] } | Error> {
  const { values } = parseArgs({
    args,
    options: { bundle: { type: 'string' }, selection: { type: 'string' }, matlab: { type: 'string' } },
    strict: true,
  });
  if (values.bundle === undefined || values.selection === undefined || values.matlab === undefined) {
    return new Error(`Give --bundle, --selection and --matlab together.\nUsage: ${SELECTION_USAGE}`);
  }
  const [csvText, matlabText] = await Promise.all([readFile(values.selection, 'utf8'), readFile(values.matlab, 'utf8')]);
  const parsed = parseSelectionCsv(csvText);
  const matlab = JSON.parse(matlabText) as MatlabSelection;
  if (matlab.format !== 'sse-matlab-selection') return new Error(`${values.matlab} is not average_selection.m's output (format "${matlab.format}")`);
  const source = await openFsBundle(values.bundle);
  const points = await readPoints(source);
  const { id, revision } = points.manifest.dataset;
  if (parsed.dataset !== null && (parsed.dataset.id !== id || parsed.dataset.revision !== revision)) {
    return new Error(`The CSV is for ${parsed.dataset.id} revision ${parsed.dataset.revision}, but the bundle is ${id} revision ${revision}`);
  }
  for (const i of parsed.indices) if (i >= points.n) return new Error(`The CSV names shape ${i + 1}, but the bundle has ${points.n}`);
  // As the store's selection: sorted and unique.
  const indices = Uint32Array.from(new Set(parsed.indices)).sort();
  const layout = await readOutlineLayout(source, points.manifest);
  const pool = inProcessPool(ENGINE_TASKS);
  try {
    const average = await averageSelection({ pool, source, layout, score: points.score, dims: points.dims }, indices);
    return {
      from: `bundle ${values.bundle} (${id}), selection ${values.selection}, MATLAB ${values.matlab}`,
      results: selectionCases({ csvDataset: parsed.dataset, bundleDataset: { id, revision }, indices, average }, matlab),
    };
  } finally {
    pool.terminate();
  }
}
