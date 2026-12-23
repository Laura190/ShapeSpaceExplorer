/**
 * A pool worker that runs on the calling thread, for Node (the validation harness, E7) where there are
 * no Web Workers. It runs the real worker runtime ({@link serveTasks}) and moves buffers as a real
 * worker would (`structuredClone` with the transfer list), so a job that works here works in a browser
 * worker too. Messages are delivered on a later macrotask, so jobs still interleave with reads.
 *
 * The same pattern is in A's `stream-mean.test.ts` (`InProcessWorker`), written first; this is the
 * shared version for code outside the tests.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E7, week 5).
 */
import type { JobMessage, ReplyMessage } from './protocol';
import { WorkerPool, type WorkerLike } from './pool';
import { serveTasks, type TaskHandler, type WorkerScope } from './worker-runtime';

/** A {@link WorkerLike} whose "worker" is the given handlers, on this thread. */
export class InProcessWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<ReplyMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  private terminated = false;
  private readonly scope: WorkerScope = {
    onmessage: null,
    postMessage: (message, transfer) => {
      const moved = structuredClone(message, { transfer });
      setTimeout(() => {
        if (!this.terminated) this.onmessage?.({ data: moved } as MessageEvent<ReplyMessage>);
      }, 0);
    },
  };

  /** @param handlers - The tasks, by name, as a worker module passes them to `serveTasks`. */
  constructor(handlers: Record<string, TaskHandler>) {
    serveTasks(handlers, this.scope);
  }

  postMessage(message: JobMessage, transfer: Transferable[]): void {
    const moved = structuredClone(message, { transfer });
    setTimeout(() => {
      if (!this.terminated) this.scope.onmessage?.({ data: moved } as MessageEvent<JobMessage>);
    }, 0);
  }

  terminate(): void {
    this.terminated = true;
  }
}

/**
 * A pool of {@link InProcessWorker}s.
 *
 * @param handlers - The tasks, by name.
 * @param size - Number of workers (default 1: they share one thread, so more only interleaves jobs).
 * @returns The pool; call `terminate()` when done.
 */
export function inProcessPool(handlers: Record<string, TaskHandler>, size = 1): WorkerPool {
  return new WorkerPool({ createWorker: () => new InProcessWorker(handlers), size, spares: 1 });
}
