/**
 * Tests for the slicer average cases (ticket E7, week 5).
 *
 * - **Committed fixture (CI):** `golden-exp1/slicer_outlines.f32` holds the strips and squares of 64
 *   shapes or fewer: y1 and nine squares are averaged through E5's reducer and pass the gate; the rest
 *   are skipped by name.
 * - The averager: the same numbers as one running `ShapeMeanAccumulator` (to rounding), bit-identical
 *   whatever the pool's size or window, and an empty set is empty without a read.
 * - Damage: a mean off by more than the gate, an empty square given a mean, and a golden file missing
 *   a slice all fail.
 * - **With `SSE_EXAMPLE_DATA`:** every strip and square of the Experiment 1 bundle, nothing skipped.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7, week 5).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import type { DataSource } from '../data/source';
import { readOutlineLayout, type OutlineLayout } from '../data/outline-cache';
import { ShapeMeanAccumulator } from '../engine/bam';
import type { ComplexArray } from '../engine/complex';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { readOutline } from '../engine/stream-mean';
import { inProcessPool } from '../workers/in-process-worker';
import type { WorkerPool } from '../workers/pool';
import { AVERAGE_TOLERANCE, onePassAverager, perSetAverager, runSlicerAverageCases, type Averager, type AverageSet } from './averages';
import type { CaseResult, GoldenFile, ValidationInput } from './cases';
import { fixtureOutlines } from './cli.node';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

const pools: WorkerPool[] = [];
const pool = (size = 1): WorkerPool => {
  const p = inProcessPool(ENGINE_TASKS, size);
  pools.push(p);
  return p;
};
afterAll(() => pools.forEach((p) => p.terminate()));

/** The fixture's inputs, a fresh copy. */
function fixture(): ValidationInput {
  return {
    score: new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64')))),
    dims: 2,
    stack: new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16')))),
    golden: JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as GoldenFile,
  };
}

/** The fixture's outlines, as `cli.node.ts` lays them out (both outline files). */
async function outlines(): Promise<{ source: DataSource; layout: OutlineLayout; have: (shape: number) => boolean }> {
  const o = (await fixtureOutlines(FIXTURE, 7845))!;
  return { source: o.source, layout: o.layout, have: o.available! };
}

const byName = (results: CaseResult[]): Record<string, CaseResult> => Object.fromEntries(results.map((r) => [r.name, r]));

