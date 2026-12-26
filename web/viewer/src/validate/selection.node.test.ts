/**
 * Tests for `validate --selection` (U2): the comparison with `average_selection.m`'s output, and the
 * command line on the committed fixture bundle.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (U2, while the client is away):
 * with `SSE_EXAMPLE_DATA`, the whole command against MATLAB's own numbers for the five index sets of
 * `golden_exp1.json`, which MATLAB averaged by the Explorer's rule (reference = medoid of `SCORE(:,1:2)`,
 * then `shapemean`). Each set is written as the Explorer's CSV, and its golden reference and mean in
 * `average_selection.m`'s format. Only `average_selection.m` itself is not exercised.
 * Updated 2026-12-26 by Claude (Opus 5.5, claude-opus-5-5), working as C (week 9): Experiment 3 against
 * `exp3_reference.py`, five selections.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { selectionCsv } from '../explorer/export';
import type { SelectionAverage } from '../explorer/selection-average';
import { main } from './cli.node';
import { selectionCases, type MatlabSelection } from './selection.node';

const mean = { re: Float64Array.of(1, 2), im: Float64Array.of(0, -1) };
const average: SelectionAverage = { n: 2, reference: 4, referenceOutline: mean, mean, runnerUpGap: 0.5 };
const dataset = { id: 'd', revision: '1' };
const ours = { csvDataset: dataset, bundleDataset: dataset, indices: Uint32Array.of(3, 4), average };
const matlab = (change: Partial<MatlabSelection> = {}): MatlabSelection => ({
  format: 'sse-matlab-selection',
  format_version: 1,
  n: 2,
  indices: [4, 5],
  reference_index: 5,
  mean: { re: [1, 2], im: [0, -1] },
  ...change,
});
const status = (results: { name: string; status: string }[]) => Object.fromEntries(results.map((r) => [r.name, r.status]));

describe('selectionCases', () => {
  it('passes when MATLAB agrees', () => {
    expect(Object.values(status(selectionCases(ours, matlab())))).toEqual(['pass', 'pass', 'pass', 'pass']);
  });

  it('fails each disagreement on its own case', () => {
    expect(status(selectionCases(ours, matlab({ indices: [4, 6] })))['selection.indices']).toBe('fail');
    expect(status(selectionCases(ours, matlab({ reference_index: 4 })))['selection.reference']).toBe('fail');
    expect(status(selectionCases(ours, matlab({ mean: { re: [1, 2.001], im: [0, -1] } })))['selection.mean']).toBe('fail');
    expect(status(selectionCases({ ...ours, csvDataset: null }, matlab()))['selection.dataset']).toBe('fail');
  });

  it('reads a one-shape selection, which MATLAB writes as a number', () => {
    const one = { ...ours, indices: Uint32Array.of(4) };
    expect(status(selectionCases(one, matlab({ indices: 5 })))['selection.indices']).toBe('pass');
  });
});

describe('npm run validate -- --selection', () => {
  const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset');
  let dir = '';
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('exit 1 for a wrong MATLAB reference, 2 for missing options or another dataset', async () => {
    dir = await mkdtemp(join(tmpdir(), 'sse-selection-'));
    const csv = join(dir, 's.csv');
    const ctx = { dataset: { id: 'sse-experiment-1-subset', revision: '1', title: 't' }, filters: 'none', hidden: 0 };
    await writeFile(csv, selectionCsv(Uint32Array.of(0, 1, 2), { stack: new Uint16Array(132) }, ctx));
    const json = join(dir, 'm.json');
    await writeFile(json, JSON.stringify(matlab({ indices: [1, 2, 3], reference_index: 999 })));
    const log: string[] = [];
    expect(await main(['--bundle', FIXTURE, '--selection', csv, '--matlab', json], (l) => log.push(l))).toBe(1);
    expect(log.join('\n')).toMatch(/FAIL\s+selection\.reference/);
    expect(await main(['--selection', csv], () => undefined)).toBe(2);
    await writeFile(csv, selectionCsv(Uint32Array.of(0), { stack: new Uint16Array(132) }, { ...ctx, dataset: { ...ctx.dataset, id: 'other' } }));
    expect(await main(['--bundle', FIXTURE, '--selection', csv, '--matlab', json], () => undefined)).toBe(2);
  });
});

const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);

interface GoldenSet {
  name: string;
  indices: number[];
  reference_index: number;
  mean: { re: number[]; im: number[] };
}

describe.skipIf(!haveData)('npm run validate -- --selection, against MATLAB (golden_exp1.json)', () => {
  let dir = '';
  afterAll(() => rm(dir, { recursive: true, force: true }));
  const sets = haveData ? (JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } }).index_sets.sets : [];

  it('passes every case on all five golden index sets', { timeout: 60_000 }, async () => {
    expect(sets.map((s) => s.name)).toEqual(['first_50', 'stack_1', 'random_500_seed_42', 'siKif1C_stacks_1_45', 'all']);
    dir = await mkdtemp(join(tmpdir(), 'sse-selection-golden-'));
    for (const set of sets) {
      const csv = join(dir, `${set.name}.csv`);
      const json = join(dir, `${set.name}.json`);
      // The Explorer saves ascending indices; MATLAB's mean doesn't depend on the order.
      const indices = [...set.indices].sort((a, b) => a - b);
      const ctx = { dataset: { id: 'sse-experiment-1', revision: '1', title: 't' }, filters: 'none', hidden: 0 };
      await writeFile(csv, selectionCsv(Uint32Array.from(indices, (i) => i - 1), { stack: new Uint16Array(7845) }, ctx));
      await writeFile(json, JSON.stringify(matlab({ n: indices.length, indices, reference_index: set.reference_index, mean: set.mean })));
      const log: string[] = [];
      const code = await main(['--bundle', BUNDLE, '--selection', csv, '--matlab', json], (l) => log.push(l));
      expect(code, `${set.name}:\n${log.join('\n')}`).toBe(0);
      expect(log.join('\n')).toMatch(/4 passed, 0 failed, 0 skipped/);
    }
  });
});

// Week 9 (C): Experiment 3 against the numpy port of `average_selection.m`
// (`web/converter/scripts/exp3_reference.py`), which reads the .mat files with the converter's
// readers and writes a selection CSV and a JSON in `average_selection.m`'s format for each of five
// selections into `golden/exp3_reference/`. It proves that the viewer and the port agree on
// Experiment 3; the port matches MATLAB on Experiment 1 only. Added 2026-12-26 by Claude (Opus 5.5,
// claude-opus-5-5), working as C.
// The script writes both sides of `selection.indices` and `selection.dataset`, so those only confirm the
// files were paired correctly; the evidence is `selection.reference` and `selection.mean`, whose
// difference includes the bundle's Float32 rounding. If `selection.reference` fails on another machine,
// look first at the medoid's runner-up gap: the smallest, relative to the distance sum, is stacks 58-67's
// (9.2e-7; validate prints it absolute, in SCORE units, so chunk_36's 1.2e-7 is a relative 7.2e-4).
// Names listed, not read from the folder (B's and A's reviews of #137).
const EXP3 = DATA === undefined ? '' : join(DATA, 'bundles', 'exp3');
const EXP3_REF = DATA === undefined ? '' : join(DATA, 'golden', 'exp3_reference');
const EXP3_SETS = ['all', 'stacks_58_67', 'random_500_seed_42', 'track_244', 'chunk_36'];
const haveExp3 = DATA !== undefined && existsSync(join(EXP3, 'manifest.json')) && existsSync(join(EXP3_REF, 'all.json'));

describe.skipIf(!haveExp3)('npm run validate -- --selection, Experiment 3 against exp3_reference.py', () => {
  it('has the five selections', () => {
    for (const name of EXP3_SETS) {
      expect(existsSync(join(EXP3_REF, `${name}.csv`)), `${name}.csv`).toBe(true);
      expect(existsSync(join(EXP3_REF, `${name}.json`)), `${name}.json`).toBe(true);
    }
  });

  it.each(EXP3_SETS)('passes every case on %s', { timeout: 120_000 }, async (name) => {
    const log: string[] = [];
    const args = ['--bundle', EXP3, '--selection', join(EXP3_REF, `${name}.csv`), '--matlab', join(EXP3_REF, `${name}.json`)];
    const code = await main(args, (l) => log.push(l));
    expect(code, `${name}:\n${log.join('\n')}`).toBe(0);
    expect(log.join('\n')).toMatch(/4 passed, 0 failed, 0 skipped/);
  });
});
