/**
 * The Explorer's average panel (ticket U2): the selection's average with its reference shape (the
 * medoid) and the selected outlines behind, with SVG, PNG and CSV exports. The logic is in
 * `explorer/average-panel.ts` and `explorer/selection-average.ts`; this draws it.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): the average and the
 * outline reading are named on the status strip while they run.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket R1): a costly selection
 * asks first ({@link CostDialog}: time in seconds and memory in MB, then run it, use a fixed-seed sample,
 * or cancel); a sampled average is labelled "approximate (N of M)" here and in the SVG, PNG and CSV.
 */
import { useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { readTrackColumns } from '../data/bundle';
import { errorMessage } from '../data/errors';
import { AveragePanel, type Ask, type Choice, type PanelRequest } from '../explorer/average-panel';
import { approximateLabel, DEFAULT_LIMITS, formatMB, formatSeconds, needsAsking, projectAverage, sampleSizeFor, type AskLimits, type CostContext } from '../explorer/limits';
import { describeFilters, figureSvg, selectionCsv } from '../explorer/export';
import { svgToPng } from '../explorer/save';
import { download, downloadText } from './download';
import { averageSelection, overlayOutlines, type SelectionAverage } from '../explorer/selection-average';
import { startActivity } from '../status/activity';
import { coalescer, engine } from '../store/engine';
import { activeTab, filters, groups, hiddenSelected, ready, selectedVisible } from '../store/store';

const fmt = new Intl.NumberFormat('en-GB');
const message = errorMessage;
const SIZE = { width: 360, height: 360 };

/**
 * The thresholds. A test lowers them before the page loads (`window.__SSE_LIMITS__ = { seconds: 0 }`,
 * the e2e test's init script); nothing in the viewer sets it.
 */
const limits = (): AskLimits => (globalThis as { __SSE_LIMITS__?: AskLimits }).__SSE_LIMITS__ ?? DEFAULT_LIMITS;

/** What a selection is projected to cost, if it is enough to ask first (R1). */
function checkCost(indices: Uint32Array): Ask | null {
  const e = engine.peek();
  if (e === null || indices.length < 2) return null;
  const outlineBytes = e.layout.pointsPerOutline * 2 * 4;
  const context: CostContext = {
    poolSize: e.pool.size,
    outlineBytes,
    chunkBytes: Math.max(...e.layout.chunks.map((c) => c.count)) * outlineBytes,
    chunks: e.layout.chunks.length,
    budgetBytes: e.outlines.budgetBytes,
  };
  const projection = projectAverage(indices.length, context);
  if (!needsAsking(projection, limits())) return null;
  const sampleSize = sampleSizeFor(indices.length, context);
  return { projection, sampleSize, sampleSeconds: projectAverage(sampleSize, context).seconds };
}

/** A file-name-safe version of the dataset id. */
const safe = (text: string): string => text.replace(/[^A-Za-z0-9._-]+/g, '-');

export function AverageView() {
  const showOverlay = useSignal(true);
  const showReference = useSignal(true);
  const showAverage = useSignal(true);
  const exportError = useSignal<string | null>(null);

  const panel = useMemo(() => {
    const averages = coalescer((request: PanelRequest, signal, e) => {
      const b = ready.peek();
      if (b === null) return Promise.reject(new Error('No bundle is open'));
      return averageSelection({ pool: e.pool, source: e.source, layout: e.layout, score: b.points.score, dims: b.points.dims }, request.indices, {
        signal,
        onProgress: request.onProgress,
      });
    }, undefined, 'Averaging the selection');
    return new AveragePanel({
      average: (request) => averages.request(request),
      cancel: () => averages.cancel(),
      check: checkCost,
      overlay: (average: SelectionAverage, indices, signal) => {
        const e = engine.peek();
        if (e === null) return Promise.reject(new Error('No bundle is open'));
        const done = startActivity('Reading the outlines');
        return overlayOutlines(e.outlines, average.referenceOutline, indices, { signal }).finally(done);
      },
    });
  }, []);
  useEffect(() => () => panel.dispose(), [panel]);

  // The selection and the tab drive the panel. The engine must be there before anything runs.
  useSignalEffect(() => {
    const shown = engine.value !== null && activeTab.value === 'explorer';
    // Hide before taking a new selection, and show after, so a hidden tab never starts a run.
    if (!shown) panel.setShown(false);
    panel.update(selectedVisible.value, hiddenSelected.value);
    if (shown) panel.setShown(true);
  });

  const state = panel.state.value;
  const b = ready.value;
  if (b === null) return null;
  const hiddenNote = state.hidden > 0 ? ` (${fmt.format(state.hidden)} more selected but hidden by filters)` : '';

  if (engine.value === null) {
    return (
      <aside class="average" aria-label="Average shape">
        <p class="muted">Preparing the outlines…</p>
      </aside>
    );
  }
  if (state.kind === 'empty') {
    return (
      <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state="empty">
        <h2>Average shape</h2>
        <p class="muted">
          Select shapes on the plot (shift-drag a lasso) to see their average and its reference shape.
          {hiddenNote}
        </p>
      </aside>
    );
  }
  if (state.kind === 'asking' || state.kind === 'declined') {
    const { projection } = state.ask;
    return (
      <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state={state.kind}>
        <h2>Average shape</h2>
        {state.kind === 'asking' ? (
          <p>
            Averaging {fmt.format(state.n)} shapes{hiddenNote} would take about {formatSeconds(projection.seconds)}.
          </p>
        ) : (
          <>
            <p>
              Not averaged: {fmt.format(state.n)} shapes{hiddenNote}, about {formatSeconds(projection.seconds)}.
            </p>
            <button type="button" onClick={() => panel.reconsider()}>
              Choose again…
            </button>
          </>
        )}
        {state.kind === 'asking' && activeTab.value === 'explorer' && <CostDialog n={state.n} ask={state.ask} onChoose={(c) => panel.choose(c)} />}
      </aside>
    );
  }
  if (state.kind === 'running') {
    const { step, fraction } = state.progress;
    return (
      <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state="running">
        <h2>Average shape</h2>
        <p>
          {step === 'medoid' ? 'Finding the reference shape for' : 'Averaging'}{' '}
          {state.sampled ? `a sample of ${fmt.format(state.sampled.count)} of ${fmt.format(state.n)}` : fmt.format(state.n)} shapes{hiddenNote}…
        </p>
        <progress max={1} value={fraction} aria-label={step === 'medoid' ? 'Reference shape' : 'Average'} />
      </aside>
    );
  }
  if (state.kind === 'error') {
    return (
      <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state="error">
        <h2>Average shape</h2>
        <p class="error">Could not average the {fmt.format(state.n)} selected shapes: {state.message}</p>
      </aside>
    );
  }

  const { average, overlay } = state;
  const approximate = average.sampled ? approximateLabel(average.sampled.count, average.sampled.of) : null;
  const figure = {
    overlay: showOverlay.value && overlay !== null ? overlay.outlines : [],
    reference: showReference.value ? average.referenceOutline : null,
    mean: showAverage.value ? average.mean : null,
    title: approximate !== null
      ? `Average of a sample of ${average.n} of ${average.sampled!.of} shapes, ${approximate}; reference shape ${average.reference + 1}`
      : `Average of ${average.n} shapes; reference shape ${average.reference + 1}`,
    ...(approximate !== null ? { note: `Average ${approximate}, fixed seed ${average.sampled!.seed}` } : {}),
  };
  const svg = figureSvg(figure, SIZE);
  const { id, revision } = b.points.manifest.dataset;
  const base = average.sampled
    ? `${safe(id)}-r${safe(revision)}-${average.n}-of-${average.sampled.of}-shapes-approximate`
    : `${safe(id)}-r${safe(revision)}-${average.n}-shapes`;

  const exportCsv = async (): Promise<void> => {
    exportError.value = null;
    try {
      const tracks = await readTrackColumns(b.source, b.points.manifest);
      const f = filters.value;
      const names = f.groups === null ? null : [...f.groups].map((g) => groups.value.groups[g]?.name ?? `group ${g + 1}`);
      const csv = selectionCsv(selectedVisible.value, { stack: b.points.stack, ...(tracks ?? {}) }, {
        dataset: b.points.manifest.dataset,
        filters: describeFilters(f.stacks, names),
        hidden: hiddenSelected.value,
        ...(average.sampled ? { average: `${approximate}: over a fixed-seed sample (Mulberry32, seed ${average.sampled.seed}) of the shapes listed` } : {}),
      });
      downloadText(csv, `${base}.csv`, 'text/csv');
    } catch (e) {
      exportError.value = `The CSV could not be made: ${message(e)}`;
    }
  };
  const exportPng = async (): Promise<void> => {
    exportError.value = null;
    try {
      download(await svgToPng(svg, SIZE.width, SIZE.height), `${base}-average.png`);
    } catch (e) {
      exportError.value = `The PNG could not be made: ${message(e)}`;
    }
  };

  return (
    <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state="done">
      <h2>Average shape</h2>
      <p data-testid="average-summary">
        {average.sampled ? (
          <>
            Average of a sample of <strong>{fmt.format(average.n)}</strong> of {fmt.format(average.sampled.of)} shapes,{' '}
            <strong data-testid="approximate">{approximate}</strong>
          </>
        ) : (
          <>
            Average of <strong>{fmt.format(average.n)}</strong> shapes
          </>
        )}
        {hiddenNote}. Reference (medoid): shape{' '}
        <strong data-testid="reference-index">{fmt.format(average.reference + 1)}</strong>
        {average.medoidSampled && ` (approximate: medoid of a sample of ${fmt.format(average.medoidSampled.count)} of ${fmt.format(average.medoidSampled.of)})`}.
      </p>
      <div class="figure" role="img" aria-label={figure.title} dangerouslySetInnerHTML={{ __html: svg }} />
      <div class="legend-row">
        <label>
          <input type="checkbox" checked={showAverage.value} onChange={(e) => (showAverage.value = e.currentTarget.checked)} /> <span class="swatch line-average" /> Average
        </label>
        <label>
          <input type="checkbox" checked={showReference.value} onChange={(e) => (showReference.value = e.currentTarget.checked)} /> <span class="swatch line-reference" /> Reference
        </label>
        <label>
          <input type="checkbox" checked={showOverlay.value} onChange={(e) => (showOverlay.value = e.currentTarget.checked)} /> <span class="swatch line-overlay" /> Selected
          outlines
        </label>
      </div>
      <p class="muted" data-testid="overlay-note">
        {state.overlayError !== null
          ? `The outlines could not be drawn: ${state.overlayError}`
          : overlay === null
            ? 'Drawing the outlines…'
            : overlay.sampled
              ? `Showing ${fmt.format(overlay.sampled.count)} of ${fmt.format(overlay.sampled.of)} outlines (a fixed sample), aligned to the reference.`
              : `Showing all ${fmt.format(overlay.outlines.length)} outlines, aligned to the reference.`}
      </p>
      <div class="toolbar">
        <button type="button" onClick={() => downloadText(svg, `${base}-average.svg`, 'image/svg+xml')}>
          Save SVG
        </button>
        <button type="button" onClick={() => void exportPng()}>
          Save PNG
        </button>
        <button type="button" onClick={() => void exportCsv()} title="The selected shapes, with MATLAB's 1-based indices">
          Save selection CSV
        </button>
      </div>
      {exportError.value !== null && <p class="error">{exportError.value}</p>}
    </aside>
  );
}

/**
 * Keeps the Escape that closed a dialog from also clearing the selection: regl-scatterplot deselects on
 * an Escape *keyup* on `window` (`deselectOnEscape`), and the dialog has closed on the keydown, so the
 * keyup would reach it. The next Escape keyup is stopped in the capture phase on `window`, which runs
 * before the plot's listener. Found by the R1 e2e test (week-8 log).
 */
export function swallowEscapeKeyUp(): void {
  const swallow = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    stop();
  };
  const stop = (): void => {
    window.removeEventListener('keyup', swallow, true);
    clearTimeout(timer);
  };
  window.addEventListener('keyup', swallow, true);
  // A keyup that never comes (focus left the window) must not swallow a later Escape.
  const timer = setTimeout(stop, 1000);
}