describe('runSlicerAverageCases on the committed fixture', async () => {
  const { source, layout, have: available } = await outlines();

  it('passes y1 and the nine small squares, and names the slices it skips', async () => {
    const results = byName(await runSlicerAverageCases(fixture(), perSetAverager(pool(), source, layout), { available, missingReason: 'not in the fixture' }));
    expect(Object.keys(results)).toEqual([
      'averages.slicer.x',
      'averages.slicer.x.display',
      'averages.slicer.y',
      'averages.slicer.y.display',
      'averages.slicer.squares',
      'averages.slicer.squares.display',
    ]);
    expect(results['averages.slicer.x'].status).toBe('skip');
    expect(results['averages.slicer.x'].detail).toContain('skipped (not in the fixture): x1 x2 x3 x4 x5');
    for (const name of ['y', 'y.display', 'squares', 'squares.display']) {
      const r = results[`averages.slicer.${name}`];
      expect(r.status, name).toBe('pass');
      expect(r.maxError!, name).toBeLessThan(AVERAGE_TOLERANCE);
      expect(r.maxError!, name).toBeGreaterThan(0); // Float32 outlines: never exact
    }
    expect(results['averages.slicer.y'].detail).toContain('1 of 5 checked');
    expect(results['averages.slicer.squares'].detail).toContain('9 of 25 checked');
    // The two empty squares are among the nine, and pass as empty.
    expect(results['averages.slicer.squares'].detail).not.toMatch(/sq\(1,1\)|sq\(1,5\)/);
  });

  it('fails a mean outside the gate, and reports where', async () => {
    const exact = perSetAverager(pool(), source, layout);
    const off: Averager = async (sets, signal) => {
      const means = await exact(sets, signal);
      return means.map((m, i) => (sets[i].indices.length === 47 ? { re: m.re.map((v) => v * (1 + 1e-4)), im: m.im } : m)); // y1 has 47 shapes
    };
    const results = byName(await runSlicerAverageCases(fixture(), off, { available }));
    expect(results['averages.slicer.y'].status).toBe('fail');
    expect(results['averages.slicer.y'].detail).toContain('worst y1');
    expect(results['averages.slicer.squares'].status).toBe('pass');
  });

  it('fails a mean with a NaN in it, and reports where (A\'s review of #80)', async () => {
    const exact = perSetAverager(pool(), source, layout);
    const broken: Averager = async (sets, signal) =>
      (await exact(sets, signal)).map((m, i) => {
        if (sets[i].indices.length !== 47) return m; // y1
        const re = Float64Array.from(m.re);
        re[100] = NaN;
        return { re, im: m.im };
      });
    const results = byName(await runSlicerAverageCases(fixture(), broken, { available }));
    for (const name of ['y', 'y.display']) {
      expect(results[`averages.slicer.${name}`].status, name).toBe('fail');
      expect(results[`averages.slicer.${name}`].maxError, name).toBe(Infinity);
      expect(results[`averages.slicer.${name}`].detail, name).toContain('worst y1');
    }
    expect(results['averages.slicer.squares'].status).toBe('pass');
  });

  it('fails an empty square that gets a mean', async () => {
    const exact = perSetAverager(pool(), source, layout);
    const filled: Averager = async (sets, signal) =>
      (await exact(sets, signal)).map((m, i) => (sets[i].indices.length === 0 ? { re: new Float64Array(512), im: new Float64Array(512) } : m));
    const results = byName(await runSlicerAverageCases(fixture(), filled, { available }));
    expect(results['averages.slicer.squares'].status).toBe('fail');
    expect(results['averages.slicer.squares'].maxError).toBe(Infinity);
    expect(results['averages.slicer.squares.display'].status).toBe('fail');
  });

  it('fails when the golden file lacks a slice', async () => {
    const input = fixture();
    input.golden.slicer.y.slices.pop();
    const results = byName(await runSlicerAverageCases(input, perSetAverager(pool(), source, layout), { available }));
    expect(results['averages.slicer.y'].status).toBe('fail');
    expect(results['averages.slicer.y'].detail).toMatch(/^1 slices or squares missing/);
  });
});

describe('perSetAverager', async () => {
  const { source, layout, have } = await outlines();
  const shapes = Array.from({ length: 7845 }, (_, i) => i).filter(have);
  const sets: AverageSet[] = [
    { reference: shapes[3], indices: shapes.slice(0, 40) },
    { reference: -1, indices: [] },
    { reference: shapes[100], indices: [shapes[100], shapes[7], shapes[7], shapes[120]] }, // repeats count twice, as in MATLAB
    { reference: shapes[0], indices: shapes },
  ];

  /** One running sum, shape by shape: MATLAB's `shapemean`. */
  async function direct(set: AverageSet): Promise<ComplexArray> {
    if (set.indices.length === 0) return { re: new Float64Array(0), im: new Float64Array(0) };
    const acc = new ShapeMeanAccumulator(await readOutline(source, layout, set.reference));
    for (let k = 0; k < set.indices.length; k++) acc.add(await readOutline(source, layout, set.indices[k]));
    return acc.mean();
  }

  it('gives the running-sum mean, to rounding, and an empty mean for an empty set', async () => {
    const got = await perSetAverager(pool(), source, layout)(sets);
    expect(got).toHaveLength(sets.length);
    expect(got[1].re).toHaveLength(0);
    for (const [k, set] of sets.entries()) {
      const want = await direct(set);
      expect(got[k].re.length).toBe(want.re.length);
      let scale = 0;
      let err = 0;
      for (let j = 0; j < want.re.length; j++) {
        scale = Math.max(scale, Math.abs(want.re[j]), Math.abs(want.im[j]));
        err = Math.max(err, Math.abs(got[k].re[j] - want.re[j]), Math.abs(got[k].im[j] - want.im[j]));
      }
      expect(err / Math.max(scale, 1)).toBeLessThan(1e-13);
    }
  });

  it('is bit-identical whatever the pool size, window or read rule', async () => {
    const base = await perSetAverager(pool(1), source, layout)(sets);
    for (const [size, options] of [
      [3, { window: 1 }],
      [2, { wholeChunkPer1024: 0 }],
      [4, { wholeChunkPer1024: Infinity, window: 6 }],
    ] as const) {
      const other = await perSetAverager(pool(size), source, layout, options)(sets);
      other.forEach((m, k) => {
        expect(Array.from(m.re)).toEqual(Array.from(base[k].re));
        expect(Array.from(m.im)).toEqual(Array.from(base[k].im));
      });
    }
  });

  it('rejects with the signal\'s reason when cancelled', async () => {
    const controller = new AbortController();
    controller.abort(new Error('stop'));
    await expect(perSetAverager(pool(), source, layout)(sets, controller.signal)).rejects.toThrow('stop');
  });
});

