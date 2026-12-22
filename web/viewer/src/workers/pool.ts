/**
 * A pool of Web Workers that runs jobs off the main thread (ticket E3).
 *
 * @remarks
 * - Size: `hardwareConcurrency − 1`, at least 1 and at most 8 ({@link defaultPoolSize}).
 * - {@link WorkerPool.run} returns a promise, reports progress and can be cancelled with an
 *   `AbortSignal`. Jobs wait in a first-in, first-out queue when every worker is busy.
 * - Buffers listed in a job's `transfer` are moved to the worker, not copied: afterwards they are
 *   detached on the main thread (`byteLength` 0) and must not be used there again.
 * - **Cancelling a running job terminates its worker** and puts another in its place. A worker
 *   busy in a long loop (E6's medoid, for example) never reads a "cancel" message, so asking it to stop
 *   could take as long as the job; `terminate()` frees it at once. The same happens when a worker
 *   crashes.
 * - **Warm spares:** the pool keeps already-started workers in reserve (by default one per slot), so a
 *   replacement is ready at once instead of waiting 15-60 ms or more for a browser to start a worker
 *   (`briefs/week-02/B-engineering-log.md`, E3). A used spare is replaced in the background. Spares are
 *   idle threads: they cost memory, not processor time.
 *
 * Workers run {@link serveTasks} from `./worker-runtime`; see `src/check/test.worker.ts`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 */
import type { JobMessage, ReplyMessage } from './protocol';

/** The part of `Worker` the pool uses, so unit tests can pass a fake. */
export interface WorkerLike {
  postMessage(message: JobMessage, transfer: Transferable[]): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<ReplyMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

/** How to build a {@link WorkerPool}. */
export interface PoolOptions {
  /**
   * Makes one worker. In the app: `() => new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' })`.
   */
  createWorker: () => WorkerLike;
  /** Number of workers; defaults to {@link defaultPoolSize}. */
  size?: number;
  /** Number of started workers kept in reserve to replace cancelled or crashed ones; defaults to `size`. */
  spares?: number;
}

/** One job for the pool. */
export interface Job {
  /** The handler's name, as the worker registered it. */
  task: string;
  /** The handler's input; it must survive structured cloning. */
  payload?: unknown;
  /** Buffers inside `payload` to move to the worker instead of copying. They are detached afterwards. */
  transfer?: Transferable[];
}

/** Options for one run. */
export interface RunOptions {
  /** Cancels the job, queued or running; the promise then rejects with the signal's reason. */
  signal?: AbortSignal;
  /** Called with each progress value the worker reports (by convention a fraction from 0 to 1). */
  onProgress?: (value: number) => void;
}

/** A job that failed inside its worker. `name` and `message` are the worker's error's. */
export class WorkerJobError extends Error {
  /**
   * @param name - The error's name in the worker.
   * @param message - The error's message in the worker.
   * @param task - The job's task name.
   */
  constructor(
    override readonly name: string,
    message: string,
    readonly task: string,
  ) {
    super(`${task}: ${message}`);
  }
}

/**
 * The default number of workers: one fewer than the logical processors, so the main thread keeps one,
 * at least 1 and at most 8.
 *
 * @param hardwareConcurrency - `navigator.hardwareConcurrency` (may be missing in old browsers).
 * @returns The number of workers to start.
 */
export function defaultPoolSize(hardwareConcurrency: number | undefined = globalThis.navigator?.hardwareConcurrency): number {
  const cores = Number.isFinite(hardwareConcurrency) ? Math.floor(hardwareConcurrency) : 2;
  return Math.min(8, Math.max(1, cores - 1));
}

interface Pending {
  readonly id: number;
  readonly job: Job;
  readonly options: RunOptions;
  resolve(value: unknown): void;
  reject(reason: unknown): void;
  /** Removes the abort listener. */
  cleanup(): void;
}

interface Slot {
  worker: WorkerLike;
  job: Pending | null;
}

/** A fixed-size pool of workers. Make one per kind of worker; {@link WorkerPool.terminate} when done. */
export class WorkerPool {
  /** Number of workers. */
  readonly size: number;
  /** Number of spare workers the pool keeps ready. */
  readonly spareTarget: number;
  private readonly createWorker: () => WorkerLike;
  private readonly slots: Slot[] = [];
  private readonly spareWorkers: WorkerLike[] = [];
  private readonly queue: Pending[] = [];
  private nextId = 1;
  private closed = false;

  /**
   * @param options - How to make workers, how many, and how many spares.
   * @throws `RangeError` if `size` is below 1 or `spares` below 0.
   */
  constructor(options: PoolOptions) {
    this.size = options.size ?? defaultPoolSize();
    if (!Number.isInteger(this.size) || this.size < 1) throw new RangeError(`Pool size must be at least 1, not ${this.size}`);
    this.spareTarget = options.spares ?? this.size;
    if (!Number.isInteger(this.spareTarget) || this.spareTarget < 0) {
      throw new RangeError(`Spares must be 0 or more, not ${this.spareTarget}`);
    }
    this.createWorker = options.createWorker;
    for (let i = 0; i < this.size; i++) this.slots.push(this.startSlot());
    this.refillSpares();
  }

  /** Number of spare workers ready now. */
  get spares(): number {
    return this.spareWorkers.length;
  }

