/**
 * Tests for the index-set, group and FFT cases (ticket E7, week 5).
 *
 * - **Committed fixture (CI):** the three small index sets pass the gate through E5's reducer, and the
 *   three FFT cases pass; the two large sets and both groups are skipped, by name.
 * - Without outlines, the two FFT cases that need none still run.
 * - Damage: a mean off by more than the gate, a NaN in a mean, a golden mean or FFT section missing, a
 *   group this viewer doesn't have, and FFT inputs or stored fields changed, each fail the case that
 *   should catch them and no other.
 * - **With `SSE_EXAMPLE_DATA`:** every case on the Experiment 1 bundle, nothing skipped.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E7, week 5).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readOutlineLayout } from '../data/outline-cache';
import { readOutline, SHAPEMEAN_CHUNK_TASK, shapeMeanChunk } from '../engine/stream-mean';
import { inProcessPool } from '../workers/in-process-worker';
import type { WorkerPool } from '../workers/pool';
import { AVERAGE_TOLERANCE, perSetAverager, type Averager } from './averages';
import type { CaseResult, GoldenFile, ValidationInput } from './cases';
import { fixtureOutlines } from './cli.node';
import { FFT_TOLERANCE, runGoldenAverageCases, type GoldenAverageOptions } from './golden-averages';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

const pools: WorkerPool[] = [];
const pool = (): WorkerPool => {
  const p = inProcessPool({ [SHAPEMEAN_CHUNK_TASK]: shapeMeanChunk });
  pools.push(p);
  return p;
};
afterAll(() => pools.forEach((p) => p.terminate()));

/** The fixture's inputs, a fresh copy (tests damage it). */
function fixture(): ValidationInput {
  return {
    score: new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64')))),
    dims: 2,
    stack: new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16')))),
    golden: JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as GoldenFile,
  };
}

/** The fixture's outlines and an averager on them, as `cli.node.ts` builds them. */
async function fixtureOptions(): Promise<GoldenAverageOptions> {
  const o = (await fixtureOutlines(FIXTURE, 7845))!;
  return {
    average: perSetAverager(pool(), o.source, o.layout),
    outline: (shape, signal) => readOutline(o.source, o.layout, shape, signal),
    available: o.available,
    missingReason: 'not in the fixture',
  };
}

const byName = (results: CaseResult[]): Record<string, CaseResult> => Object.fromEntries(results.map((r) => [r.name, r]));
const failed = (results: CaseResult[]): string[] => results.filter((r) => r.status === 'fail').map((r) => r.name);

const NAMES = [
  'averages.index_set.first_50',
  'averages.index_set.stack_1',
  'averages.index_set.random_500_seed_42',
  'averages.index_set.siKif1C_stacks_1_45',
  'averages.index_set.all',
  'averages.group.siKif1C',
  'averages.group.siControl',
  'fft.from_coords',
  'fft.from_outlines',
  'fft.matlab_stored',
];
const SMALL_SETS = NAMES.slice(0, 3);
const FFT = NAMES.slice(7);