describe.skipIf(!haveData)('runSlicerAverageCases on the Experiment 1 bundle (SSE_EXAMPLE_DATA)', () => {
  it('passes every strip and square, nothing skipped', async () => {
    const source = await openFsBundle(BUNDLE);
    const points = await readPoints(source);
    const layout = await readOutlineLayout(source, points.manifest);
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as GoldenFile;
    const results = await runSlicerAverageCases({ score: points.score, dims: points.dims, stack: points.stack, golden }, perSetAverager(pool(), source, layout));
    for (const r of results) {
      expect(r.status, `${r.name}: ${r.detail}`).toBe('pass');
      expect(r.detail).not.toContain('skipped');
    }
  }, 60_000);

  it('the committed slicer_outlines.f32 still equals the bundle\'s outlines, byte for byte (A\'s review of #80)', async () => {
    const source = await openFsBundle(BUNDLE);
    const points = await readPoints(source);
    const layout = await readOutlineLayout(source, points.manifest);
    const list = JSON.parse(readFileSync(join(FIXTURE, 'slicer_outlines.json'), 'utf8')) as { points_per_outline: number; shapes: number[] };
    const committed = new Uint8Array(own(readFileSync(join(FIXTURE, 'slicer_outlines.f32'))));
    const slotBytes = 2 * list.points_per_outline * 4;
    expect(list.points_per_outline).toBe(layout.pointsPerOutline);
    expect(committed.byteLength).toBe(list.shapes.length * slotBytes);
    let differing = 0;
    for (const [k, shape] of list.shapes.entries()) {
      const start = layout.slotOf[shape] * slotBytes;
      const stored = new Uint8Array(await source.readRange(layout.chunks[layout.chunkOf[shape]].path, start, start + slotBytes));
      const ours = committed.subarray(k * slotBytes, (k + 1) * slotBytes);
      if (!stored.every((byte, i) => byte === ours[i])) differing++;
    }
    expect(differing, 'outlines that differ from the bundle: rerun make_golden_fixture.py').toBe(0);
  });
});

// Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B, after #82 (E5's one-pass means).
describe('onePassAverager', async () => {
  const { source, layout, have } = await outlines();
  const shapes = Array.from({ length: 2000 }, (_, i) => i).filter(have);

  it('gives the same bits as perSetAverager, with empty sets, repeats and a shared reference', async () => {
    const sets: AverageSet[] = [
      { reference: shapes[0], indices: shapes.slice(0, 40) },
      { reference: shapes[5], indices: [] },
      { reference: shapes[0], indices: shapes.filter((_, k) => k % 3 === 0) },
      { reference: shapes[9], indices: [shapes[7], shapes[7], shapes[2]] },
    ];
    const one = await onePassAverager(pool(2), source, layout)(sets);
    const each = await perSetAverager(pool(), source, layout)(sets);
    expect(one.map((m) => m.re.length)).toEqual(each.map((m) => m.re.length));
    expect(one[1].re.length).toBe(0);
    one.forEach((m, k) => {
      expect(Array.from(m.re), `set ${k} re`).toEqual(Array.from(each[k].re));
      expect(Array.from(m.im), `set ${k} im`).toEqual(Array.from(each[k].im));
    });
  });

  it('passes the slicer cases as perSetAverager does', async () => {
    const results = byName(await runSlicerAverageCases(fixture(), onePassAverager(pool(), source, layout), { available: have, missingReason: 'not in the fixture' }));
    for (const name of ['y', 'y.display', 'squares', 'squares.display']) expect(results[`averages.slicer.${name}`].status, name).toBe('pass');
  });

  it('reads nothing for no sets, or only empty ones', async () => {
    expect(await onePassAverager(pool(), source, layout)([])).toEqual([]);
    const [empty] = await onePassAverager(pool(), source, layout)([{ reference: -1, indices: [] }]);
    expect(empty.re.length).toBe(0);
  });
});
