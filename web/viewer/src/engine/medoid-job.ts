/**
 * Runs the medoid (ticket E6) as a worker job, with progress and cancellation.
 *
 * @example
 * ```ts
 * const pool = new WorkerPool({ createWorker: createEngineWorker });
 * const { x, y } = gatherXY(score, dims, members);
 * const { position } = await runMedoid(pool, x, y, { onProgress: (f) => (bar.value = f), signal });
 * const reference = members[position];
 * ```
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */
import type { RunOptions, WorkerLike, WorkerPool } from '../workers/pool';
import type { MedoidResult } from './medoid';

/** What the `medoid` job receives: the coordinates' buffers, moved to the worker. */
export interface MedoidPayload {
  x: ArrayBuffer;
  y: ArrayBuffer;
}

/** Makes one engine worker, bundled by Vite as a module worker. */
export const createEngineWorker = (): WorkerLike =>
  new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });

/**
 * Finds the medoid of a set in a worker of `pool` (whose workers must be engine workers).
 *
 * @param pool - A pool made with {@link createEngineWorker}.
 * @param x - First coordinates, in the set's order. If `x` fills its own buffer, the buffer is
 * **moved** to the worker and `x` is empty afterwards; otherwise it is copied.
 * @param y - Second coordinates; same length, handled the same way.
 * @param options - Progress (a fraction from 0 to 1) and cancellation. Cancelling terminates the
 * worker at once, even in the middle of the double loop.
 * @returns The medoid's position in the set, its distance sum and the gap to the runner-up.
 * @throws What {@link WorkerPool.run} throws, for example `AbortError` when cancelled.
 */
export function runMedoid(pool: WorkerPool, x: Float64Array, y: Float64Array, options: RunOptions = {}): Promise<MedoidResult> {
  // Whole buffers are moved: copy views that are only part of their buffer, so nothing else is lost.
  const own = (a: Float64Array): ArrayBuffer =>
    a.byteOffset === 0 && a.byteLength === a.buffer.byteLength && a.buffer instanceof ArrayBuffer ? a.buffer : a.slice().buffer;
  // Two views of one buffer cannot both move it (DataCloneError): copy y then (A's review of #44).
  const xBuffer = own(x);
  const payload: MedoidPayload = { x: xBuffer, y: y.buffer === x.buffer ? y.slice().buffer : own(y) };
  return pool.run<MedoidResult>({ task: 'medoid', payload, transfer: [payload.x, payload.y] }, options);
}
