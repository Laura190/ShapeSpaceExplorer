/**
 * A worker for testing the pool in real browsers (ticket E3), used by `check-workers.html`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 */
import { serveTasks } from '../workers/worker-runtime';

serveTasks({
  /** Answers at once: shows a worker is free. */
  ping: () => 'pong',

  /**
   * Sums a Float64Array, reporting progress, and returns the sum with the buffer moved back. Checks
   * that transfers work both ways.
   */
  sum: (payload, ctx) => {
    const values = new Float64Array(payload as ArrayBuffer);
    let total = 0;
    for (let i = 0; i < values.length; i++) {
      total += values[i] ?? 0;
      if (i % 262_144 === 0) ctx.progress(i / values.length);
    }
    ctx.progress(1);
    ctx.transfer(values.buffer);
    return { total, buffer: values.buffer };
  },

  /**
   * Keeps the thread busy for `ms` milliseconds without ever yielding, like a long medoid search: it
   * cannot see a "cancel" message, so only `terminate()` stops it. Reports progress once, at the
   * start, so the page knows it is running.
   */
  spin: (payload, ctx) => {
    const ms = payload as number;
    ctx.progress(0);
    const end = performance.now() + ms;
    let x = 0;
    while (performance.now() < end) x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
    return x;
  },
});
