/**
 * The Explorer's average panel as a state machine (ticket U2), apart from drawing, so it can be tested
 * without a browser.
 *
 * @remarks
 * - **States:** `empty` (nothing selected and shown: a hint, not an error), `running` (with the step
 *   and its progress), `done` (the average, then the overlay once it is read), `error`.
 * - **Restarts:** each selection change asks the coalescer for a new run. Selections change once per
 *   lasso or click, not every frame, so this needs no `LatestPerFrame` in front. The latest wins; a run it
 *   replaces or cancels (SupersededError, AbortError) changes nothing. Cancels are at least 100 ms
 *   apart (plan E3), by the coalescer.
 * - **Only while shown** (U1 view rule): hiding the tab cancels a running average (it would share the
 *   pool with the shown view's jobs); changes while hidden are remembered, and the latest is computed
 *   when the tab is shown again. *Changed 2026-12-24 after B's review of U2 (finding 3).*
 * - **An error stays** until the selection changes: running the same
 *   selection again would fail the same way (for example a folder that was moved).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import { isCancel } from '../engine/latest-per-frame';
import type { AverageProgress, Overlay, SelectionAverage } from './selection-average';

/** What the panel shows. */
export type PanelState =
  | { kind: 'empty'; hidden: number }
  | { kind: 'running'; n: number; hidden: number; progress: AverageProgress }
  | { kind: 'done'; hidden: number; average: SelectionAverage; overlay: Overlay | null; overlayError: string | null }
  | { kind: 'error'; n: number; hidden: number; message: string };

/** One run's input. */
export interface PanelRequest {
  indices: Uint32Array;
  onProgress: (p: AverageProgress) => void;
}

/** What the panel runs: the average (through a coalescer) and the overlay. */
export interface PanelJobs {
  /** Requests an average; the latest request wins (a `RestartCoalescer`'s `request`). */
  average: (request: PanelRequest) => Promise<SelectionAverage>;
  /** Cancels the running average and drops a queued one. */
  cancel: () => void;
  /** Reads and aligns the overlay's outlines. */
  overlay: (average: SelectionAverage, indices: Uint32Array, signal: AbortSignal) => Promise<Overlay>;
}

/** The panel's state, driven by {@link AveragePanel.update} and {@link AveragePanel.setShown}. */
export class AveragePanel {
  private readonly current = signal<PanelState>({ kind: 'empty', hidden: 0 });
  /** What the panel shows. */
  readonly state: ReadonlySignal<PanelState> = this.current;
  private shown = true;
  /** The latest selection, and whether it is computed (or being computed). */
  private wanted: { indices: Uint32Array; hidden: number } = { indices: new Uint32Array(0), hidden: 0 };
  private started: Uint32Array | null = null;
  private run = 0;
  private overlayController: AbortController | null = null;

  constructor(private readonly jobs: PanelJobs) {}

  /**
   * A new selection (the store's `selectedVisible` and `hiddenSelected`).
   *
   * @param indices - The selected shapes that are shown, ascending. Not written to.
   * @param hidden - Selected shapes hidden by the filters.
   */
  update(indices: Uint32Array, hidden: number): void {
    this.wanted = { indices, hidden };
    if (this.shown) this.start();
  }

  /**
   * The Explorer tab was shown or hidden.
   *
   * @param shown - Whether it is the active tab.
   */
  setShown(shown: boolean): void {
    if (this.shown === shown) return;
    this.shown = shown;
    if (!shown) {
      const s = this.current.value;
      if (s.kind === 'running') {
        // Cancel, and forget it was started, so showing the tab runs it again.
        this.run++;
        this.jobs.cancel();
        this.started = null;
      }
      return;
    }
    if (this.started !== this.wanted.indices) this.start();
  }

  /** Stops everything (the panel is unmounted). */
  dispose(): void {
    this.run++;
    this.jobs.cancel();
    this.overlayController?.abort();
  }

  private start(): void {
    const { indices, hidden } = this.wanted;
    if (this.started === indices) {
      // Same selection, only the hidden count changed (or nothing): keep the result.
      const s = this.current.value;
      if (s.hidden !== hidden) this.current.value = { ...s, hidden };
      return;
    }
    this.started = indices;
    const run = ++this.run;
    this.overlayController?.abort();
    this.overlayController = null;
    if (indices.length === 0) {
      this.jobs.cancel();
      this.current.value = { kind: 'empty', hidden };
      return;
    }
    const n = indices.length;
    this.current.value = { kind: 'running', n, hidden, progress: { step: 'medoid', fraction: 0 } };
    const onProgress = (progress: AverageProgress): void => {
      if (run !== this.run) return;
      this.current.value = { kind: 'running', n, hidden: this.wanted.hidden, progress };
    };
    this.jobs.average({ indices, onProgress }).then(
      (average) => {
        if (run !== this.run) return;
        this.current.value = { kind: 'done', hidden: this.wanted.hidden, average, overlay: null, overlayError: null };
        this.startOverlay(run, average, indices);
      },
      (error: unknown) => {
        if (run !== this.run || isCancel(error)) return;
        this.current.value = { kind: 'error', n, hidden: this.wanted.hidden, message: error instanceof Error ? error.message : String(error) };
      },
    );
  }

  private startOverlay(run: number, average: SelectionAverage, indices: Uint32Array): void {
    const controller = new AbortController();
    this.overlayController = controller;
    this.jobs.overlay(average, indices, controller.signal).then(
      (overlay) => {
        const s = this.current.value;
        if (run === this.run && s.kind === 'done') this.current.value = { ...s, overlay };
      },
      (error: unknown) => {
        const s = this.current.value;
        if (run !== this.run || isCancel(error) || s.kind !== 'done') return;
        this.current.value = { ...s, overlayError: error instanceof Error ? error.message : String(error) };
      },
    );
  }
}
