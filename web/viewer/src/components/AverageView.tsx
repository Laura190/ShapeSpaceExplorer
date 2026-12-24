/**
 * The Explorer's average panel (ticket U2): the selection's average with its reference shape (the
 * medoid) and the selected outlines behind, with SVG, PNG and CSV exports. The logic is in
 * `explorer/average-panel.ts` and `explorer/selection-average.ts`; this draws it.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): the average and the
 * outline reading are named on the status strip while they run.
 */
import { useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { readTrackColumns } from '../data/bundle';
import { AveragePanel, type PanelRequest } from '../explorer/average-panel';
import { describeFilters, figureSvg, selectionCsv } from '../explorer/export';
import { svgToPng } from '../explorer/save';
import { download, downloadText } from './download';
import { averageSelection, overlayOutlines, type SelectionAverage } from '../explorer/selection-average';
import { startActivity } from '../status/activity';
import { coalescer, engine } from '../store/engine';
import { activeTab, filters, groups, hiddenSelected, ready, selectedVisible } from '../store/store';

const fmt = new Intl.NumberFormat('en-GB');
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const SIZE = { width: 360, height: 360 };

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
  if (state.kind === 'running') {
    const { step, fraction } = state.progress;
    return (
      <aside class="average" aria-label="Average shape" data-testid="average-panel" data-state="running">
        <h2>Average shape</h2>
        <p>
          {step === 'medoid' ? 'Finding the reference shape for' : 'Averaging'} {fmt.format(state.n)} shapes{hiddenNote}…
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
  const figure = {
    overlay: showOverlay.value && overlay !== null ? overlay.outlines : [],
    reference: showReference.value ? average.referenceOutline : null,
    mean: showAverage.value ? average.mean : null,
    title: `Average of ${average.n} shapes; reference shape ${average.reference + 1}`,
  };
  const svg = figureSvg(figure, SIZE);
  const { id, revision } = b.points.manifest.dataset;
  const base = `${safe(id)}-r${safe(revision)}-${average.n}-shapes`;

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
        Average of <strong>{fmt.format(average.n)}</strong> shapes{hiddenNote}. Reference (medoid): shape{' '}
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
