/**
 * Restarts for long jobs, coalesced (ticket E5; plan E3's rule): a new request cancels the job that
 * is running, and while that job is being cancelled a still newer request replaces any queued one,
 * so only the latest runs.
 *
 * @remarks
 * - **Cancels at least 100 ms apart** (the project owner's rule, plan E3): a second cancel on a pool
 *   within 100 ms of the first can take up to 150 ms to free its worker. A request that arrives sooner
 *   waits to cancel until 100 ms after the last cancel; if the running job finishes first, the
 *   request starts at once without any cancel.
 * - The rule is per pool. Give every coalescer that runs jobs on the same pool the same
 *   {@link CancelSpacing}.
 * - A request replaced before it started rejects with {@link SupersededError}. The running job's
 *   request rejects with whatever the job rejects with when aborted (the pool's `AbortError`).
 *
 * @example
 * ```ts
 * const means = new RestartCoalescer((indices: number[], signal) =>
 *   streamShapeMean(pool, source, layout, reference, indices, { signal }));
 * selection.subscribe((indices) => means.request(indices).then(show, ignoreCancels));
 * ```
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 */

/** A request that a newer one replaced before it started. */
export class SupersededError extends Error {
  override readonly name = 'SupersededError';

  constructor() {
    super('A newer request replaced this one before it started');
  }
}

/** When a pool's jobs were last cancelled; share one between the coalescers of a pool. */
export interface CancelSpacing {
  /** The time of the last cancel, from the coalescer's clock (`-Infinity` for never). */
  last: number;
}

/** How to build a {@link RestartCoalescer}. */
export interface CoalescerOptions {
  /** Shortest time between two cancels, in milliseconds; default 100. */
  gapMs?: number;
  /** Shared with the pool's other coalescers; by default this coalescer's own. */
  spacing?: CancelSpacing;
  /** The clock, in milliseconds; default `Date.now`. */
  now?: () => number;
}

interface Queued<P, R> {
  params: P;
  resolve: (value: R) => void;
  reject: (reason: unknown) => void;
}

/** Runs the latest request only, cancelling at most once every `gapMs`; see the module's notes. */
export class RestartCoalescer<P, R> {
  readonly gapMs: number;
  private readonly spacing: CancelSpacing;
  private readonly now: () => number;
  private current: AbortController | null = null;
  private queued: Queued<P, R> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * @param run - Starts a job; it must reject soon after `signal` aborts.
   * @param options - The gap, the shared spacing and the clock.
   * @throws `RangeError` if `gapMs` is negative.
   */
  constructor(
    private readonly run: (params: P, signal: AbortSignal) => Promise<R>,
    options: CoalescerOptions = {},
  ) {
    this.gapMs = options.gapMs ?? 100;
    if (!(this.gapMs >= 0)) throw new RangeError(`The gap must be 0 ms or more, not ${this.gapMs}`);
    this.spacing = options.spacing ?? { last: -Infinity };
    this.now = options.now ?? Date.now;
  }

  /** Whether a job is running (perhaps being cancelled). */
  get busy(): boolean {
    return this.current !== null;
  }

  /** Whether a request is waiting for the running job to end. */
  get waiting(): boolean {
    return this.queued !== null;
  }

  /**
   * Asks for a job with `params`: starts it now if nothing runs, otherwise queues it in place of any
   * queued request and cancels the running job (no sooner than the gap allows).
   *
   * @param params - The job's input.
   * @returns The job's result.
   * @throws {@link SupersededError} if a newer request replaces this one before it starts; what the job
   * throws otherwise, including the abort reason if it is cancelled.
   */
  request(params: P): Promise<R> {
    return new Promise<R>((resolve, reject) => {
      this.queued?.reject(new SupersededError());
      this.queued = { params, resolve, reject };
      if (this.current === null) this.startQueued();
      else this.cancelSoon();
    });
  }

  /**
   * Drops the queued request (it rejects with {@link SupersededError}) and cancels the running job,
   * no sooner than the gap allows.
   */
  cancel(): void {
    this.queued?.reject(new SupersededError());
    this.queued = null;
    if (this.current !== null) this.cancelSoon();
  }

  private startQueued(): void {
    const job = this.queued;
    if (job === null) return;
    this.queued = null;
    const controller = new AbortController();
    this.current = controller;
    let started: Promise<R>;
    try {
      started = this.run(job.params, controller.signal);
    } catch (error) {
      started = Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    started.then(job.resolve, job.reject).finally(() => {
      if (this.current !== controller) return;
      this.current = null;
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.startQueued();
    });
  }

  /** Cancels the running job now, or as soon as the gap allows; once per job. */
  private cancelSoon(): void {
    if (this.current === null || this.current.signal.aborted || this.timer !== null) return;
    const wait = this.spacing.last + this.gapMs - this.now();
    if (wait <= 0) this.abortCurrent();
    else this.timer = setTimeout(() => this.abortCurrent(), wait);
  }

  private abortCurrent(): void {
    this.timer = null;
    if (this.current === null || this.current.signal.aborted) return;
    this.spacing.last = this.now();
    this.current.abort();
  }
}
