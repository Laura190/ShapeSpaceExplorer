/**
 * Tests for `validate --selection` (U2): the comparison with `average_selection.m`'s output, and the
 * command line on the committed fixture bundle.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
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
