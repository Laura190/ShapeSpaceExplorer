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
 * - **Asking first** (R1): when `jobs.check` says a selection is costly (`explorer/limits.ts`), the
 *   panel waits in `asking` (the view shows a dialog) for {@link AveragePanel.choose}: run it exactly,
 *   run a fixed-seed sample (its result carries `sampled`, shown as "approximate (N of M)"), or cancel
 *   (`declined`, from which {@link AveragePanel.reconsider} asks again). Hiding the tab while asking
 *   forgets the question; showing it again asks again.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1): asking first.
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import { errorMessage } from '../data/errors';
import { isCancel } from '../engine/latest-per-frame';
import { DEFAULT_SAMPLE_SEED, sampleIndices } from '../engine/stream-mean';
import type { Projection } from './limits';
import type { AverageProgress, Overlay, Sampled, SelectionAverage } from './selection-average';

/** What the panel asks about a costly selection: its projection, and the sample it would offer. */
export interface Ask {
  projection: Projection;
  /** Shapes in the sample offered (fixed seed). */
  sampleSize: number;
  /** The sample's projected seconds. */
  sampleSeconds: number;
}

/** A finished average; `sampled` when it was computed over a fixed-seed sample of the selection. */
export type PanelAverage = SelectionAverage & { sampled?: Sampled };

/** The user's answer to the dialog. */
export type Choice = 'exact' | 'sample' | 'cancel';

/** What the panel shows. */
export type PanelState =
  | { kind: 'empty'; hidden: number }
  | { kind: 'asking'; n: number; hidden: number; ask: Ask }
  | { kind: 'declined'; n: number; hidden: number; ask: Ask }
  | { kind: 'running'; n: number; hidden: number; progress: AverageProgress; sampled?: Sampled }
  | { kind: 'done'; hidden: number; average: PanelAverage; overlay: Overlay | null; overlayError: string | null }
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
  /** R1: what to ask before averaging these shapes, or `null` to run at once. Omitted: never ask. */
  check?: (indices: Uint32Array) => Ask | null;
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
      if (s.kind === 'asking') {
        // Forget the question: showing the tab asks again.
        this.run++;
        this.started = null;
        return;
      }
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
    const ask = this.jobs.check?.(indices) ?? null;
    if (ask !== null) {
      // Stop whatever ran for the last selection: the new one replaces it, as a run would.
      this.jobs.cancel();
      this.current.value = { kind: 'asking', n: indices.length, hidden, ask };
      return;
    }
    this.runAverage(run, indices);
  }

  /**
   * The answer to the dialog (R1). Does nothing unless the panel is asking.
   *
   * @param choice - Run the whole selection, run the sample offered, or cancel.
   */
  choose(choice: Choice): void {
    const s = this.current.value;
    const indices = this.started;
    if (s.kind !== 'asking' || indices === null) return;
    if (choice === 'cancel') {
      this.current.value = { kind: 'declined', n: s.n, hidden: s.hidden, ask: s.ask };
      return;
    }
    const run = ++this.run;
    if (choice === 'exact') {
      this.runAverage(run, indices);
      return;
    }
    const count = s.ask.sampleSize;
    this.runAverage(run, indices, { members: sampleIndices(indices, count, DEFAULT_SAMPLE_SEED), sampled: { count, of: indices.length, seed: DEFAULT_SAMPLE_SEED } });
  }

  /** After a cancel, asks again (the view's "Choose again" button). */
  reconsider(): void {
    const s = this.current.value;
    if (s.kind === 'declined') this.current.value = { kind: 'asking', n: s.n, hidden: s.hidden, ask: s.ask };
  }

  /**
   * Averages the selection, or a sample of it, then reads the overlay (over the whole selection).
   *
   * @param run - This run's number.
   * @param indices - The selection.
   * @param sample - The sample to average instead, and its label.
   */
  private runAverage(run: number, indices: Uint32Array, sample?: { members: Uint32Array; sampled: Sampled }): void {
    const n = indices.length;
    const sampled = sample?.sampled;
    const extra = sampled === undefined ? {} : { sampled };
    this.current.value = { kind: 'running', n, hidden: this.wanted.hidden, progress: { step: 'medoid', fraction: 0 }, ...extra };
    const onProgress = (progress: AverageProgress): void => {
      if (run !== this.run) return;
      this.current.value = { kind: 'running', n, hidden: this.wanted.hidden, progress, ...extra };
    };
    this.jobs.average({ indices: sample?.members ?? indices, onProgress }).then(
      (result) => {
        if (run !== this.run) return;
        const average: PanelAverage = { ...result, ...extra };
        this.current.value = { kind: 'done', hidden: this.wanted.hidden, average, overlay: null, overlayError: null };
        this.startOverlay(run, average, indices);
      },
      (error: unknown) => {
        if (run !== this.run || isCancel(error)) return;
        this.current.value = { kind: 'error', n, hidden: this.wanted.hidden, message: errorMessage(error) };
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
        this.current.value = { ...s, overlayError: errorMessage(error) };
      },
    );
  }
}
