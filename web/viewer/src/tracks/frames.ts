/**
 * The Track Viewer's frame state (ticket U4): the current frame of a track, stepping, and play/pause.
 *
 * @remarks
 * - Frames are positions in the track, 0-based here and shown 1-based: "frame 12 of 41" (plan Q1:
 *   frames have gaps in time, so there is no time axis).
 * - **Stepping** stays inside the track: back from the first frame and on from the last do nothing,
 *   as MATLAB's slider stops at its ends.
 * - **Play** steps on every {@link PLAY_INTERVAL_MS} and **stops at the last frame**. Play from the
 *   last frame starts again from the first. Any step, a jump or a new track pauses it.
 * - The timer is injected, so the tests run without waiting.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { signal, type ReadonlySignal } from '@preact/signals';

/** Time between frames while playing: 5 frames a second. */
export const PLAY_INTERVAL_MS = 200;

/** What the player needs of a clock (`window`'s by default). */
export interface Clock {
  setInterval(run: () => void, ms: number): number;
  clearInterval(id: number): void;
}

/** The frame and whether it is playing. */
export interface FrameState {
  /** Frames in the track (0 when there is no track). */
  n: number;
  /** The current frame, 0-based. */
  frame: number;
  playing: boolean;
}

/** "frame 12 of 41", 1-based, for the label. */
export const frameLabel = (s: FrameState): string => (s.n === 0 ? 'no track' : `frame ${s.frame + 1} of ${s.n}`);

/** One track's frames. */
export class FramePlayer {
  private readonly current = signal<FrameState>({ n: 0, frame: 0, playing: false });
  private timer: number | null = null;

  /**
   * @param onFrame - Called with each new frame (the store keeps it in the hash).
   * @param clock - The timer.
   */
  constructor(
    private readonly onFrame: (frame: number) => void = () => {},
    private readonly clock: Clock = window,
  ) {}

  /** The state, as a signal for views. */
  get state(): ReadonlySignal<FrameState> {
    return this.current;
  }

  /**
   * Shows a track (paused). This does not call `onFrame`: the track and frame come from the settings,
   * and a report here could arrive after the user has already chosen another track (effects run after
   * paint) and overwrite that choice.
   *
   * @param n - Its number of frames.
   * @param frame - The frame to show; clamped into the track.
   */
  load(n: number, frame = 0): void {
    this.stopTimer();
    this.set({ n, frame: clamp(frame, n), playing: false }, false);
  }

  /**
   * Goes to a frame and pauses.
   *
   * @param frame - 0-based; clamped into the track.
   */
  go(frame: number): void {
    this.stopTimer();
    this.set({ ...this.current.value, frame: clamp(frame, this.current.value.n), playing: false });
  }

  /**
   * Steps and pauses.
   *
   * @param by - +1 for the next frame, −1 for the previous.
   */
  step(by: number): void {
    this.go(this.current.value.frame + by);
  }

  /** Plays from the current frame (from the first if at the end). */
  play(): void {
    const s = this.current.value;
    if (s.n <= 1 || s.playing) return;
    this.set({ ...s, frame: s.frame >= s.n - 1 ? 0 : s.frame, playing: true });
    this.timer = this.clock.setInterval(() => this.tick(), PLAY_INTERVAL_MS);
  }

  /** Pauses. */
  pause(): void {
    this.stopTimer();
    if (this.current.value.playing) this.set({ ...this.current.value, playing: false });
  }

  /** Play or pause. */
  toggle(): void {
    if (this.current.value.playing) this.pause();
    else this.play();
  }

  /** Stops the timer for good (when the view goes). */
  dispose(): void {
    this.stopTimer();
  }

  private tick(): void {
    const s = this.current.value;
    const next = s.frame + 1;
    if (next >= s.n - 1) {
      this.stopTimer();
      this.set({ ...s, frame: s.n - 1, playing: false });
    } else this.set({ ...s, frame: next });
  }

  private set(next: FrameState, notify = true): void {
    const changed = next.frame !== this.current.value.frame;
    this.current.value = next;
    if (notify && changed && next.n > 0) this.onFrame(next.frame);
  }

  private stopTimer(): void {
    if (this.timer !== null) this.clock.clearInterval(this.timer);
    this.timer = null;
  }
}

const clamp = (frame: number, n: number): number => (n === 0 ? 0 : Math.min(n - 1, Math.max(0, Math.round(frame))));