describe('runGoldenAverageCases on the committed fixture', async () => {
  const options = await fixtureOptions();

  it('passes the three small index sets and the FFT cases, and names what it skips', async () => {
    const results = await runGoldenAverageCases(fixture(), options);
    expect(results.map((r) => r.name)).toEqual(NAMES);
    const r = byName(results);
    for (const name of [...SMALL_SETS, 'fft.from_outlines']) {
      expect(r[name].status, name).toBe('pass');
      expect(r[name].tolerance, name).toBe(AVERAGE_TOLERANCE);
      expect(r[name].maxError!, name).toBeGreaterThan(0); // Float32 outlines: never exact
      expect(r[name].maxError!, name).toBeLessThan(1e-7); // measured: 9.4e-9 at worst
    }
    for (const name of ['fft.from_coords', 'fft.matlab_stored']) {
      expect(r[name].status, name).toBe('pass');
      expect(r[name].tolerance, name).toBe(FFT_TOLERANCE);
      expect(r[name].maxError!, name).toBeLessThan(1e-14); // measured: 1.8e-15
    }
    for (const name of NAMES.slice(3, 7)) {
      expect(r[name].status, name).toBe('skip');
      expect(r[name].detail, name).toContain('not in the fixture');
    }
    expect(new Set(results.map((x) => x.kind))).toEqual(new Set(['averages', 'fft']));
  });

  it('asks the averager once, for every set it can check (so a one-pass averager shares the reads)', async () => {
    const calls: number[][] = [];
    const counting: Averager = async (sets, signal) => {
      calls.push(sets.map((s) => s.indices.length));
      return options.average!(sets, signal);
    };
    await runGoldenAverageCases(fixture(), { ...options, average: counting });
    expect(calls).toEqual([[50, 68, 500]]);
  });

  it('without outlines, skips the averages and fft.from_outlines, and still runs the Float64 FFT cases', async () => {
    const r = byName(await runGoldenAverageCases(fixture(), { missingReason: 'no outlines' }));
    for (const name of [...NAMES.slice(0, 7), 'fft.from_outlines']) {
      expect(r[name].status, name).toBe('skip');
      expect(r[name].detail, name).toContain('no outlines');
    }
    expect(r['fft.from_coords'].status).toBe('pass');
    expect(r['fft.matlab_stored'].status).toBe('pass');
  });

  it('skips fft.matlab_stored when the .mat file has no stored fields, without crashing (C\'s review)', async () => {
    const input = fixture();
    input.golden.fft!.stored_fields_in_file = false;
    for (const shape of input.golden.fft!.shapes) {
      shape.stored_sum_curve = [];
      shape.stored_fft_conj = [];
      shape.stored_fft_flip = [];
    }
    const r = byName(await runGoldenAverageCases(input, options));
    expect(r['fft.matlab_stored'].status).toBe('skip');
    expect(r['fft.matlab_stored'].detail).toContain('no stored FFT fields');
    expect(r['fft.from_coords'].status).toBe('pass');
    expect(r['fft.from_outlines'].status).toBe('pass');
  });

  it('fails a group whose stacks differ from the golden file\'s, and says why (C\'s review)', async () => {
    const input = fixture();
    const groups = [
      { name: 'siKif1C', stacks: Array.from({ length: 44 }, (_, k) => k + 1) },
      { name: 'siControl', stacks: Array.from({ length: 43 }, (_, k) => k + 46) },
    ];
    const results = await runGoldenAverageCases({ ...input, groups }, options);
    expect(failed(results)).toEqual(['averages.group.siKif1C']);
    expect(byName(results)['averages.group.siKif1C'].detail).toBe("stacks differ from the golden file's: ours 1-44, golden 1-45");
    expect(byName(results)['averages.group.siControl'].detail).toContain('2836 shapes (golden 2836)');
  });

  it('fails the case that should catch each kind of damage, and no other', async () => {
    const exact = options.average!;
    const scaleSet =
      (size: number, f: (v: number, k: number) => number): Averager =>
      async (sets, signal) =>
        (await exact(sets, signal)).map((m, i) => (sets[i].indices.length === size ? { re: m.re.map(f), im: m.im } : m));
    const damage: [string, (input: ValidationInput) => void, GoldenAverageOptions, string[]][] = [
      ['a mean off by 1e-4 (first_50)', () => {}, { average: scaleSet(50, (v) => v * (1 + 1e-4)) }, ['averages.index_set.first_50']],
      ['a NaN in a mean (stack_1)', () => {}, { average: scaleSet(68, (v, k) => (k === 100 ? NaN : v)) }, ['averages.index_set.stack_1']],
      ['a golden mean missing', (i) => delete i.golden.index_sets.sets[2].mean, {}, ['averages.index_set.random_500_seed_42']],
      ['a group this viewer does not have', (i) => void (i.golden.groups.groups[1].name = 'siOther'), {}, ['averages.group.siOther']],
      ['no fft section', (i) => delete i.golden.fft, {}, FFT],
      ['an fft section with no shapes', (i) => void (i.golden.fft!.shapes = []), {}, FFT],
      ['coords_comp changed by 1e-9 (relative)', (i) => void (i.golden.fft!.shapes[3].coords_comp.re[7] *= 1 + 1e-9), {}, ['fft.from_coords']],
      ['a computed fft_flip off by 1e-4', (i) => void (i.golden.fft!.shapes[0].computed_fft_flip.im[5] += 1e-4 * 60), {}, FFT],
      ['a stored sum_curve off by 1e-9', (i) => void (i.golden.fft!.shapes[9].stored_sum_curve = (i.golden.fft!.shapes[9].stored_sum_curve as number) * (1 + 1e-9)), {}, ['fft.matlab_stored']],
    ];
    for (const [what, change, extra, expected] of damage) {
      const input = fixture();
      change(input);
      const results = await runGoldenAverageCases(input, { ...options, ...extra });
      expect(failed(results), what).toEqual(expected);
      for (const name of expected) expect(byName(results)[name].maxError, what).toBeGreaterThan(byName(results)[name].tolerance);
    }
  });
});

describe.skipIf(!haveData)('runGoldenAverageCases on the Experiment 1 bundle', () => {
  it('passes every index set, group and FFT case, nothing skipped', async () => {
    const source = await openFsBundle(BUNDLE);
    const points = await readPoints(source);
    const layout = await readOutlineLayout(source, points.manifest);
    const input: ValidationInput = { score: points.score, dims: points.dims, stack: points.stack, golden: JSON.parse(readFileSync(GOLDEN, 'utf8')) as GoldenFile };
    const results = await runGoldenAverageCases(input, {
      average: perSetAverager(pool(), source, layout),
      outline: (shape, signal) => readOutline(source, layout, shape, signal),
    });
    expect(results.map((r) => r.name)).toEqual(NAMES);
    for (const r of results) {
      expect(r.status, r.name).toBe('pass');
      expect(r.maxError!, r.name).toBeLessThan(r.tolerance / 100); // measured: 9.4e-9 and 1.8e-15 at worst
    }
  }, 120_000);
});