  /** Number of jobs running now. */
  get running(): number {
    return this.slots.filter((s) => s.job !== null).length;
  }

  /** Number of jobs waiting for a worker. */
  get queued(): number {
    return this.queue.length;
  }

  /**
   * Runs a job on the next free worker.
   *
   * @typeParam R - The type the worker's handler returns.
   * @param job - What to run.
   * @param options - Cancellation and progress.
   * @returns The handler's result.
   * @throws The signal's reason (by default a `DOMException` named `AbortError`) if cancelled.
   * @throws {@link WorkerJobError} if the handler throws.
   * @throws `Error` if the worker crashes or the pool is terminated first.
   */
  run<R>(job: Job, options: RunOptions = {}): Promise<R> {
    if (this.closed) return Promise.reject(new Error('The worker pool has been terminated'));
    const { signal } = options;
    if (signal?.aborted) return Promise.reject(signal.reason as Error);

    return new Promise<R>((resolve, reject) => {
      const pending: Pending = {
        id: this.nextId++,
        job,
        options,
        resolve,
        reject,
        cleanup: () => signal?.removeEventListener('abort', onAbort),
      };
      const onAbort = (): void => this.cancel(pending, signal!.reason);
      signal?.addEventListener('abort', onAbort, { once: true });
      this.queue.push(pending);
      this.dispatch();
    });
  }

  /**
   * Stops every worker and rejects every queued and running job. The pool cannot be used afterwards.
   */
  terminate(): void {
    if (this.closed) return;
    this.closed = true;
    const error = new Error('The worker pool has been terminated');
    for (const slot of this.slots) {
      slot.worker.terminate();
      if (slot.job !== null) this.settle(slot.job, () => slot.job!.reject(error));
      slot.job = null;
    }
    for (const pending of this.queue.splice(0)) this.settle(pending, () => pending.reject(error));
    for (const spare of this.spareWorkers.splice(0)) spare.terminate();
  }

  /** Makes an empty slot with a new worker. */
  private startSlot(): Slot {
    const slot: Slot = { worker: this.createWorker(), job: null };
    this.wire(slot);
    return slot;
  }

  /** Routes a slot's worker's messages and crashes to the slot. */
  private wire(slot: Slot): void {
    slot.worker.onmessage = (event) => this.onReply(slot, event.data);
    slot.worker.onerror = (event) => {
      event.preventDefault();
      this.replaceWorker(slot, new Error(`Worker crashed: ${event.message || 'unknown error'}`));
    };
  }

  /** Gives queued jobs to free workers. */
  private dispatch(): void {
    for (const slot of this.slots) {
      if (this.queue.length === 0) return;
      if (slot.job !== null) continue;
      const pending = this.queue.shift()!;
      slot.job = pending;
      const message: JobMessage = { id: pending.id, task: pending.job.task, payload: pending.job.payload };
      slot.worker.postMessage(message, pending.job.transfer ?? []);
    }
  }

  private onReply(slot: Slot, reply: ReplyMessage): void {
    const pending = slot.job;
    if (pending === null || reply.id !== pending.id) return; // a late reply from a cancelled job
    if (reply.kind === 'progress') {
      pending.options.onProgress?.(reply.value);
      return;
    }
    slot.job = null;
    if (reply.kind === 'done') this.settle(pending, () => pending.resolve(reply.result));
    else this.settle(pending, () => pending.reject(new WorkerJobError(reply.name, reply.message, pending.job.task)));
    this.dispatch();
  }

  /** Cancels a job: drops it from the queue, or terminates the worker running it. */
  private cancel(pending: Pending, reason: unknown): void {
    const queuedAt = this.queue.indexOf(pending);
    if (queuedAt >= 0) {
      this.queue.splice(queuedAt, 1);
      this.settle(pending, () => pending.reject(reason));
      return;
    }
    const slot = this.slots.find((s) => s.job === pending);
    if (slot !== undefined) this.replaceWorker(slot, reason);
  }

  /**
   * Terminates a slot's worker, rejects its job with `reason`, and puts a spare (or, with none left, a
   * new worker) in its place. Then replaces the used spare.
   */
  private replaceWorker(slot: Slot, reason: unknown): void {
    if (this.closed) return;
    slot.worker.onmessage = null;
    slot.worker.onerror = null;
    slot.worker.terminate();
    const pending = slot.job;
    slot.worker = this.spareWorkers.shift() ?? this.createWorker();
    this.wire(slot);
    slot.job = null;
    if (pending !== null) this.settle(pending, () => pending.reject(reason));
    this.dispatch();
    this.refillSpares();
  }

  /** Starts spare workers until there are {@link WorkerPool.spareTarget}. A spare that crashes is dropped. */
  private refillSpares(): void {
    while (!this.closed && this.spareWorkers.length < this.spareTarget) {
      const spare = this.createWorker();
      spare.onmessage = null;
      spare.onerror = (event) => {
        event.preventDefault();
        spare.terminate();
        const at = this.spareWorkers.indexOf(spare);
        if (at >= 0) this.spareWorkers.splice(at, 1);
      };
      this.spareWorkers.push(spare);
    }
  }

  private settle(pending: Pending, finish: () => void): void {
    pending.cleanup();
    finish();
  }
}
