/**
 * Tests for the Space Slicer's strips (ticket U3).
 *
 * - With a stand-in averager: one call for every slice of both axes (one pass), empty slices empty and
 *   not averaged, progress passed through, the display stage placed at each slice's centre.
 * - **With the example data:** every x and y strip of Experiment 1 at 5 × 5, through the view's own code
 *   path (`slicerLayout`, `computeStrips`, E7's `onePassAverager`), equals the golden `display` within
 *   the plan's 1e-5 (skipped without the data).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readPoints } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readOutlineLayout, type OutlineManifest } from '../data/outline-cache';
import { complexArray, type ComplexArray } from '../engine/complex';
import { slicerDisplay } from '../engine/display';
import { SHAPEMEAN_CHUNK_TASK, shapeMeanChunk } from '../engine/stream-mean';
import { AVERAGE_TOLERANCE, onePassAverager, type AverageSet, type Averager } from '../validate/averages';
import { relErr, type GoldenFile } from '../validate/cases';
import { inProcessPool } from '../workers/in-process-worker';
import type { WorkerPool } from '../workers/pool';
import { slicerLayout } from './layout';
import { computeStrips, outlinePath } from './strips';

/**
 * An egg along x, stretched by `k`. Not symmetric, so the display's sign step does not collapse it (a
 * symmetric shape has max + min = 0 there, S24).
 */
const ellipse = (k: number): ComplexArray => {
  const n = 16;
  const t = (i: number): number => (2 * Math.PI * i) / n;
  return complexArray(
    Array.from({ length: n }, (_, i) => k * 2 * (Math.cos(t(i)) + 0.3 * Math.cos(2 * t(i)))),
    Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * i) / n)),
  );
};

describe('computeStrips', () => {
  // x: 0, 1, 4 (4 slices, two empty); y: 0, 1, 0.
  const score = Float64Array.from([0, 0, 1, 1, 4, 0]);
  const layout = slicerLayout(score, 2, 4, 2);

  it('averages every slice of both axes in one call, and leaves empty slices empty', async () => {
    const calls: AverageSet[][] = [];
    const progress: number[] = [];
    const average: Averager = (sets, _signal, onProgress) => {
      calls.push([...sets]);
      onProgress?.(0.5);
      onProgress?.(1);
      return Promise.resolve(sets.map((s) => (s.indices.length === 0 ? complexArray([], []) : ellipse(s.indices.length))));
    };
    const strips = await computeStrips(layout, average, undefined, (f) => progress.push(f));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(4 + 2);
    expect(progress).toEqual([0.5, 1]);
    expect(strips.x.map((s) => s.count)).toEqual([2, 0, 0, 1]);
    expect(strips.x.map((s) => s.shape === null)).toEqual([false, true, true, false]);
    expect(strips.x[1].reference).toBe(-1);
    expect(strips.y.map((s) => s.count)).toEqual([2, 1]);
    // Placed at the centres, scaled to half a slice width (step 1 on x): max |shape| = 0.5/1.1.
    expect(strips.x.map((s) => s.centre)).toEqual([0.5, 1.5, 2.5, 3.5]);
    const s0 = strips.x[0].shape!;
    const maxAbs = Math.max(...Array.from(s0.re, (re, k) => Math.hypot(re, s0.im[k])));
    expect(maxAbs).toBeCloseTo(0.5 / 1.1, 12);
    expect(s0).toEqual(slicerDisplay(ellipse(2), 1).display);
  });

  it('passes the signal on, and rejects as the averager does when cancelled', async () => {
    const controller = new AbortController();
    const average: Averager = (_sets, signal) =>
      new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError'))));
    const job = computeStrips(layout, average, controller.signal);
    controller.abort();
    await expect(job).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('outlinePath', () => {
  it('maps shape coordinates to the page, y up, closed', () => {
    expect(outlinePath(complexArray([0, 1], [0, 1]), 10, 20, 2)).toBe('M10.00 20.00L12.00 18.00Z');
    expect(outlinePath(complexArray([], []), 0, 0, 1)).toBe('');
  });
});

// ---------------------------------------------------------------------------------------------

const DATA = process.env.SSE_EXAMPLE_DATA ?? '/home/camdu/Documents/sse_example_data';
const BUNDLE = join(DATA, 'bundles', 'exp1');
const GOLDEN = join(DATA, 'golden', 'golden_exp1.json');
const haveData = existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);

describe.skipIf(!haveData)('Experiment 1 at 5 × 5: strips through the view against MATLAB (real bundle)', () => {
  const pools: WorkerPool[] = [];
  afterAll(() => pools.forEach((p) => p.terminate()));

  it('gives every x and y strip shape within 1e-5 of the golden display', { timeout: 120_000 }, async () => {
    const source = await openFsBundle(BUNDLE);
    const points = await readPoints(source);
    const outlineLayout = await readOutlineLayout(source, points.manifest as unknown as OutlineManifest);
    const pool = inProcessPool({ [SHAPEMEAN_CHUNK_TASK]: shapeMeanChunk }, 2);
    pools.push(pool);
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as GoldenFile;
    const layout = slicerLayout(points.score, points.dims, golden.slicer.x_slices, golden.slicer.y_slices);
    const strips = await computeStrips(layout, onePassAverager(pool, source, outlineLayout));
    let worst = 0;
    for (const axis of ['x', 'y'] as const) {
      for (const g of golden.slicer[axis].slices) {
        const ours = strips[axis][g.slice - golden.meta.index_base];
        expect(ours.count).toBe(g.n);
        worst = Math.max(worst, relErr(ours.shape ?? undefined, g.display));
      }
    }
    console.log(`U3 strips vs golden display, Experiment 1 at 5 × 5: worst relative error ${worst.toExponential(2)}`);
    expect(worst).toBeLessThanOrEqual(AVERAGE_TOLERANCE);
  });
});
