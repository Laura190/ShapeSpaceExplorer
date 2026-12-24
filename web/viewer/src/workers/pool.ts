/**
 * A pool of Web Workers that runs jobs off the main thread (ticket E3).
 *
 * @remarks
 * - Size: `hardwareConcurrency − 1`, at least 1 and at most 8 ({@link defaultPoolSize}).
 * - {@link WorkerPool.run} returns a promise, reports progress and can be cancelled with an
 *   `AbortSignal`. Jobs wait in a first-in, first-out queue when every worker is busy.
 * - A job's payload is copied (structured clone) when the job is sent to a worker, not when
 *   {@link WorkerPool.run} is called. A change the caller makes to a queued job's payload therefore
 *   reaches the worker. A payload that cannot be cloned rejects that job only.
 * - Buffers listed in a job's `transfer` are moved to the worker, not copied: afterwards they are
 *   detached on the main thread (`byteLength` 0) and must not be used there again.
 * - **Cancelling a running job terminates its worker** and puts another in its place. A worker
 *   busy in a long loop (E6's medoid, for example) never reads a "cancel" message, so asking it to stop
 *   could take as long as the job; `terminate()` frees it at once. The same happens when a worker
 *   crashes, or sends a reply that cannot be read (`messageerror`).
 * - **A worker that cannot start stops the pool.** Each worker says "ready" once its script has
 *   loaded ({@link serveTasks}). If a worker crashes before that, its script cannot load (a missing
 *   file, a Content Security Policy block, an error at the top level), and every replacement would
 *   fail the same way. So the pool terminates itself and rejects every job with
 *   {@link WorkerStartError}, instead of starting workers without end. This also applies to a spare
 *   that is put into a slot while it is still loading (as after two quick cancels): if that thread
 *   fails to start, for whatever reason, the pool stops for good and the caller must make a new one.
 * - **Warm spares:** the pool keeps already-started workers in reserve (by default one per slot), so a
 *   replacement is ready at once instead of waiting 15-60 ms or more for a browser to start a worker
 *   (`briefs/week-02/B-engineering-log.md`, E3). A used spare is replaced in the background. Spares are
 *   idle threads: they cost memory (a few MB each), not processor time. With the defaults a pool runs
 *   `2 × size` threads in the steady state: 16 on a machine with 9 or more logical processors, per
 *   pool. Just after every job has been cancelled there are briefly about `3 × size`, while the
 *   cancelled threads are torn down. Pass a smaller `spares` for pools whose jobs are rarely
 *   cancelled. A ready spare that crashes is replaced, like a used one, but at most
 *   {@link WorkerPool.spareTarget} times a minute ({@link SPARE_CRASH_WINDOW_MS}): a worker that always
 *   crashes soon after "ready" (out of memory on a small machine, say) would otherwise be restarted
 *   without end. Past the cap the pool runs with fewer spares until the next replacement refills them.
 * - **Spares wait for the slots.** New spares are started only once every slot's worker is ready, at
 *   creation and after a replacement, and a replacement takes a ready spare before one still loading.
 *   Starting spares while a slot's replacement is still loading made them compete for the processors:
 *   a second cancel straight after the first then took 120-230 ms in Chromium to free its workers
 *   (`briefs/week-03/B-engineering-log.md`, E3 follow-up).
 * - A cancelled job rejects with the signal's reason: an `AbortError` `DOMException` for a plain
 *   `abort()`, or whatever was passed to `abort(reason)`.
 *
 * Workers run {@link serveTasks} from `./worker-runtime`; see `src/check/test.worker.ts`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (week 3): spares wait
 * for the slots' workers to be ready, and ready spares are used first. 2026-12-23, after A's review:
 * a ready spare that crashes is replaced.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A: those replacements are capped
 * per minute (A's second-round nit on #43, lost with `a-week3-docs`; week-6 log).
 */
import type { JobMessage, ReplyMessage } from './protocol';

/** The part of `Worker` the pool uses, so unit tests can pass a fake. */
export interface WorkerLike {
  postMessage(message: JobMessage, transfer: Transferable[]): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<ReplyMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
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
  /** The clock, in milliseconds, for the cap on replacing crashed spares; `performance.now` by default. */
  now?: () => number;
}

/** The window of the cap on replacing ready spares that crash: at most `spareTarget` replacements in it. */
export const SPARE_CRASH_WINDOW_MS = 60_000;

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

/** The pool's workers cannot start, so the pool has stopped. Every job rejects with this. */
export class WorkerStartError extends Error {
  override readonly name = 'WorkerStartError';

  /** @param detail - What the browser reported for the failed worker. */
  constructor(detail: string) {
    super(`The workers cannot start (${detail}); the worker pool has stopped`);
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
  private readonly now: () => number;
  /** When ready spares crashed and were replaced, within the last {@link SPARE_CRASH_WINDOW_MS}. */
  private readonly spareCrashes: number[] = [];
  private readonly slots: Slot[] = [];
  private readonly spareWorkers: WorkerLike[] = [];
  /** Workers that have said "ready". */
  private readonly readyWorkers = new WeakSet<WorkerLike>();
  /** Why the pool stopped, once it has. */
  private stopReason: Error | null = null;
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
    this.now = options.now ?? (() => performance.now());
    for (let i = 0; i < this.size; i++) this.slots.push(this.startSlot());
    this.refillSpares();
  }

