/**
 * Unit tests for the medoid (ticket E6): synthetic sets, ties and edge cases. The golden comparison
 * with MATLAB is in `golden.test.ts`.
 *
 * Tie-breaking and summation order are tested only here, against `matlabLoop`, a JavaScript copy of
 * MATLAB's `getCenterCoordinate`. The golden file cannot test them: summing in reverse order, or with
 * `hypot`, picks the same references there, because its gaps between the best and second-best sums are
 * 5 to 9 orders of magnitude above rounding (A's review of #44). Recording MATLAB's own choice needs a
 * golden case with exact ties (a duplicated point, or a square's four corners) if F5 is ever re-run.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import { describe, expect, it } from 'vitest';
import { gatherXY, medoid } from './medoid';
import { runMedoid, type MedoidPayload } from './medoid-job';
import type { WorkerPool } from '../workers/pool';

/** `getCenterCoordinate` as MATLAB writes it: the full double loop, strict `<`. */
function matlabLoop(x: Float64Array, y: Float64Array): { idx: number; cDist: number; sums: number[] } {
  let cDist = Infinity;
  let idx = -1;
  const sums: number[] = [];
  for (let i = 0; i < x.length; i++) {
    let cd = 0;
    for (let j = 0; j < x.length; j++) cd = cd + Math.sqrt((x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2);
    sums.push(cd);
    if (cd < cDist) {
      cDist = cd;
      idx = i;
    }
  }
  return { idx, cDist, sums };
}

/** Deterministic pseudo-random numbers in [0, 1) (a 32-bit LCG). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

describe('medoid', () => {
  it('gives MATLAB loop sums bit for bit, and the same choice, on random sets', () => {
    const next = random(7);
    for (const n of [2, 3, 17, 250]) {
      // Scores are about 1e-6 in Experiment 1; use that scale.
      const x = Float64Array.from({ length: n }, () => (next() - 0.5) * 4e-6);
      const y = Float64Array.from({ length: n }, () => (next() - 0.5) * 4e-6);
      const want = matlabLoop(x, y);
      const got = medoid(x, y);
      expect(got.position).toBe(want.idx);
      expect(got.distanceSum).toBe(want.cDist); // bit for bit
      const sorted = [...want.sums].sort((a, b) => a - b);
      expect(got.runnerUpGap).toBe(sorted[1] - sorted[0]);
    }
  });

  it('takes the first of tied minima', () => {
    // A square: all four corners have the same sum; the first wins.
    expect(medoid(Float64Array.of(0, 1, 1, 0), Float64Array.of(0, 0, 1, 1))).toMatchObject({ position: 0, runnerUpGap: 0 });
    // Duplicated medoid: the first copy wins.
    const x = Float64Array.of(5, 0, 1, 1, 2);
    const y = Float64Array.of(0, 0, 0, 0, 0);
    expect(medoid(x, y).position).toBe(2);
  });

  it('handles empty, single and NaN cases as MATLAB would', () => {
    expect(medoid(new Float64Array(0), new Float64Array(0)).position).toBe(-1); // MATLAB: idx = -1, then an error (S18)
    expect(medoid(Float64Array.of(3), Float64Array.of(4))).toEqual({ position: 0, distanceSum: 0, runnerUpGap: Infinity });
    // A NaN point makes every sum NaN: MATLAB's `cd < cDist` is never true, so idx stays -1.
    expect(medoid(Float64Array.of(0, Number.NaN, 1), Float64Array.of(0, 0, 0)).position).toBe(-1);
    expect(() => medoid(new Float64Array(2), new Float64Array(3))).toThrow(RangeError);
  });

  it('reports progress, ending at 1', () => {
    const n = 400;
    const x = Float64Array.from({ length: n }, (_, i) => i);
    const progress: number[] = [];
    medoid(x, new Float64Array(n), { onProgress: (f) => progress.push(f), progressEvery: 10_000 });
    expect(progress.length).toBeGreaterThan(3);
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((f, k) => k === 0 || f >= progress[k - 1])).toBe(true);
  });
});

describe('gatherXY', () => {
  it('takes SCORE columns 1 and 2 of the given rows, in the given order', () => {
    const score = Float64Array.of(1, 2, 3, 10, 20, 30, 100, 200, 300); // 3 shapes, 3 dims
    const { x, y } = gatherXY(score, 3, [2, 0]);
    expect([...x]).toEqual([100, 1]);
    expect([...y]).toEqual([200, 2]);
  });
});

describe('runMedoid', () => {
  it('copies y when it shares a buffer with x, so the transfer list has no duplicate (A\'s review of #44)', async () => {
    const sent: { payload: MedoidPayload; transfer: Transferable[] }[] = [];
    const pool = { run: (job: { payload: MedoidPayload; transfer: Transferable[] }) => (sent.push(job), Promise.resolve(null)) } as unknown as WorkerPool;
    const both = new Float64Array(8);
    await runMedoid(pool, both.subarray(0, 4), both.subarray(4, 8));
    const whole = new Float64Array(4);
    await runMedoid(pool, whole, whole);
    for (const { payload, transfer } of sent) {
      expect(new Set(transfer).size).toBe(transfer.length);
      expect(payload.x).not.toBe(payload.y);
    }
    expect(sent[1].payload.x).toBe(whole.buffer); // x's whole buffer still moves
  });
});
