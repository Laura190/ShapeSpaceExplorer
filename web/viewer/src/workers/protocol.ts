/**
 * The messages between the worker pool and its workers (ticket E3).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 */

/** Pool to worker: run one job. */
export interface JobMessage {
  /** The job's id, unique within the pool. */
  readonly id: number;
  /** Which handler to run, by the name the worker registered it under. */
  readonly task: string;
  /** The handler's input. Buffers listed in the job's `transfer` arrive here, moved, not copied. */
  readonly payload: unknown;
}

/** Worker to pool: the worker's module has loaded and it is ready for jobs. Sent once, first. */
export interface ReadyMessage {
  readonly kind: 'ready';
}

/** Worker to pool: news about one job, or {@link ReadyMessage}. */
export type ReplyMessage =
  | ReadyMessage
  | { readonly id: number; readonly kind: 'progress'; readonly value: number }
  | { readonly id: number; readonly kind: 'done'; readonly result: unknown }
  | { readonly id: number; readonly kind: 'error'; readonly name: string; readonly message: string };
