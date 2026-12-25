/**
 * Tests for R1's projections: they reproduce the measurements they come from, grow as they should,
 * pick the budget from the device's memory, and decide when to ask.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1).
 */
import { describe, expect, it } from 'vitest';
import {
  approximateLabel,
  deviceMemoryGB,
  DEFAULT_OUTLINE_BUDGET,
  formatMB,
  formatSeconds,
  needsAsking,
  outlineBudgetBytes,
  projectAverage,
  sampleSizeFor,
  SMALL_DEVICE_OUTLINE_BUDGET,
  type CostContext,
} from './limits';

const MIB = 2 ** 20;
/** Experiment 3 on the development machine: 3 workers, 37 chunks of 4 MiB, 4 KiB outlines. */
const exp3: CostContext = { poolSize: 3, outlineBytes: 4096, chunkBytes: 4 * MIB, chunks: 37, budgetBytes: DEFAULT_OUTLINE_BUDGET };

describe('R1 projections', () => {
  it('reproduce the measurements: all of Experiment 3 is E5\'s 0.82 s plus E6\'s 3.1 s', () => {
    const p = projectAverage(37_818, exp3);
    expect(p.streamSeconds).toBeCloseTo(0.82, 6);
    expect(p.medoidSeconds).toBeCloseTo(3.1, 6);
    expect(p.seconds).toBeCloseTo(3.92, 6);
  });

  it('spread the stream over the pool; the medoid runs in one worker and grows with the square', () => {
    const one = projectAverage(10_000, { ...exp3, poolSize: 1 });
    const six = projectAverage(10_000, { ...exp3, poolSize: 6 });
    expect(one.streamSeconds / six.streamSeconds).toBeCloseTo(6, 9);
    expect(one.medoidSeconds).toBe(six.medoidSeconds);
    expect(projectAverage(20_000, exp3).medoidSeconds / projectAverage(10_000, exp3).medoidSeconds).toBeCloseTo(4, 9);
  });

  it('above 40,000 shapes the medoid is over a sample of 40,000, so its time stops growing', () => {
    expect(projectAverage(80_000, exp3).medoidSeconds).toBe(projectAverage(40_000, exp3).medoidSeconds);
    expect(projectAverage(80_000, exp3).streamSeconds).toBeCloseTo(2 * projectAverage(40_000, exp3).streamSeconds, 9);
  });

  it('memory: the overlay\'s outlines (at most 1,000) are kept; the stream holds at most pool + 2 chunks', () => {
    const all = projectAverage(37_818, exp3);
    expect(all.keptBytes).toBe(1000 * 4096); // 4.1 MB
    expect(all.workingBytes).toBe(5 * 4 * MIB + 37_818 * 16); // 21 MB + 0.6 MB
    expect(projectAverage(200, exp3).keptBytes).toBe(200 * 4096);
    // No more chunks than the bundle has, or than shapes asked for.
    expect(projectAverage(2, exp3).workingBytes).toBe(2 * 4 * MIB + 32);
    expect(projectAverage(37_818, { ...exp3, chunks: 2 }).workingBytes).toBe(2 * 4 * MIB + 37_818 * 16);
  });

  it('rejects a negative size and an empty pool', () => {
    expect(() => projectAverage(-1, exp3)).toThrow(RangeError);
    expect(() => projectAverage(10, { ...exp3, poolSize: 0 })).toThrow(RangeError);
  });
});

describe('the outline budget from deviceMemory', () => {
  it('is 50 MB at 4 GB or less, 64 MiB above, and 64 MiB where it isn\'t reported (Firefox, Safari)', () => {
    expect(outlineBudgetBytes(0.5)).toBe(SMALL_DEVICE_OUTLINE_BUDGET);
    expect(outlineBudgetBytes(4)).toBe(50_000_000);
    expect(outlineBudgetBytes(8)).toBe(64 * MIB);
    expect(outlineBudgetBytes(null)).toBe(DEFAULT_OUTLINE_BUDGET);
  });

  it('reads deviceMemory only where it is a positive number', () => {
    expect(deviceMemoryGB({ deviceMemory: 4 })).toBe(4);
    expect(deviceMemoryGB({})).toBeNull();
    expect(deviceMemoryGB({ deviceMemory: '8' })).toBeNull();
    expect(deviceMemoryGB(undefined)).toBeNull();
  });
});

describe('when to ask', () => {
  it('asks for all of Experiment 3 (3.9 s), not for 10,000 shapes (0.4 s)', () => {
    expect(needsAsking(projectAverage(37_818, exp3))).toBe(true);
    expect(needsAsking(projectAverage(10_000, exp3))).toBe(false);
  });

  it('asks when the outlines kept for drawing would take more than half the budget', () => {
    expect(needsAsking(projectAverage(1000, { ...exp3, budgetBytes: 8_000_000 }))).toBe(true); // 4.1 MB > 4 MB
    expect(needsAsking(projectAverage(1000, { ...exp3, budgetBytes: 9_000_000 }))).toBe(false);
  });

  it('follows a lowered threshold (as the e2e test sets it)', () => {
    expect(needsAsking(projectAverage(10, exp3), { seconds: 0 })).toBe(true);
  });

  it('offers the largest sample projected to take about a second', () => {
    const n = sampleSizeFor(37_818, exp3);
    expect(projectAverage(n, exp3).seconds).toBeLessThanOrEqual(1);
    expect(projectAverage(n + 1, exp3).seconds).toBeGreaterThan(1);
    expect(n).toBeGreaterThan(15_000);
    expect(n).toBeLessThan(20_000);
    // Never the whole selection, never empty.
    expect(sampleSizeFor(10, exp3, 1e9)).toBe(9);
    expect(sampleSizeFor(10, exp3, 0)).toBe(1);
  });
});

describe('labels and units', () => {
  it('formats a sample, seconds and megabytes with their units', () => {
    expect(approximateLabel(5000, 37_818)).toBe('approximate (5,000 of 37,818)');
    expect(formatSeconds(3.92)).toBe('3.9 s');
    expect(formatSeconds(42.4)).toBe('42 s');
    expect(formatSeconds(150)).toBe('2.5 min');
    expect(formatMB(4_096_000)).toBe('4.1 MB');
    expect(formatMB(21_571_000)).toBe('22 MB');
  });
});
