/**
 * The worker side of the pool (ticket E3): a worker module calls {@link serveTasks} once with its
 * handlers, and the pool's jobs are routed to them by name.
 *
 * @example
 * ```ts
 * // sum.worker.ts
 * import { serveTasks } from './worker-runtime';
 * serveTasks({
 *   sum(payload, ctx) {
 *     const values = new Float64Array(payload as ArrayBuffer);
 *     let total = 0;
 *     values.forEach((v, i) => { total += v; if (i % 100_000 === 0) ctx.progress(i / values.length); });
 *     return total;
 *   },
 * });
 * ```
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 */
import type { JobMessage, ReplyMessage } from './protocol';

/** What a handler can do besides returning its result. */
export interface TaskContext {
  /**
   * Reports progress to the job's `onProgress`.
   *
   * @param value - By convention a fraction from 0 to 1.
   */
  progress(value: number): void;
  /**
   * Moves buffers in the result back to the main thread instead of copying them. They are detached in
   * the worker afterwards.
   *
   * @param buffers - Buffers that are part of the value the handler returns.
   */
  transfer(...buffers: Transferable[]): void;
}

/** A job handler: takes the job's payload and returns (or resolves to) its result. */
export type TaskHandler = (payload: unknown, context: TaskContext) => unknown;

/** The scope a worker runs in: its `postMessage` and `onmessage`. */
export interface WorkerScope {
  postMessage(message: ReplyMessage, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<JobMessage>) => void) | null;
}

/**
 * Starts answering the pool's jobs, and tells the pool the worker is ready. Call once, at the top
 * level of a worker module.
 *
 * @remarks
 * The pool uses the "ready" message to tell a worker that cannot start (its script fails to load or
 * throws at the top level) from one that crashes during a job: see `WorkerPool`.
 *
 * @param handlers - The handlers, by task name.
 * @param scope - The worker's global scope; tests pass a fake.
 */
export function serveTasks(
  handlers: Readonly<Record<string, TaskHandler>>,
  scope: WorkerScope = self as unknown as WorkerScope,
): void {
  scope.onmessage = (event) => {
    void runJob(handlers, scope, event.data);
  };
  scope.postMessage({ kind: 'ready' }, []);
}

async function runJob(handlers: Readonly<Record<string, TaskHandler>>, scope: WorkerScope, job: JobMessage): Promise<void> {
  const transfer: Transferable[] = [];
  const context: TaskContext = {
    progress: (value) => scope.postMessage({ id: job.id, kind: 'progress', value }, []),
    transfer: (...buffers) => transfer.push(...buffers),
  };
  try {
    const handler = handlers[job.task];
    if (handler === undefined) throw new Error(`No handler for task "${job.task}"`);
    const result = await handler(job.payload, context);
    scope.postMessage({ id: job.id, kind: 'done', result }, transfer);
  } catch (error) {
    const { name, message } = error instanceof Error ? error : { name: 'Error', message: String(error) };
    scope.postMessage({ id: job.id, kind: 'error', name, message }, []);
  }
}
