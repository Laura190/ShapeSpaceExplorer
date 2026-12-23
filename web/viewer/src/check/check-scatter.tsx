/**
 * The drawing check page (`check-scatter.html`): opens a bundle folder, draws it with the viewer's
 * own {@link Scatter}, and on request pans it for 10 s and reports the frame rate and the graphics.
 *
 * @remarks
 * Made for the client's integrated-graphics laptop (X0 decision 2), and must match their
 * instructions in `briefs/week-04/S-integrated-gpu-check.md`: the *Choose a folder…* picker and
 * the folder upload button, a **Start the 10-second test** button (nothing runs on load), and a
 * *Results to copy* box. A browser that cannot start WebGL gets the box too, saying so.
 *
 * **Compare drawing settings** (added after the client's laptop check) redraws the plot with each of
 * {@link DRAWING_VARIANTS} in turn, pans each for the same time, and fills the box with one table.
 * `?drawing=NAME` draws with one variant for the single test.
 *
 * `?seconds=N` shortens the run (the end-to-end test uses 1). The last report is kept in
 * `window.checkScatter` for the tests.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4, X0 decision 2).
 * Updated the same day: drawing settings compared.
 */
import { render } from 'preact';
import { useSignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { Scatter, type Scatterplot } from '../components/Scatter';
import { folderFromFileList, pickFolder, supportsDirectoryPicker } from '../data/local-folder';
import { load, openFolder } from '../state';
import {
  browserFromUserAgent,
  DRAWING_VARIANTS,
  drawingFromSearch,
  formatReport,
  measureFrames,
  PAN_DISTANCE,
  panTarget,
  webglInfo,
  type CheckScatterReport,
  type ComparisonRow,
  type DrawingVariant,
  type FrameSummary,
} from './frame-rate';
import '../style.css';

declare global {
  interface Window {
    /** The last report (end-to-end tests). */
    checkScatter?: CheckScatterReport;
  }
}

/** Length of the run, s: 10, or `?seconds=` (0.5 to 60). */
const SECONDS = (() => {
  const asked = Number(new URLSearchParams(location.search).get('seconds'));
  return Number.isFinite(asked) && asked >= 0.5 && asked <= 60 ? asked : 10;
})();

/** Gathers what the page knows into one report. */
function makeReport(
  plot: Scatterplot | null,
  canvas: HTMLCanvasElement | null,
  drawMs: number | null,
  drawError: string | null,
  pan: CheckScatterReport['pan'],
  hiddenDuringRun: boolean,
): CheckScatterReport {
  const state = load.value;
  const ready = state.kind === 'ready' ? state : null;
  const rect = canvas?.getBoundingClientRect();
  return {
    dataset: ready ? `${ready.points.manifest.dataset.title} (folder ${ready.folder})` : null,
    shapes: ready ? ready.points.n : null,
    readMs: ready ? ready.readMs : null,
    drawMs,
    pan,
    webgl: webglInfo(),
    drawError,
    browser: browserFromUserAgent(navigator.userAgent),
    userAgent: navigator.userAgent,
    devicePixelRatio: window.devicePixelRatio,
    canvasCss: plot && rect ? [Math.round(rect.width), Math.round(rect.height)] : null,
    canvasDevice: plot && canvas ? [canvas.width, canvas.height] : null,
    screen: [screen.width, screen.height],
    hiddenDuringRun,
  };
}

function CheckScatter() {
  const plot = useRef<Scatterplot | null>(null);
  const drawMs = useSignal<number | null>(null);
  const drawError = useSignal<string | null>(null);
  const message = useSignal<string | null>(null);
  const running = useSignal(false);
  const report = useSignal<CheckScatterReport | null>(null);
  const hasPlot = useSignal(false);
  const drawing = useSignal<DrawingVariant>(drawingFromSearch(location.search));
  /** Which variant the comparison is on, for the status line. */
  const comparing = useSignal<number | null>(null);
  /** Settled by the next plot drawn, or by a drawing error. */
  const plotWaiter = useRef<{ resolve: (p: Scatterplot) => void; reject: (e: Error) => void } | null>(null);
  const state = load.value;

  const show = (r: CheckScatterReport) => {
    report.value = r;
    window.checkScatter = r;
  };
  const canvas = () => document.querySelector<HTMLCanvasElement>('.scatter canvas');

  const open = (folder: Parameters<typeof openFolder>[0]) => {
    drawMs.value = null;
    drawError.value = null;
    message.value = null;
    report.value = null;
    void openFolder(folder);
  };

  /** Pans `p` along the bake-off's path for SECONDS and puts the camera back. */
  const pan = async (p: Scatterplot): Promise<FrameSummary & { seconds: number }> => {
    await p.set({ cameraTarget: [0, 0], cameraDistance: PAN_DISTANCE });
    const summary = await measureFrames(SECONDS * 1000, (t) => {
      void p.set({ cameraTarget: panTarget(t), cameraDistance: PAN_DISTANCE });
    });
    await p.set({ cameraTarget: [0, 0], cameraDistance: 1 });
    return { ...summary, seconds: SECONDS };
  };

  /** Draws with `variant` (unless already drawn with it) and resolves with the new plot. */
  const drawWith = (variant: DrawingVariant): Promise<Scatterplot> => {
    if (drawing.value === variant && plot.current !== null) return Promise.resolve(plot.current);
    const drawn = new Promise<Scatterplot>((resolve, reject) => (plotWaiter.current = { resolve, reject }));
    drawMs.value = null;
    drawing.value = variant;
    return drawn;
  };

  /** Runs `body` as a test: one at a time, noting whether the window was hidden. */
  const asTest = async (body: (isHidden: () => boolean) => Promise<void>) => {
    if (plot.current === null || running.value) return;
    running.value = true;
    message.value = null;
    let hidden = document.hidden;
    const onHide = () => (hidden ||= document.hidden);
    document.addEventListener('visibilitychange', onHide);
    try {
      await body(() => hidden);
    } catch (error) {
      message.value = `The test failed: ${String(error)}`;
    } finally {
      document.removeEventListener('visibilitychange', onHide);
      running.value = false;
      comparing.value = null;
    }
  };

  const start = () =>
    asTest(async (isHidden) => {
      const p = plot.current!;
      const summary = await pan(p);
      show({ ...makeReport(p, canvas(), drawMs.value, drawError.value, summary, isHidden()), drawing: drawing.value });
    });

  const compare = () =>
    asTest(async (isHidden) => {
      const first = drawing.value;
      const rows: ComparisonRow[] = [];
      for (const [k, variant] of DRAWING_VARIANTS.entries()) {
        comparing.value = k;
        const p = await drawWith(variant);
        rows.push({ variant, pan: await pan(p), drawMs: drawMs.value });
      }
      const p = await drawWith(first);
      show({ ...makeReport(p, canvas(), null, drawError.value, null, isHidden()), comparison: rows });
    });

  let status: string;
  if (message.value) status = message.value;
  else if (state.kind === 'empty') status = 'Choose the exp3 data folder. Nothing is uploaded.';
  else if (state.kind === 'loading') status = `Reading ${state.folder}…`;
  else if (state.kind === 'error') status = state.message;
  else if (drawError.value) status = drawError.value;
  else if (drawMs.value === null) status = `Drawing ${state.points.n.toLocaleString('en-GB')} points…`;
  else if (running.value && comparing.value !== null) {
    status =
      `Comparing drawing settings, ${comparing.value + 1} of ${DRAWING_VARIANTS.length} ` +
      `(${DRAWING_VARIANTS[comparing.value].label}): don't touch the mouse or keyboard…`;
  } else if (running.value) status = `Running the ${SECONDS}-second test: don't touch the mouse or keyboard…`;
  else {
    status =
      `${state.points.n.toLocaleString('en-GB')} points drawn in ${Math.round(drawMs.value)} ms. ` +
      (report.value?.pan ? 'Test finished: copy the results from the box.' : `Click "Start the ${SECONDS}-second test".`);
  }

  return (
    <>
      <header>
        <h1>Drawing check</h1>
        <p>
          This page draws a data folder with the viewer's own plot, then pans it by itself for {SECONDS} seconds and
          measures how smoothly it draws. <strong>Nothing is uploaded</strong>: the folder never leaves your computer.
        </p>
        {supportsDirectoryPicker() && (
          <button
            type="button"
            disabled={running.value}
            onClick={() => {
              pickFolder().then(open, (error: unknown) => {
                if (!(error instanceof DOMException && error.name === 'AbortError')) {
                  message.value = `Could not open the folder: ${String(error)}`;
                }
              });
            }}
          >
            Choose a folder…
          </button>
        )}
        <label class="open">
          Folder upload button (nothing leaves your computer)
          <input
            type="file"
            disabled={running.value}
            ref={(el) => {
              if (el) el.webkitdirectory = true;
            }}
            multiple
            onChange={(e) => {
              const files = e.currentTarget.files;
              if (files && files.length > 0) open(folderFromFileList(files));
            }}
          />
        </label>
        <button type="button" id="start" disabled={!hasPlot.value || running.value} onClick={() => void start()}>
          Start the {SECONDS}-second test
        </button>
        <button type="button" id="compare" disabled={!hasPlot.value || running.value} onClick={() => void compare()}>
          Compare drawing settings (about {Math.ceil((DRAWING_VARIANTS.length * (SECONDS + 1)) / 10) * 10} seconds)
        </button>
        <p role="status" class={state.kind === 'error' || drawError.value || message.value ? 'error' : undefined}>
          {status}
        </p>
      </header>
      {state.kind === 'ready' && (
        <Scatter
          points={state.points}
          drawing={drawing.value.settings}
          onDrawn={(ms) => (drawMs.value = ms)}
          onError={(text) => {
            drawError.value = text;
            plotWaiter.current?.reject(new Error(text));
            plotWaiter.current = null;
            // No plot to pan: the box still goes back, saying why.
            show(makeReport(null, null, null, text, null, false));
          }}
          onPlot={(p) => {
            plot.current = p;
            hasPlot.value = p !== null;
            if (p !== null) {
              plotWaiter.current?.resolve(p);
              plotWaiter.current = null;
            }
          }}
        />
      )}
      {report.value && (
        <section class="results">
          <h2>Results to copy</h2>
          <p>Select all the text in the box, copy it, and paste it into your email.</p>
          <pre id="report">{formatReport(report.value)}</pre>
        </section>
      )}
    </>
  );
}

const root = document.querySelector<HTMLElement>('#app');
if (root === null) throw new Error('check-scatter.html has no #app element');
render(<CheckScatter />, root);
