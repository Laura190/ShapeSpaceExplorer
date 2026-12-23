/**
 * Tests for {@link RestartCoalescer} (ticket E5): only the latest request runs, and cancels on one pool
 * are at least 100 ms apart (plan E3).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RestartCoalescer, SupersededError, type CancelSpacing } from './restarts';

/** A job that finishes after `ms`, or rejects `AbortError` 5 ms after it is cancelled (like the pool). */
function makeJobs() {
  const started: string[] = [];
  const cancelledAt: number[] = [];
  const run = (name: string, signal: AbortSignal, ms = 1000): Promise<string> =>
    new Promise((resolve, reject) => {
      started.push(name);
      const done = setTimeout(() => resolve(name), ms);
      signal.addEventListener('abort', () => {
        cancelledAt.push(Date.now());
        clearTimeout(done);
        setTimeout(() => reject(new DOMException('cancelled', 'AbortError')), 5);
      });
    });
  return { started, cancelledAt, run };
}

const settled = <T>(p: Promise<T>) =>
  p.then(
    (value) => ({ value }),
    (error: unknown) => ({ error: (error as Error).name }),
  );

describe('RestartCoalescer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });
  afterEach(() => vi.useRealTimers());

  it('runs a request at once when idle, and gives its result', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: string, s) => jobs.run(p, s, 50));
    const a = settled(c.request('a'));
    expect(jobs.started).toEqual(['a']);
    expect(c.busy).toBe(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(await a).toEqual({ value: 'a' });
    expect(c.busy).toBe(false);
  });

  it('cancels the running job for a new request, then runs the new one', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: string, s) => jobs.run(p, s));
    const a = settled(c.request('a'));
    await vi.advanceTimersByTimeAsync(10);
    const b = settled(c.request('b'));
    expect(jobs.cancelledAt).toEqual([10_010]); // the first cancel needs no wait
    await vi.advanceTimersByTimeAsync(5);
    expect(await a).toEqual({ error: 'AbortError' });
    expect(jobs.started).toEqual(['a', 'b']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await b).toEqual({ value: 'b' });
  });

  it('runs only the latest of a burst; the ones in between are superseded and never start', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: string, s) => jobs.run(p, s));
    const results = ['a', 'b', 'c', 'd', 'e'].map((p) => settled(c.request(p)));
    await vi.advanceTimersByTimeAsync(2000);
    expect(await Promise.all(results)).toEqual([
      { error: 'AbortError' },
      { error: 'SupersededError' },
      { error: 'SupersededError' },
      { error: 'SupersededError' },
      { value: 'e' },
    ]);
    expect(jobs.started).toEqual(['a', 'e']);
    expect(jobs.cancelledAt).toHaveLength(1);
  });

  it('keeps cancels at least 100 ms apart, however fast the requests come', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: number, s) => jobs.run(String(p), s));
    // A slicer drag: a request every 16 ms for a second.
    for (let k = 0; k < 60; k++) {
      void settled(c.request(k));
      await vi.advanceTimersByTimeAsync(16);
    }
    await vi.advanceTimersByTimeAsync(2000);
    const gaps = jobs.cancelledAt.slice(1).map((t, k) => t - jobs.cancelledAt[k]);
    expect(jobs.cancelledAt.length).toBeGreaterThan(5);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(100);
    expect(jobs.started.at(-1)).toBe('59'); // the last request ran
  });

  it('starts a waiting request without a cancel if the running job finishes first', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: string, s) => jobs.run(p, s, p === 'a' ? 1000 : 30));
    void settled(c.request('a'));
    await vi.advanceTimersByTimeAsync(5);
    void settled(c.request('b')); // cancels a at 10,005
    const b = settled(c.request('b2')); // replaces b
    await vi.advanceTimersByTimeAsync(10);
    // b2 runs; now a request 20 ms after the cancel must wait until 100 ms have passed...
    const quick = settled(c.request('c'));
    expect(jobs.cancelledAt).toEqual([10_005]);
    // ...but b2 finishes at 30 ms, before then, so c starts with no second cancel.
    await vi.advanceTimersByTimeAsync(40);
    expect(await b).toEqual({ value: 'b2' });
    expect(jobs.cancelledAt).toEqual([10_005]);
    expect(jobs.started).toEqual(['a', 'b2', 'c']);
    await vi.advanceTimersByTimeAsync(100);
    expect(await quick).toEqual({ value: 'c' });
  });

  it('shares the spacing between coalescers of one pool', async () => {
    const jobs = makeJobs();
    const spacing: CancelSpacing = { last: -Infinity };
    const x = new RestartCoalescer((p: string, s) => jobs.run(p, s), { spacing });
    const y = new RestartCoalescer((p: string, s) => jobs.run(p, s), { spacing });
    void settled(x.request('x1'));
    void settled(y.request('y1'));
    void settled(x.request('x2')); // cancels x1 now
    void settled(y.request('y2')); // must wait 100 ms to cancel y1
    expect(jobs.cancelledAt).toEqual([10_000]);
    await vi.advanceTimersByTimeAsync(99);
    expect(jobs.cancelledAt).toEqual([10_000]);
    await vi.advanceTimersByTimeAsync(1);
    expect(jobs.cancelledAt).toEqual([10_000, 10_100]);
  });

  it('cancel() drops the waiting request and cancels the running job', async () => {
    const jobs = makeJobs();
    const c = new RestartCoalescer((p: string, s) => jobs.run(p, s));
    const a = settled(c.request('a'));
    const b = settled(c.request('b'));
    c.cancel();
    await vi.advanceTimersByTimeAsync(10);
    expect(await a).toEqual({ error: 'AbortError' });
    expect(await b).toEqual({ error: 'SupersededError' });
    expect(jobs.started).toEqual(['a']);
    expect(c.busy).toBe(false);
  });

  it('passes on a job that throws at once, and carries on', async () => {
    const c = new RestartCoalescer((p: string) => {
      if (p === 'bad') throw new TypeError('bad params');
      return Promise.resolve(p);
    });
    expect(await settled(c.request('bad'))).toEqual({ error: 'TypeError' });
    expect(await settled(c.request('good'))).toEqual({ value: 'good' });
  });

  it('refuses a negative gap', () => {
    expect(() => new RestartCoalescer(() => Promise.resolve(0), { gapMs: -1 })).toThrow(RangeError);
    expect(new SupersededError().name).toBe('SupersededError');
  });
});