  /** Number of spare workers ready now. */
  get spares(): number {
    return this.spareWorkers.length;
  }

  /** Number of spare workers that have loaded and said "ready". */
  get readySpares(): number {
    return this.spareWorkers.filter((w) => this.readyWorkers.has(w)).length;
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
   * @throws `DataCloneError` (a `DOMException`) if the payload cannot be cloned or a buffer in
   * `transfer` is already detached.
   * @throws `Error` if the worker crashes or the pool is terminated first.
   * @throws {@link WorkerStartError} if the pool's workers cannot start.
   */
  run<R>(job: Job, options: RunOptions = {}): Promise<R> {
    if (this.closed) return Promise.reject(this.stopReason ?? new Error('The worker pool has been terminated'));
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
    this.stop(new Error('The worker pool has been terminated'));
  }

  /** Stops every worker and rejects every job with `error`. */
  private stop(error: Error): void {
    if (this.closed) return;
    this.closed = true;
    this.stopReason = error;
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
      const detail = event.message || 'unknown error';
      if (!this.readyWorkers.has(slot.worker)) this.stop(new WorkerStartError(detail));
      else this.replaceWorker(slot, new Error(`Worker crashed: ${detail}`));
    };
    slot.worker.onmessageerror = () => this.replaceWorker(slot, new Error('A reply from the worker could not be read'));
  }

  /** Gives queued jobs to free workers. A job whose message cannot be sent rejects, and the slot stays free. */
  private dispatch(): void {
    for (;;) {
      if (this.closed || this.queue.length === 0) return;
      const slot = this.slots.find((s) => s.job === null);
      if (slot === undefined) return;
      const pending = this.queue.shift()!;
      const message: JobMessage = { id: pending.id, task: pending.job.task, payload: pending.job.payload };
      try {
        slot.worker.postMessage(message, pending.job.transfer ?? []);
        slot.job = pending;
      } catch (error) {
        this.settle(pending, () => pending.reject(error));
      }
    }
  }

  private onReply(slot: Slot, reply: ReplyMessage): void {
    if (reply.kind === 'ready') {
      this.readyWorkers.add(slot.worker);
      this.refillSpares(); // waits for every slot's worker to be ready
      return;
    }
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
    slot.worker.onmessageerror = null;
    slot.worker.terminate();
    const pending = slot.job;
    slot.worker = this.takeSpare() ?? this.createWorker();
    this.wire(slot);
    slot.job = null;
    if (pending !== null) this.settle(pending, () => pending.reject(reason));
    this.dispatch();
    this.refillSpares();
  }

  /** Removes and returns a spare: the first one that is ready, else the first still loading, else none. */
  private takeSpare(): WorkerLike | undefined {
    if (this.spareWorkers.length === 0) return undefined;
    const ready = this.spareWorkers.findIndex((w) => this.readyWorkers.has(w));
    return this.spareWorkers.splice(Math.max(ready, 0), 1)[0];
  }

  /**
   * Starts spare workers until there are {@link WorkerPool.spareTarget}, but only once every slot's
   * worker is ready, so spares never slow down the loading of a worker that has jobs to run. Called
   * again whenever a slot's worker says "ready". A spare that crashes before it is ready stops the pool,
   * as a slot's worker would; one that crashes later is dropped and replaced, within the cap
   * ({@link WorkerPool.mayReplaceCrashedSpare}).
   */
  private refillSpares(): void {
    if (!this.slots.every((s) => this.readyWorkers.has(s.worker))) return;
    while (!this.closed && this.spareWorkers.length < this.spareTarget) {
      const spare = this.createWorker();
      const drop = (): void => {
        spare.terminate();
        const at = this.spareWorkers.indexOf(spare);
        // Already dropped (a messageerror, then an error, from the same spare): count and refill once (B's review of #104).
        if (at < 0) return;
        this.spareWorkers.splice(at, 1);
        if (this.mayReplaceCrashedSpare()) this.refillSpares(); // does nothing until every slot's worker is ready
      };
      spare.onmessage = (event) => {
        if (event.data.kind === 'ready') this.readyWorkers.add(spare);
      };
      spare.onerror = (event) => {
        event.preventDefault();
        if (this.readyWorkers.has(spare)) drop();
        else this.stop(new WorkerStartError(event.message || 'unknown error'));
      };
      spare.onmessageerror = drop;
      this.spareWorkers.push(spare);
    }
  }

  /**
   * Whether a ready spare that crashed may be replaced now: at most {@link WorkerPool.spareTarget}
   * times in {@link SPARE_CRASH_WINDOW_MS}. Counts the replacement when it allows one.
   */
  private mayReplaceCrashedSpare(): boolean {
    const t = this.now();
    while (this.spareCrashes.length > 0 && this.spareCrashes[0] <= t - SPARE_CRASH_WINDOW_MS) this.spareCrashes.shift();
    if (this.spareCrashes.length >= this.spareTarget) return false;
    this.spareCrashes.push(t);
    return true;
  }

  private settle(pending: Pending, finish: () => void): void {
    pending.cleanup();
    finish();
  }
}
