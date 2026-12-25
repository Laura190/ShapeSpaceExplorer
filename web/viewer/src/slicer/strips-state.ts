/**
 * The Space Slicer's strips as view state (ticket U3): what the strip panels show while the averages
 * compute, and when they are done, with restarts coalesced.
 *
 * @remarks
 * - Each request is a {@link SlicerLayout} (a pair of slice counts). Requests go through
 *   {@link LatestPerFrame} to a coalescer on the engine's pool: at most one per animation frame, the
 *   latest only, cancels at least 100 ms apart (plan U3, E3).
 * - The state says which counts it is for, so a result for counts no longer shown is dropped, and a
 *   view never draws 5 strips' shapes over 6 slices.
 * - Progress is the fraction of all shapes summed (both strips together: they are one pass).
 * - A failure is kept as a message; a cancel is not a failure.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import { errorMessage } from '../data/errors';
import { LatestPerFrame, type FrameScheduler } from '../engine/latest-per-frame';
import type { RestartCoalescer } from '../engine/restarts';
import type { SlicerLayout } from './layout';
import type { Strips } from './strips';

/** What the strip panels show. */
export type StripsState =
  | { kind: 'idle' }
  | { kind: 'computing'; nx: number; ny: number; progress: number }
  | { kind: 'done'; nx: number; ny: number; strips: Strips; ms: number }
  | { kind: 'error'; nx: number; ny: number; message: string };

/** A strips job: the layout, and where to report progress. */
export interface StripsJob {
  layout: SlicerLayout;
  onProgress: (fraction: number) => void;
}

/** Keeps {@link StripsState} for the latest requested layout; see the module's notes. */
export class StripsController {
  private readonly current = signal<StripsState>({ kind: 'idle' });
  /** The state, for the view. */
  readonly state: ReadonlySignal<StripsState> = this.current;
  /** The layout last asked for. */
  private wanted: SlicerLayout | null = null;
  private started = 0;
  private readonly frames: LatestPerFrame<StripsJob, Strips>;

  /**
   * @param coalescer - Runs a {@link StripsJob} on the engine (A's `coalescer`).
   * @param frames - The frame scheduler (`requestAnimationFrame` by default).
   * @param now - The clock, for the time taken.
   */
  constructor(
    coalescer: Pick<RestartCoalescer<StripsJob, Strips>, 'request' | 'cancel'>,
    frames?: FrameScheduler,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.frames = new LatestPerFrame(
      coalescer,
      {
        onStart: (job) => {
          if (job.layout === this.wanted) this.started = this.now();
        },
        onResult: (strips, job) => {
          if (job.layout !== this.wanted) return;
          this.current.value = { kind: 'done', nx: strips.nx, ny: strips.ny, strips, ms: this.now() - this.started };
        },
        onError: (error, job) => {
          if (job.layout !== this.wanted) return;
          this.current.value = { kind: 'error', nx: job.layout.nx, ny: job.layout.ny, message: errorMessage(error) };
        },
      },
      frames,
    );
  }

  /**
   * Shows the strips for a layout: nothing to do if they are already shown or being computed,
   * otherwise a (coalesced) request.
   *
   * @param layout - The layout to show.
   */
  show(layout: SlicerLayout): void {
    if (layout === this.wanted && this.current.value.kind !== 'idle' && this.current.value.kind !== 'error') return;
    this.wanted = layout;
    this.current.value = { kind: 'computing', nx: layout.nx, ny: layout.ny, progress: 0 };
    this.frames.request({
      layout,
      onProgress: (fraction) => {
        const s = this.current.value;
        if (layout === this.wanted && s.kind === 'computing') this.current.value = { ...s, progress: fraction };
      },
    });
  }

  /**
   * Stops computing (the tab was hidden, the engine closed): the state goes back to idle, so the next
   * {@link show} starts again.
   */
  pause(): void {
    if (this.current.value.kind === 'computing') {
      this.frames.cancel();
      this.current.value = { kind: 'idle' };
    }
  }

  /** Stops for good. */
  dispose(): void {
    this.frames.dispose();
    this.wanted = null;
  }
}