/**
 * R1's question before a costly average: its projected time and memory, each with its unit, and three
 * answers. A modal `<dialog>`: focus moves into it (to "Use a sample"), Escape is "Cancel", and focus
 * goes back to where it was when it closes.
 */
function CostDialog({ n, ask, onChoose }: { n: number; ask: Ask; onChoose: (choice: Choice) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const answered = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      before?.focus();
    };
  }, []);
  const choose = (choice: Choice): void => {
    if (answered.current) return;
    answered.current = true;
    onChoose(choice);
  };
  const { projection, sampleSize, sampleSeconds } = ask;
  return (
    <dialog
      ref={ref}
      class="cost-dialog"
      aria-labelledby="cost-title"
      aria-describedby="cost-figures"
      data-testid="cost-dialog"
      onCancel={(e) => {
        // Escape: the dialog closes itself; treat it as "Cancel".
        e.preventDefault();
        swallowEscapeKeyUp();
        choose('cancel');
      }}
    >
      <h2 id="cost-title">Average {fmt.format(n)} shapes?</h2>
      <dl id="cost-figures">
        <dt>Time</dt>
        <dd data-testid="cost-time">
          about <strong>{formatSeconds(projection.seconds)}</strong> on this device (reference shape {formatSeconds(projection.medoidSeconds)}, average{' '}
          {formatSeconds(projection.streamSeconds)})
        </dd>
        <dt>Memory</dt>
        <dd data-testid="cost-memory">
          outline data: about <strong>{formatMB(projection.workingBytes)}</strong> while it runs, then <strong>{formatMB(projection.keptBytes)}</strong> kept for
          drawing, of a {formatMB(projection.budgetBytes)} budget
        </dd>
      </dl>
      <p class="muted">Estimates from timings on the development machine. A sample gives an approximate average, the same every time (fixed seed).</p>
      <div class="toolbar">
        <button type="button" onClick={() => choose('exact')}>
          Run it
        </button>
        <button type="button" autofocus onClick={() => choose('sample')}>
          Use a sample of {fmt.format(sampleSize)} (fixed seed, about {formatSeconds(sampleSeconds)})
        </button>
        <button type="button" onClick={() => choose('cancel')}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
