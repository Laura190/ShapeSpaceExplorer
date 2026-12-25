/**
 * The open bundle's engine (U2 and U3): one worker pool, outline layout and outline cache per open
 * bundle, shared by every view, so the views don't each start their own workers.
 *
 * @remarks
 * - **One pool.** Engine workers ({@link createEngineWorker}), {@link defaultPoolSize} of them. A view
 *   runs its jobs through {@link coalescer}, never on the pool directly, so restarts follow plan E3's
 *   rule: every coalescer shares one {@link CancelSpacing}, so cancels on the pool are at least 100 ms
 *   apart whichever view makes them.
 * - **Lifetime.** {@link engine} is set once a bundle with a shapes layer is ready and its layout is
 *   read. When that bundle closes or another replaces it, every job a coalescer is running is aborted
 *   **first** (it rejects with the `AbortError` a view already ignores), and only then is the pool
 *   terminated. A bundle with no shapes layer has no engine (its Explorer and Slicer tabs are disabled).
 * - **Two readers of outlines.** `outlines` is E2's cache, for drawing (U2's overlay). Averages read
 *   through E5's stream (`streamShapeMeans`), not the cache (plan G4).
 *
 * @example
 * ```ts
 * const means = coalescer((indices: Uint32Array, signal, e) =>
 *   streamShapeMeans(e.pool, e.source, e.layout, [{ reference, indices }], { signal }));
 * means.request(selectedVisible.value).then(show, ignoreCancels);
 * ```
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2; interface agreed with
 * B for U3).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): each coalescer job is
 * an activity on the status strip while it runs.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket R1): the outline cache's
 * budget comes from the device's memory (`outlineBudgetBytes`: 50 MB at 4 GB or less).
 */
import { effect, signal, type ReadonlySignal } from '@preact/signals';
import { OutlineCache, readOutlineLayout, type OutlineLayout, type OutlineManifest } from '../data/outline-cache';
import type { DataSource } from '../data/source';
import { createEngineWorker } from '../engine/medoid-job';
import { RestartCoalescer, type CancelSpacing } from '../engine/restarts';
import { defaultPoolSize, WorkerPool } from '../workers/pool';
import { startActivity } from '../status/activity';
import { deviceMemoryGB, outlineBudgetBytes } from '../explorer/limits';
import { ready } from './store';

/** What a view gets to run its jobs on. */
export interface Engine {
  /** Engine workers. Run jobs through {@link coalescer}, not directly. */
  pool: WorkerPool;
  /** The bundle. */
  source: DataSource;
  /** Where each shape's outline is. */
  layout: OutlineLayout;
  /** Shared by every coalescer on this pool (cancels at least 100 ms apart). */
  spacing: CancelSpacing;
  /** E2's outline cache, for drawing. */
  outlines: OutlineCache;
}

/** How the engine makes its pool; tests pass their own to {@link followBundle}. */
export type PoolFactory = () => WorkerPool;

const browserPool: PoolFactory = () => new WorkerPool({ createWorker: createEngineWorker, size: defaultPoolSize() });
let makePool: PoolFactory = browserPool;

/** One spacing for the one pool there is at a time. */
const spacing: CancelSpacing = { last: -Infinity };

const current = signal<Engine | null>(null);
/** The open bundle's engine, or `null` (no bundle, no shapes layer, or still reading the layout). */
export const engine: ReadonlySignal<Engine | null> = current;

/** Aborted when the current engine closes: every running coalescer job listens to it. */
let closing = new AbortController();

/**
 * A {@link RestartCoalescer} whose jobs run on the current engine.
 *
 * @param run - Starts a job; it must reject soon after `signal` aborts. `signal` also aborts when the
 * engine closes.
 * @param gapMs - Shortest time between cancels (default 100, plan E3).
 * @param label - What its jobs do, for the status strip while one runs (R2): "Averaging the selection".
 * @returns The coalescer. A request made while there is no engine rejects with an `Error`.
 */
export function coalescer<P, R>(
  run: (params: P, signal: AbortSignal, e: Engine) => Promise<R>,
  gapMs?: number,
  label = 'Computing',
): RestartCoalescer<P, R> {
  return new RestartCoalescer<P, R>(
    (params, signal) => {
      const e = current.value;
      if (e === null) return Promise.reject(new Error('No bundle with outlines is open'));
      const done = startActivity(label);
      let job: Promise<R>;
      try {
        job = run(params, AbortSignal.any([signal, closing.signal]), e);
      } catch (error) {
        done();
        throw error;
      }
      return job.finally(done);
    },
    { spacing, gapMs },
  );
}

/** Closes the current engine: aborts its jobs, then terminates its pool. */
function close(): void {
  // peek: close() runs inside followBundle's effect, which must not depend on the engine it sets.
  const e = current.peek();
  if (e === null) return;
  current.value = null;
  // Abort first, so views' jobs reject with AbortError, not "pool terminated" (B's request, U3).
  closing.abort(new DOMException('The bundle was closed', 'AbortError'));
  closing = new AbortController();
  e.pool.terminate();
}

/**
 * Keeps {@link engine} in step with the open bundle. Call once at start-up (`main.tsx`); tests call it
 * with an in-process pool factory.
 *
 * @param factory - Makes the pool (engine workers by default).
 * @returns A function that stops following the bundle and closes the engine.
 */
export function followBundle(factory: PoolFactory = browserPool): () => void {
  makePool = factory;
  let opening: AbortController | null = null;
  const stop = effect(() => {
    const b = ready.value;
    opening?.abort();
    opening = null;
    close();
    if (b === null || b.points.manifest.layers.shapes === undefined) return;
    const controller = new AbortController();
    opening = controller;
    const { source } = b;
    readOutlineLayout(source, b.points.manifest as unknown as OutlineManifest, controller.signal).then(
      (layout) => {
        if (controller.signal.aborted) return;
        opening = null;
        current.value = { pool: makePool(), source, layout, spacing, outlines: new OutlineCache(source, layout, { budgetBytes: outlineBudgetBytes(deviceMemoryGB()) }) };
      },
      (error: unknown) => {
        // The store has read the same tables' manifest already; a failure here is shown by the views
        // as "no engine". Log it for the developer.
        if (!controller.signal.aborted) console.error('Could not read the outline layout', error);
      },
    );
  });
  return () => {
    stop();
    opening?.abort();
    close();
  };
}

