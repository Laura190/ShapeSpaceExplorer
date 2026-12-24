/**
 * At most one request per animation frame, only the latest kept (plan U3; E3's pool rule), in front of
 * A's {@link RestartCoalescer}, which keeps cancels on a pool at least 100 ms apart.
 *
 * @remarks
 * For anything that changes on every input event (a slider dragged, a lasso drawn): call
 * {@link LatestPerFrame.request} as often as you like. On the next frame the latest parameters go to the
 * coalescer, which cancels the running job (no sooner than its gap allows) and runs only the newest.
 * Results arrive at `onResult`, for the parameters that produced them, so a view can tell whether they
 * are still current. Cancels and replaced requests (`AbortError`, {@link SupersededError}) are expected
 * and not reported; anything else goes to `onError`.
 *
 * Shared by U3 (slice counts) and, if it needs it, U2 (selection changes).
 *
 * @example
 * ```ts
 * const strips = new LatestPerFrame(coalescer(computeStrips), {
 *   onResult: (result, params) => show(result, params),
 *   onError: (error) => showProblem(error),
 * });
 * slider.oninput = () => strips.request({ nx: slider.valueAsNumber, ny });
 * ```
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { SupersededError, type RestartCoalescer } from './restarts';

/** What a {@link LatestPerFrame} reports to. */
export interface LatestPerFrameHandlers<P, R> {
  /** A job finished; `params` are the ones it ran with. */
  onResult: (result: R, params: P) => void;
  /** A job failed for a reason other than being cancelled or replaced. */
  onError?: (error: unknown, params: P) => void;
  /** A request was handed to the coalescer (so a job for it is running or queued). */
  onStart?: (params: P) => void;
}

/** The frame scheduler; the browser's by default. Tests pass their own. */
export interface FrameScheduler {
  request: (callback: () => void) => number;
  cancel: (handle: number) => void;
}

const browserFrames = (): FrameScheduler => ({
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
});

/**
 * Whether an error only means a job was cancelled or replaced.
 *
 * @param error - What a job rejected with.
 * @returns `true` for {@link SupersededError} and `AbortError`.
 */
export function isCancel(error: unknown): boolean {
  return error instanceof SupersededError || (error instanceof Error && error.name === 'AbortError') || (error instanceof DOMException && error.name === 'AbortError');
}

/** Sends the latest request once per animation frame to a {@link RestartCoalescer}; see the module's notes. */
export class LatestPerFrame<P, R> {
  private pending: { params: P } | null = null;
  private frame: number | null = null;
  private disposed = false;
  private readonly frames: FrameScheduler;

  /**
   * @param coalescer - Runs the jobs; its gap keeps cancels on the pool apart.
   * @param handlers - Where results and errors go.
   * @param frames - The frame scheduler (`requestAnimationFrame` by default).
   */
  constructor(
    private readonly coalescer: Pick<RestartCoalescer<P, R>, 'request' | 'cancel'>,
    private readonly handlers: LatestPerFrameHandlers<P, R>,
    frames?: FrameScheduler,
  ) {
    this.frames = frames ?? browserFrames();
  }

  /** Whether a request is waiting for the next frame. */
  get scheduled(): boolean {
    return this.frame !== null;
  }

  /**
   * Asks for a job with `params`, replacing any request still waiting for the frame.
   *
   * @param params - The job's input.
   */
  request(params: P): void {
    if (this.disposed) return;
    this.pending = { params };
    if (this.frame === null) this.frame = this.frames.request(() => this.flush());
  }

  /** Drops a waiting request and cancels the running job (no sooner than the coalescer's gap). */
  cancel(): void {
    this.dropFrame();
    this.coalescer.cancel();
  }

  /** Cancels everything and ignores any result still to come. */
  dispose(): void {
    this.cancel();
    this.disposed = true;
  }

  private dropFrame(): void {
    if (this.frame !== null) this.frames.cancel(this.frame);
    this.frame = null;
    this.pending = null;
  }

  private flush(): void {
    this.frame = null;
    const job = this.pending;
    this.pending = null;
    if (job === null || this.disposed) return;
    const { params } = job;
    this.handlers.onStart?.(params);
    this.coalescer.request(params).then(
      (result) => {
        if (!this.disposed) this.handlers.onResult(result, params);
      },
      (error: unknown) => {
        if (!this.disposed && !isCancel(error)) this.handlers.onError?.(error, params);
      },
    );
  }
}
