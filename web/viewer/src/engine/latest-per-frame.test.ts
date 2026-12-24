/**
 * Tests for {@link LatestPerFrame} (ticket U3): one request per frame, the latest only; with A's
 * `RestartCoalescer` behind it, cancels at least 100 ms apart however fast requests come; cancels
 * and replaced requests are not errors.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isCancel, LatestPerFrame, type FrameScheduler } from './latest-per-frame';
import { RestartCoalescer, SupersededError } from './restarts';

/** Frames that run only when the test says so. */
class ManualFrames implements FrameScheduler {
  private next = 1;
  private readonly callbacks = new Map<number, () => void>();
  request = (callback: () => void): number => {
    const handle = this.next++;
    this.callbacks.set(handle, callback);
    return handle;
  };
  cancel = (handle: number): void => void this.callbacks.delete(handle);
  get waiting(): number {
    return this.callbacks.size;
  }
  /** Runs this frame's callbacks. */
  tick(): void {
    const due = [...this.callbacks.values()];
    this.callbacks.clear();
    due.forEach((cb) => cb());
  }
}

/** A job that takes `ms` (fake time) and rejects with AbortError when cancelled. */
function slowJob(ms: number, log: { started: number[]; aborted: number[]; at: number[] }) {
  return (params: number, signal: AbortSignal): Promise<string> =>
    new Promise((resolve, reject) => {
      log.started.push(params);
      const timer = setTimeout(() => resolve(`done ${params}`), ms);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        log.aborted.push(params);
        log.at.push(Date.now());
        reject(new DOMException('cancelled', 'AbortError'));
      });
    });
}

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

describe('LatestPerFrame', () => {
  it('sends only the latest of many requests in one frame', async () => {
    const frames = new ManualFrames();
    const log = { started: [] as number[], aborted: [] as number[], at: [] as number[] };
    const results: [string, number][] = [];
    const lpf = new LatestPerFrame(new RestartCoalescer(slowJob(50, log)), { onResult: (r, p) => results.push([r, p]) }, frames);
    for (let k = 1; k <= 10; k++) lpf.request(k);
    expect(frames.waiting).toBe(1);
    expect(log.started).toEqual([]);
    frames.tick();
    expect(log.started).toEqual([10]);
    await vi.advanceTimersByTimeAsync(60);
    expect(results).toEqual([['done 10', 10]]);
  });

  it('keeps cancels at least 100 ms apart during a fast drag, and delivers only the last result', async () => {
    const frames = new ManualFrames();
    const log = { started: [] as number[], aborted: [] as number[], at: [] as number[] };
    const results: number[] = [];
    const errors: unknown[] = [];
    const lpf = new LatestPerFrame(new RestartCoalescer(slowJob(500, log)), { onResult: (_, p) => results.push(p), onError: (e) => errors.push(e) }, frames);
    // A drag: a new value every 16 ms for one second.
    for (let k = 1; k <= 60; k++) {
      lpf.request(k);
      frames.tick();
      await vi.advanceTimersByTimeAsync(16);
    }
    await vi.advanceTimersByTimeAsync(1000);
    expect(results).toEqual([60]);
    expect(errors).toEqual([]);
    for (let i = 1; i < log.at.length; i++) expect(log.at[i] - log.at[i - 1]).toBeGreaterThanOrEqual(100);
    // About one cancel per 100 ms, not one per frame.
    expect(log.aborted.length).toBeLessThanOrEqual(11);
    expect(log.started.at(-1)).toBe(60);
  });

  it('reports a real failure, with its parameters', async () => {
    const frames = new ManualFrames();
    const errors: [unknown, number][] = [];
    const lpf = new LatestPerFrame(new RestartCoalescer((p: number) => Promise.reject(new Error(`bad ${p}`))), { onResult: () => undefined, onError: (e, p) => errors.push([e, p]) }, frames);
    lpf.request(3);
    frames.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toHaveLength(1);
    expect(String(errors[0][0])).toContain('bad 3');
    expect(errors[0][1]).toBe(3);
  });

  it('calls onStart when a request goes to the coalescer', () => {
    const frames = new ManualFrames();
    const started: number[] = [];
    const lpf = new LatestPerFrame(new RestartCoalescer((p: number) => Promise.resolve(p)), { onResult: () => undefined, onStart: (p) => started.push(p) }, frames);
    lpf.request(1);
    lpf.request(2);
    expect(started).toEqual([]);
    frames.tick();
    expect(started).toEqual([2]);
  });

  it('after dispose, drops the waiting request and ignores a result still to come', async () => {
    const frames = new ManualFrames();
    const log = { started: [] as number[], aborted: [] as number[], at: [] as number[] };
    const results: number[] = [];
    const errors: unknown[] = [];
    const lpf = new LatestPerFrame(new RestartCoalescer(slowJob(50, log)), { onResult: (_, p) => results.push(p), onError: (e) => errors.push(e) }, frames);
    lpf.request(1);
    frames.tick();
    lpf.request(2);
    lpf.dispose();
    expect(frames.waiting).toBe(0);
    lpf.request(3);
    expect(frames.waiting).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(log.aborted).toEqual([1]);
    expect(results).toEqual([]);
    expect(errors).toEqual([]);
  });
});

describe('isCancel', () => {
  it('knows cancels from failures', () => {
    expect(isCancel(new SupersededError())).toBe(true);
    expect(isCancel(new DOMException('x', 'AbortError'))).toBe(true);
    expect(isCancel(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true);
    expect(isCancel(new Error('x'))).toBe(false);
    expect(isCancel('AbortError')).toBe(false);
  });
});
