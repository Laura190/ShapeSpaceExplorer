/**
 * `npm run validate`: the validation harness's command line (ticket E7).
 *
 * ```
 * npm run validate -- --bundle <dir> --golden <golden_exp1.json> [--group-csv <4_Table_Group_Histograms.csv>]
 * npm run validate -- --fixture <web/fixtures/golden-exp1>
 * ```
 *
 * With `--bundle`, the score and stacks are read through A's `FsSource` (E1), as the viewer reads
 * them. With `--fixture`, they come from the committed fixture (score columns 1-2, stacks, the
 * golden file's subset and the client's group CSV), so CI can run the harness without the example
 * data. Prints one line per case. Exit codes:
 *
 * - 0: every case that ran passed (skipped cases do not fail the run);
 * - 1: a case failed, so the engine and MATLAB disagree;
 * - 2: the inputs are wrong (options, unreadable files, a bundle of another dataset);
 * - 3: the harness itself crashed (a bug here, not a fidelity failure).
 *
 * The M2 sign-off runs it with `--group-csv`, so that no case is skipped except the ones not yet
 * written (A's review of #73).
 *
 * *Updated 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B, A's review of #73:* exit codes
 * 2 and 3 kept apart from 1.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { allPassed, DatasetMismatchError, formatReport, runGoldenCases, type GoldenFile, type ValidationInput } from './cases';

const USAGE = `Usage:
  npm run validate -- --bundle <dir> --golden <golden.json[.gz]> [--group-csv <4_Table_Group_Histograms.csv>]
  npm run validate -- --fixture <dir>`;

/** The fixture's file names (`web/fixtures/golden-exp1/README.md`). */
const FIXTURE_FILES = { score: 'score_xy.f64', stack: 'stack.u16', golden: 'golden_exp1.subset.json.gz', csv: '4_Table_Group_Histograms.csv' };

/**
 * Reads the inputs named on the command line.
 *
 * @param args - The arguments after `--`.
 * @returns What the cases run on, and a line saying where it came from.
 * @throws `Error` with the usage text for missing or conflicting options; whatever reading throws.
 */
export async function readInputs(args: string[]): Promise<{ input: ValidationInput; from: string }> {
  const { values } = parseArgs({
    args,
    options: { bundle: { type: 'string' }, golden: { type: 'string' }, 'group-csv': { type: 'string' }, fixture: { type: 'string' } },
    strict: true,
  });
  if (values.fixture !== undefined) {
    if (values.bundle !== undefined || values.golden !== undefined || values['group-csv'] !== undefined) {
      throw new Error(`--fixture reads everything from the fixture; give it alone.\n${USAGE}`);
    }
    const dir = values.fixture;
    const [score, stack, golden, csv] = await Promise.all([
      readFile(join(dir, FIXTURE_FILES.score)),
      readFile(join(dir, FIXTURE_FILES.stack)),
      readGolden(join(dir, FIXTURE_FILES.golden)),
      readFile(join(dir, FIXTURE_FILES.csv), 'utf8'),
    ]);
    return {
      input: { score: new Float64Array(own(score)), dims: 2, stack: new Uint16Array(own(stack)), golden, groupHistogramsCsv: csv },
      from: `fixture ${dir}`,
    };
  }
  if (values.bundle === undefined || values.golden === undefined) throw new Error(`Give --bundle and --golden, or --fixture.\n${USAGE}`);
  const source = await openFsBundle(values.bundle);
  const [points, golden, csv] = await Promise.all([
    readPoints(source),
    readGolden(values.golden),
    values['group-csv'] === undefined ? undefined : readFile(values['group-csv'], 'utf8'),
  ]);
  return {
    input: { score: points.score, dims: points.dims, stack: points.stack, golden, groupHistogramsCsv: csv },
    from: `bundle ${values.bundle} (${points.manifest.dataset.id}), golden ${values.golden}`,
  };
}

/**
 * Runs the harness.
 *
 * @param args - The arguments after `--`.
 * @param log - Where the report goes.
 * @param run - The cases to run; tests replace it.
 * @returns The exit code: 0 all passed, 1 a case failed, 2 the inputs are wrong, 3 the harness crashed.
 */
export async function main(args: string[], log: (line: string) => void = console.log, run = runGoldenCases): Promise<number> {
  let read;
  try {
    read = await readInputs(args);
  } catch (error) {
    log(`validate: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  log(`Validating ${read.from}`);
  const started = performance.now();
  let results;
  try {
    results = run(read.input);
  } catch (error) {
    // A bundle that is not the golden file's dataset: the inputs are wrong, no case was run.
    if (error instanceof DatasetMismatchError) {
      log(`validate: ${error.message}`);
      return 2;
    }
    // Anything else is a bug in the harness or the engine, not a fidelity failure.
    log(`validate: the harness crashed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    return 3;
  }
  log(formatReport(results));
  log(`(${((performance.now() - started) / 1000).toFixed(1)} s)`);
  return allPassed(results) ? 0 : 1;
}

/** Reads a golden file, gzipped (`.gz`) or not. */
async function readGolden(path: string): Promise<GoldenFile> {
  const bytes = await readFile(path);
  const text = path.endsWith('.gz') ? gunzipSync(bytes).toString('utf8') : bytes.toString('utf8');
  return JSON.parse(text) as GoldenFile;
}

/** A file's bytes in an ArrayBuffer of their own (a Buffer may share Node's pool). */
function own(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
