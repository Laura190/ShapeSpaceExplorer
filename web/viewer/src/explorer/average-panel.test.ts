/**
 * Tests for the Explorer's average panel state machine (U2): selection, cancel, restart, empty, and
 * the hidden tab. The jobs are fakes driven by hand, behind a real `RestartCoalescer`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { describe, expect, it } from 'vitest';
import { RestartCoalescer } from '../engine/restarts';
import { AveragePanel, type PanelRequest } from './average-panel';
import type { Overlay, SelectionAverage } from './selection-average';

interface Pending {
  indices: Uint32Array;
  request: PanelRequest;
  resolve: (a: SelectionAverage) => void;
  reject: (e: unknown) => void;
  signal: AbortSignal;
}

const average = (indices: Uint32Array): SelectionAverage => ({
  n: indices.length,
  reference: indices[0],
  referenceOutline: { re: new Float64Array(1), im: new Float64Array(1) },
  mean: { re: new Float64Array(1), im: new Float64Array(1) },
  runnerUpGap: 1,
});

/** A panel whose average jobs wait to be resolved by the test; cancels have no gap. */
function harness(overlay?: (a: SelectionAverage, i: Uint32Array, s: AbortSignal) => Promise<Overlay>) {
  const runs: Pending[] = [];
  const coalescer = new RestartCoalescer<PanelRequest, SelectionAverage>(
    (request, signal) =>
      new Promise((resolve, reject) => {
        runs.push({ indices: request.indices, request, resolve, reject, signal });
        signal.addEventListener('abort', () => reject(signal.reason as Error));
      }),
    { gapMs: 0 },
  );
  const panel = new AveragePanel({
    average: (r) => coalescer.request(r),
    cancel: () => coalescer.cancel(),
    overlay: overlay ?? ((_a, i) => Promise.resolve({ outlines: [], shapes: i })),
  });
  return { panel, runs };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('AveragePanel', () => {
  it('starts empty, with a hint rather than an error', () => {
    const { panel } = harness();
    expect(panel.state.value).toEqual({ kind: 'empty', hidden: 0 });
  });

  it('a selection runs, reports progress, then shows the average and the overlay', async () => {
    const { panel, runs } = harness();
    const sel = Uint32Array.of(3, 4, 5);
    panel.update(sel, 2);
    expect(panel.state.value).toMatchObject({ kind: 'running', n: 3, hidden: 2, progress: { step: 'medoid' } });
    runs[0].request.onProgress({ step: 'average', fraction: 0.5 });
    expect(panel.state.value).toMatchObject({ kind: 'running', progress: { step: 'average', fraction: 0.5 } });
    runs[0].resolve(average(sel));
    await tick();
    const s = panel.state.value;
    expect(s.kind).toBe('done');
    if (s.kind === 'done') {
      expect(s.average.n).toBe(3);
      expect(s.hidden).toBe(2);
      expect(s.overlay?.shapes).toBe(sel);
    }
  });

  it('a newer selection cancels the running one; only the latest is shown', async () => {
    const { panel, runs } = harness();
    const a = Uint32Array.of(1);
    const b = Uint32Array.of(2);
    const c = Uint32Array.of(3);
    panel.update(a, 0);
    panel.update(b, 0); // queued while a is cancelled
    panel.update(c, 0); // replaces b before it starts
    await tick();
    expect(runs[0].signal.aborted).toBe(true);
    expect(runs.map((r) => Array.from(r.indices))).toEqual([[1], [3]]);
    // a late progress report from the cancelled run is ignored
    runs[0].request.onProgress({ step: 'average', fraction: 0.9 });
    expect(panel.state.value).toMatchObject({ kind: 'running', n: 1, progress: { fraction: 0 } });
    runs[1].resolve(average(c));
    await tick();
    expect(panel.state.value).toMatchObject({ kind: 'done', average: { reference: 3 } });
  });

  it('clearing the selection cancels the run and empties the panel', async () => {
    const { panel, runs } = harness();
    panel.update(Uint32Array.of(1, 2), 0);
    panel.update(new Uint32Array(0), 4);
    await tick();
    expect(runs[0].signal.aborted).toBe(true);
    expect(panel.state.value).toEqual({ kind: 'empty', hidden: 4 });
  });

  it('a failing run shows its error; a cancel does not', async () => {
    const { panel, runs } = harness();
    panel.update(Uint32Array.of(1), 0);
    runs[0].reject(new Error('disk gone'));
    await tick();
    expect(panel.state.value).toMatchObject({ kind: 'error', message: 'disk gone' });
  });

  it('a filter change that keeps the same shown selection only updates the hidden count', async () => {
    const { panel, runs } = harness();
    const sel = Uint32Array.of(1, 2);
    panel.update(sel, 0);
    runs[0].resolve(average(sel));
    await tick();
    panel.update(sel, 3);
    expect(runs).toHaveLength(1);
    expect(panel.state.value).toMatchObject({ kind: 'done', hidden: 3 });
  });

  it('while hidden, nothing runs; the latest selection runs when shown again', async () => {
    const { panel, runs } = harness();
    panel.setShown(false);
    panel.update(Uint32Array.of(1), 0);
    panel.update(Uint32Array.of(7), 0);
    expect(runs).toHaveLength(0);
    panel.setShown(true);
    await tick();
    expect(runs.map((r) => Array.from(r.indices))).toEqual([[7]]);
    panel.setShown(false);
    panel.setShown(true);
    expect(runs).toHaveLength(1);
  });

  it('hiding the tab cancels a running average; showing it again runs it again (B\'s review, finding 3)', async () => {
    const { panel, runs } = harness();
    const sel = Uint32Array.of(4, 5);
    panel.update(sel, 0);
    panel.setShown(false);
    await tick();
    expect(runs[0].signal.aborted).toBe(true);
    panel.setShown(true);
    await tick();
    expect(runs.map((r) => Array.from(r.indices))).toEqual([[4, 5], [4, 5]]);
    runs[1].resolve(average(sel));
    await tick();
    expect(panel.state.value).toMatchObject({ kind: 'done' });
    // A finished result is kept across a hide and show: nothing runs again.
    panel.setShown(false);
    panel.setShown(true);
    expect(runs).toHaveLength(2);
  });

  it('an overlay error is shown beside the average, which stays', async () => {
    const { panel, runs } = harness(() => Promise.reject(new Error('read failed')));
    const sel = Uint32Array.of(1);
    panel.update(sel, 0);
    runs[0].resolve(average(sel));
    await tick();
    await tick();
    expect(panel.state.value).toMatchObject({ kind: 'done', overlay: null, overlayError: 'read failed' });
  });

  it('dispose cancels the running job', async () => {
    const { panel, runs } = harness();
    panel.update(Uint32Array.of(1), 0);
    panel.dispose();
    await tick();
    expect(runs[0].signal.aborted).toBe(true);
  });
});
