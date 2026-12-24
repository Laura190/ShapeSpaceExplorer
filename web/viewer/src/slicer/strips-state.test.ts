/**
 * Tests for the strips' view state (ticket U3): slice-count changes coalesced (one request per frame,
 * the latest only, cancels ≥ 100 ms apart), progress, stale results dropped, empty slices, errors,
 * pausing when the tab is hidden.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { complexArray } from '../engine/complex';
import type { FrameScheduler } from '../engine/latest-per-frame';
import { RestartCoalescer } from '../engine/restarts';
import type { Averager } from '../validate/averages';
import { slicerLayout, type SlicerLayout } from './layout';
import { computeStrips } from './strips';
import { StripsController, type StripsJob } from './strips-state';

class ManualFrames implements FrameScheduler {
  private next = 1;
  private readonly callbacks = new Map<number, () => void>();
  request = (callback: () => void): number => (this.callbacks.set(this.next, callback), this.next++);
  cancel = (handle: number): void => void this.callbacks.delete(handle);
  tick(): void {
    const due = [...this.callbacks.values()];
    this.callbacks.clear();
    due.forEach((cb) => cb());
  }
}

// x 0..9, y 0..9, plus a gap so some slices are empty at high counts.
const score = Float64Array.from([0, 0, 1, 2, 2, 1, 3, 3, 9, 9, 8, 7, 9, 0]);
const layoutFor = (nx: number, ny: number): SlicerLayout => slicerLayout(score, 2, nx, ny);

/** An averager that takes `ms` of fake time, reports progress halfway, and honours the signal. */
function slowAverager(ms: number, log: { sets: number[]; aborts: number[] }): Averager {
  return (sets, signal, onProgress) =>
    new Promise((resolve, reject) => {
      log.sets.push(sets.length);
      const half = setTimeout(() => onProgress?.(0.5), ms / 2);
      const done = setTimeout(() => {
        onProgress?.(1);
        // An egg per non-empty set, so the display stage is defined.
        resolve(sets.map((s) => (s.indices.length === 0 ? complexArray([], []) : complexArray([1, 0, -0.6, 0], [0, 0.5, 0, -0.5]))));
      }, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(half);
        clearTimeout(done);
        log.aborts.push(Date.now());
        reject(new DOMException('cancelled', 'AbortError'));
      });
    });
}

function controller(ms: number) {
  const frames = new ManualFrames();
  const log = { sets: [] as number[], aborts: [] as number[] };
  const average = slowAverager(ms, log);
  const coalescer = new RestartCoalescer((job: StripsJob, signal: AbortSignal) => computeStrips(job.layout, average, signal, job.onProgress));
  const c = new StripsController(coalescer, frames, () => Date.now());
  return { c, frames, log };
}

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

describe('StripsController', () => {
  it('computes both strips in one job, with progress, then shows them for their counts', async () => {
    const { c, frames, log } = controller(100);
    expect(c.state.value.kind).toBe('idle');
    c.show(layoutFor(5, 5));
    expect(c.state.value).toEqual({ kind: 'computing', nx: 5, ny: 5, progress: 0 });
    frames.tick();
    await vi.advanceTimersByTimeAsync(50);
    expect(c.state.value).toMatchObject({ kind: 'computing', progress: 0.5 });
    await vi.advanceTimersByTimeAsync(60);
    const s = c.state.value;
    expect(s.kind).toBe('done');
    if (s.kind !== 'done') return;
    expect([s.nx, s.ny, s.strips.x.length, s.strips.y.length]).toEqual([5, 5, 5, 5]);
    expect(s.ms).toBe(100);
    expect(log.sets).toEqual([10]); // one pass: 5 + 5 sets
  });

  it('shows empty slices as empty, not as an error', async () => {
    const { c, frames } = controller(10);
    c.show(layoutFor(9, 1));
    frames.tick();
    await vi.advanceTimersByTimeAsync(20);
    const s = c.state.value;
    expect(s.kind).toBe('done');
    if (s.kind !== 'done') return;
    const empty = s.strips.x.filter((x) => x.count === 0);
    expect(empty.length).toBeGreaterThan(0);
    expect(empty.every((x) => x.shape === null)).toBe(true);
  });

  it('coalesces a dragged slider: only the last counts are shown, cancels ≥ 100 ms apart', async () => {
    const { c, frames, log } = controller(300);
    // Drag x from 1 to 30, one value per 16 ms frame, sometimes two values in one frame.
    for (let nx = 1; nx <= 30; nx++) {
      c.show(layoutFor(nx, 5));
      if (nx % 3 !== 0) {
        frames.tick();
        await vi.advanceTimersByTimeAsync(16);
      }
    }
    frames.tick();
    expect(c.state.value).toMatchObject({ kind: 'computing', nx: 30 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.state.value).toMatchObject({ kind: 'done', nx: 30, ny: 5 });
    for (let i = 1; i < log.aborts.length; i++) expect(log.aborts[i] - log.aborts[i - 1]).toBeGreaterThanOrEqual(100);
    // Far fewer jobs than the 30 values asked for.
    expect(log.sets.length).toBeLessThan(10);
  });

  it('does nothing for counts already shown', async () => {
    const { c, frames, log } = controller(10);
    const l = layoutFor(5, 5);
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(20);
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(20);
    expect(log.sets).toHaveLength(1);
  });

  it('keeps a failure as a message for its counts, and retries on the next show', async () => {
    const frames = new ManualFrames();
    let fail = true;
    const coalescer = new RestartCoalescer((job: StripsJob) => (fail ? Promise.reject(new Error('read failed')) : computeStrips(job.layout, (sets) => Promise.resolve(sets.map(() => complexArray([], []))))));
    const c = new StripsController(coalescer, frames);
    const l = layoutFor(2, 2);
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(c.state.value).toEqual({ kind: 'error', nx: 2, ny: 2, message: 'read failed' });
    fail = false;
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(c.state.value.kind).toBe('done');
  });

  it('pauses (hidden tab): cancels, goes idle without an error, and starts again when shown', async () => {
    const { c, frames, log } = controller(200);
    const l = layoutFor(5, 5);
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(50);
    c.pause();
    expect(c.state.value.kind).toBe('idle');
    await vi.advanceTimersByTimeAsync(300);
    expect(log.aborts).toHaveLength(1);
    expect(c.state.value.kind).toBe('idle');
    c.show(l);
    frames.tick();
    await vi.advanceTimersByTimeAsync(250);
    expect(c.state.value.kind).toBe('done');
  });
});
