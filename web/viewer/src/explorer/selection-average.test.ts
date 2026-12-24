/**
 * Tests for the Explorer's average and overlay (U2), on the committed fixture bundle (132 shapes),
 * with an in-process engine pool. They compare with the plain, one-thread `shapemean` and `medoid`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { OutlineCache, readOutlineLayout } from '../data/outline-cache';
import { applyAlignment, bam, bamFields, shapemean } from '../engine/bam';
import type { ComplexArray } from '../engine/complex';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { gatherXY, medoid } from '../engine/medoid';
import { readOutline, sampleIndices } from '../engine/stream-mean';
import { inProcessPool } from '../workers/in-process-worker';
import { averageSelection, overlayOutlines, type AverageProgress } from './selection-average';

const BUNDLE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset');
const source = await openFsBundle(BUNDLE);
const points = await readPoints(source);
const layout = await readOutlineLayout(source, points.manifest);
const pool = inProcessPool(ENGINE_TASKS, 2);
const inputs = { pool, source, layout, score: points.score, dims: points.dims };
afterAll(() => pool.terminate());

const outlines = new Map<number, ComplexArray>();
for (let i = 0; i < points.n; i++) outlines.set(i, await readOutline(source, layout, i));

const maxDiff = (a: ComplexArray, b: ComplexArray): number => {
  let m = 0;
  for (let k = 0; k < a.re.length; k++) m = Math.max(m, Math.abs(a.re[k] - b.re[k]), Math.abs(a.im[k] - b.im[k]));
  return m;
};

describe('averageSelection', () => {
  const indices = Uint32Array.from({ length: 40 }, (_, k) => 3 * k + 1);

  it('takes the medoid of SCORE(:,1:2) as the reference, and shapemean aligned to it', async () => {
    const steps: AverageProgress['step'][] = [];
    const got = await averageSelection(inputs, indices, { onProgress: (p) => steps.push(p.step) });
    const { x, y } = gatherXY(points.score, points.dims, indices);
    const expected = medoid(x, y);
    expect(got.reference).toBe(indices[expected.position]);
    expect(got.runnerUpGap).toBe(expected.runnerUpGap);
    expect(got.n).toBe(40);
    expect(got.medoidSampled).toBeUndefined();
    const plain = shapemean((i) => outlines.get(i)!, indices, got.reference);
    expect(maxDiff(got.mean, plain)).toBeLessThan(1e-12);
    expect(maxDiff(got.referenceOutline, outlines.get(got.reference)!)).toBe(0);
    expect(steps[0]).toBe('medoid');
    expect(steps.at(-1)).toBe('average');
  });

  it('one shape is its own reference; its average is itself, started one point later', async () => {
    const got = await averageSelection(inputs, Uint32Array.of(17));
    expect(got.reference).toBe(17);
    // BAM aligns a shape to itself with R = 511, not 0 (fft_flip reverses the samples), so MATLAB's
    // average of one shape is the same outline cycled by one point: (2:512, 1).
    expect(maxDiff(got.mean, shapemean((i) => outlines.get(i)!, [17], 17))).toBeLessThan(1e-12);
    const own = outlines.get(17)!;
    const cycled = { re: Float64Array.from({ length: 512 }, (_, k) => own.re[(k + 511) % 512]), im: Float64Array.from({ length: 512 }, (_, k) => own.im[(k + 511) % 512]) };
    expect(maxDiff(got.mean, cycled)).toBeLessThan(1e-6);
  });

  it('above the exact limit, the medoid is found over a fixed-seed sample, and the average stays exact', async () => {
    const all = Uint32Array.from({ length: points.n }, (_, k) => k);
    const got = await averageSelection(inputs, all, { medoidMax: 50 });
    expect(got.medoidSampled).toEqual({ count: 50, of: 132, seed: 1 });
    const sample = sampleIndices(all, 50, 1);
    const { x, y } = gatherXY(points.score, points.dims, sample);
    expect(got.reference).toBe(sample[medoid(x, y).position]);
    expect(got.n).toBe(132);
    const again = await averageSelection(inputs, all, { medoidMax: 50 });
    expect(again.reference).toBe(got.reference);
  });

  it('rejects an empty selection, and a cancelled run rejects with AbortError', async () => {
    await expect(averageSelection(inputs, new Uint32Array(0))).rejects.toThrow(RangeError);
    const controller = new AbortController();
    const run = averageSelection(inputs, indices, { signal: controller.signal });
    controller.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('overlayOutlines', () => {
  const cache = new OutlineCache(source, layout);

  it('aligns each outline to the reference as shapemean does', async () => {
    const indices = Uint32Array.of(2, 5, 9, 40);
    const reference = outlines.get(5)!;
    const got = await overlayOutlines(cache, reference, indices);
    expect(got.sampled).toBeUndefined();
    expect(Array.from(got.shapes)).toEqual([2, 5, 9, 40]);
    const ref = bamFields(reference);
    for (let k = 0; k < indices.length; k++) {
      const own = outlines.get(indices[k])!;
      const f = bamFields(own);
      expect(maxDiff(got.outlines[k], applyAlignment(own, bam(f.sum, ref.sum, f.fftConj, ref.fftFlip)))).toBe(0);
    }
  });

  it('draws a fixed-seed sample above the cap, and says so', async () => {
    const all = Uint32Array.from({ length: points.n }, (_, k) => k);
    const got = await overlayOutlines(cache, outlines.get(0)!, all, { max: 30 });
    expect(got.sampled).toEqual({ count: 30, of: 132, seed: 1 });
    expect(Array.from(got.shapes)).toEqual(Array.from(sampleIndices(all, 30, 1)));
    expect(got.outlines).toHaveLength(30);
  });
});
