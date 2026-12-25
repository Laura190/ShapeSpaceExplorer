/**
 * WebGL scatter of score dimensions 0 and 1, coloured by stack (regl-scatterplot, chosen in the
 * V1 bake-off: briefs/week-02/A-v1-bakeoff.md).
 *
 * Settings the bake-off found matter: an explicit canvas size, resized by us (width 'auto' halved
 * the frame rate); constant point size when zooming, as in MATLAB; colours as hex.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 4): `onPlot` hands
 * the plot to the drawing check page, which moves its camera; `drawing` lets that page try other
 * drawing settings (X0 decision 2). The viewer uses the defaults.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U1): never resized to
 * 0 × 0 while its tab is hidden (that loses the WebGL drawing buffer), and redrawn once when shown
 * again; the selection is linked to the store (`selected`, `onSelect`): shift-drag draws a lasso.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket U6): `colouring`
 * recolours the points (by group) without rebuilding the plot, so the camera and selection stay.
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as A, review of #87: a colouring that
 * changes while the first draw is still running is drawn when it finishes, not lost.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U2): the camera
 * (`camera`, `onCamera`) in normalised coordinates, for the URL hash (#81).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5): `colourLabel`
 * names what the points are coloured by (a feature, too) for screen readers. Draws never overlap:
 * regl-scatterplot refuses a draw while the last one runs ("Ignoring draw call as the previous draw
 * call has not yet finished"), which left a feature's points in one colour when its column arrived
 * just after the stack colours. A colouring that arrives during a draw is drawn when it finishes.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): **WebGL context
 * loss** is recovered without a reload. regl-scatterplot draws on its own offscreen canvas (the renderer's)
 * and copies each frame to ours, so that canvas is the one whose context can be lost. When it is, the
 * plot is dropped at once (it can't draw again: its buffers and textures are gone), and rebuilt from the
 * points already in memory when the browser restores the context, or after
 * {@link CONTEXT_RESTORE_WAIT_MS} if it never does. A new plot gets a new renderer, so a new context. The
 * camera, colouring and selection come back as they were. More than {@link MAX_CONTEXT_LOSSES} losses in
 * a minute stop the rebuilding and ask for a reload, so a failing GPU can't loop.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A: a camera report that arrives
 * after the plot is destroyed is ignored (it threw now and then when a second folder replaced the first).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket R5): `role="img"`, so its
 * label is allowed (axe-core's aria-prohibited-attr: a plain `div` can't be labelled).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8, §8 line 2): `selectTool`
 * makes the shift-drag draw a rectangle (MATLAB's data brush) instead of a lasso, with regl-scatterplot's
 * own `lassoType: 'rectangle'`, so the points inside are found the same way as for a lasso.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import createScatterplot from 'regl-scatterplot';
import { normalisePositions, stackColours, type Points } from '../data/bundle';
import type { Camera, SelectTool } from '../store/hash';
import { VIEWER_DRAWING, type DrawingSettings } from './drawing';

interface Props {
  points: Points;
  /** Called once the points are on screen, with the time from mounting in ms. */
  onDrawn?: (ms: number) => void;
  /** Called if WebGL is unavailable or drawing fails. */
  onError?: (message: string) => void;
  /** Called with the plot once its points are drawn, and with null when it is destroyed. */
  onPlot?: (plot: Scatterplot | null) => void;
  /** How to draw the points; the viewer's settings by default. A different object redraws the plot. */
  drawing?: DrawingSettings;
  /** The selected shapes, to show; shown again whenever a different array is given. */
  selected?: Uint32Array;
  /** Called when the user selects points (a lasso, a rectangle, a click), and with `[]` when they deselect. */
  onSelect?: (indices: number[]) => void;
  /** What a shift-drag draws: a freehand lasso (the default) or a rectangle. Changing it keeps the plot. */
  selectTool?: SelectTool;
  /** Each point's category and the colours by category; by stack when not given. */
  colouring?: Colouring;
  /** What the points are coloured by, for the plot's label ("stack" when not given). */
  colourLabel?: string;
  /**
   * The camera (centre in normalised coordinates, and zoom), or `null` for the whole plot. Applied at
   * the start, and again whenever it differs from what the plot last reported (a hand-edited hash).
   */
  camera?: Camera | null;
  /** Called after the user pans or zooms (at most every {@link CAMERA_REPORT_MS}); `null` for the default view. */
  onCamera?: (camera: Camera | null) => void;
  /** Called when the WebGL context is lost (the plot is rebuilt when it can be). */
  onContextLost?: () => void;
  /** Called, instead of `onDrawn`, once the plot is drawn again after a lost context, with the time from the rebuild in ms. */
  onRestored?: (ms: number) => void;
}

/** How long to wait for the browser to restore a lost WebGL context before rebuilding the plot anyway. */
export const CONTEXT_RESTORE_WAIT_MS = 2000;

/** Most context losses in a minute that are recovered; one more asks for a reload. */
export const MAX_CONTEXT_LOSSES = 3;

/** How long the camera must rest before {@link Props.onCamera} is called. */
export const CAMERA_REPORT_MS = 200;

/** The library's own starting view: centre (0, 0), distance 1. */
const isDefaultCamera = (c: Camera): boolean => Math.abs(c.x) < 1e-6 && Math.abs(c.y) < 1e-6 && Math.abs(c.zoom - 1) < 1e-6;

/** Whether two cameras differ by more than rounding in the hash. */
const sameCamera = (a: Camera | null, b: Camera | null): boolean =>
  a === null || b === null ? a === b : Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9 && Math.abs(a.zoom - b.zoom) < 1e-9 * Math.max(1, a.zoom);

/** Points' categories (0, 1, …) and one `#rrggbb` per category. */
export interface Colouring {
  category: Float32Array;
  colours: string[];
}

/** A regl-scatterplot instance. */
export type Scatterplot = ReturnType<typeof createScatterplot>;

export function Scatter({
  points,
  onDrawn,
  onError,
  onPlot,
  drawing = VIEWER_DRAWING,
  selected,
  onSelect,
  selectTool = 'lasso',
  colouring,
  colourLabel = 'stack',
  camera = null,
  onCamera,
  onContextLost,
  onRestored,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const plotRef = useRef<Scatterplot | null>(null);
  // The latest callbacks, so the plot's subscriptions don't need re-making.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectToolRef = useRef(selectTool);
  selectToolRef.current = selectTool;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const colouringRef = useRef(colouring);
  colouringRef.current = colouring;
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const onCameraRef = useRef(onCamera);
  onCameraRef.current = onCamera;
  /** The camera the plot last reported (or was given), so a report coming back is not applied again. */
  const shownCameraRef = useRef<Camera | null>(camera);
  /** The positions drawn, kept for recolouring. */
  const xyRef = useRef<{ x: Float32Array; y: Float32Array } | null>(null);
  /** The colouring last drawn (`undefined`: by stack). */
  const drawnColouringRef = useRef<Colouring | undefined>(undefined);
  /** Whether a recolouring draw is running (another must wait for it). */
  const drawingRef = useRef(false);
  /** Plots rebuilt after a lost context (a new value rebuilds the plot). */
  const [rebuilds, setRebuilds] = useState(0);
  /** When the recent context losses happened (`performance.now()`), for {@link MAX_CONTEXT_LOSSES}. */
  const lossesRef = useRef<number[]>([]);

  /**
   * Draws the same points with the current colouring, then shows the selection again. If a draw is
   * running, does nothing now: that draw checks the colouring again when it finishes.
   */
  const recolour = (p: Scatterplot): void => {
    const xy = xyRef.current;
    if (xy === null || drawingRef.current) return;
    const wanted = colouringRef.current;
    drawnColouringRef.current = wanted;
    const { category, colours } = wanted ?? stackColours(points.stack);
    drawingRef.current = true;
    void p.set({ pointColor: colours });
    p.draw({ x: xy.x, y: xy.y, valueA: category }, { zDataType: 'categorical' }).then(
      () => {
        drawingRef.current = false;
        if (plotRef.current !== p) return;
        // The colouring changed while drawing: draw it now.
        if (colouringRef.current !== drawnColouringRef.current) recolour(p);
        else showSelection(p, selectedRef.current);
      },
      (e: unknown) => {
        drawingRef.current = false;
        onError?.(`Drawing failed: ${String(e)}`);
      },
    );
  };

  useEffect(() => {
    const container = box.current!;
    const started = performance.now();
    let plot: Scatterplot | null = null;
    let observer: ResizeObserver | null = null;
    let cancelled = false;
    let cameraTimer: ReturnType<typeof setTimeout> | null = null;
    let restoreTimer: ReturnType<typeof setTimeout> | null = null;
    let glCanvas: HTMLCanvasElement | null = null;
    let lost = false;
    const rebuilt = rebuilds > 0;
    // The context is lost: drop the plot now, rebuild it later (see the file's notes).
    const onLost = (e: Event): void => {
      e.preventDefault(); // without this the browser never restores the context
      if (cancelled || lost) return;
      lost = true;
      plotRef.current = null;
      if (cameraTimer !== null) clearTimeout(cameraTimer);
      onPlot?.(null);
      const now = performance.now();
      lossesRef.current = [...lossesRef.current.filter((t) => now - t < 60_000), now];
      if (lossesRef.current.length > MAX_CONTEXT_LOSSES) {
        onError?.(`The graphics (WebGL) context was lost ${lossesRef.current.length} times in a minute, so the plot is not redrawn again: reload the page.`);
        return;
      }
      onContextLost?.();
      restoreTimer = setTimeout(rebuild, CONTEXT_RESTORE_WAIT_MS);
    };
    const rebuild = (): void => {
      if (cancelled || !lost || lossesRef.current.length > MAX_CONTEXT_LOSSES) return;
      if (restoreTimer !== null) clearTimeout(restoreTimer);
      restoreTimer = null;
      cancelled = true;
      setRebuilds((n) => n + 1);
    };
    try {
      const size = () => ({
        width: Math.max(1, Math.floor(container.clientWidth)),
        height: Math.max(1, Math.floor(container.clientHeight)),
      });
      // A hidden tab's box is 0 × 0 (U1 view rule): keep the last size until it is shown again.
      const shown = () => container.clientWidth > 0 && container.clientHeight > 0;
      const { x, y } = normalisePositions(points.score, points.n, points.dims);
      xyRef.current = { x, y };
      drawnColouringRef.current = colouringRef.current;
      const { category, colours } = colouringRef.current ?? stackColours(points.stack);
      plot = createScatterplot({
        canvas: canvas.current!,
        ...size(),
        pointSize: drawing.pointSize,
        renderPointsAsSquares: drawing.renderPointsAsSquares,
        disableAlphaBlending: drawing.disableAlphaBlending,
        pointScaleMode: 'constant',
        backgroundColor: '#ffffff',
        colorBy: 'valueA',
        pointColor: colours,
        ...lassoOption(selectToolRef.current),
        ...(camera !== null ? { cameraTarget: [camera.x, camera.y] as [number, number], cameraDistance: 1 / camera.zoom } : {}),
      });
      shownCameraRef.current = cameraRef.current;
      const p = plot;
      glCanvas = p.get('renderer').canvas;
      glCanvas.addEventListener('webglcontextlost', onLost);
      glCanvas.addEventListener('webglcontextrestored', rebuild);
      p.draw({ x, y, valueA: category }, { zDataType: 'categorical' }).then(
        () => {
          if (cancelled || lost) return;
          plotRef.current = p;
          // The colouring changed while this draw ran (the effect below had no plot yet): draw it now.
          if (colouringRef.current !== drawnColouringRef.current) recolour(p);
          showSelection(p, selectedRef.current);
          if (rebuilt) onRestored?.(performance.now() - started);
          else onDrawn?.(performance.now() - started);
          onPlot?.(p);
        },
        (e: unknown) => !lost && onError?.(`Drawing failed: ${String(e)}`),
      );
      p.subscribe('select', ({ points: picked }) => onSelectRef.current?.(picked));
      p.subscribe('deselect', () => onSelectRef.current?.([]));
      // Pans and zooms: report once the camera rests, not every frame.
      // regl-scatterplot publishes 'view' asynchronously, so one from the last frame can arrive after
      // cleanup has destroyed the plot (its camera is then undefined, and get('cameraTarget') throws).
      // Ignore it then, and in the timer too. Found 2026-12-24 (A): "undefined is not an object
      // (evaluating 'Y.target')" in about 1 run in 10 of open-bundle.spec.ts's second-folder test.
      p.subscribe('view', () => {
        if (cancelled || lost) return;
        if (cameraTimer !== null) clearTimeout(cameraTimer);
        cameraTimer = setTimeout(() => {
          cameraTimer = null;
          if (cancelled || lost) return;
          const [x, y] = p.get('cameraTarget');
          const distance = p.get('cameraDistance');
          const now = { x, y, zoom: 1 / distance };
          const reported = isDefaultCamera(now) ? null : now;
          if (sameCamera(reported, shownCameraRef.current)) return;
          shownCameraRef.current = reported;
          onCameraRef.current?.(reported);
        }, CAMERA_REPORT_MS);
      });
      let hidden = false;
      observer = new ResizeObserver(() => {
        if (lost) return;
        if (!shown()) {
          hidden = true;
          return;
        }
        void p.set(size());
        if (hidden) {
          hidden = false;
          p.redraw();
        }
      });
      observer.observe(container);
    } catch (e) {
      onError?.(`This browser could not start WebGL for the scatter plot (${String(e)}).`);
    }
    return () => {
      cancelled = true;
      if (cameraTimer !== null) clearTimeout(cameraTimer);
      if (restoreTimer !== null) clearTimeout(restoreTimer);
      glCanvas?.removeEventListener('webglcontextlost', onLost);
      glCanvas?.removeEventListener('webglcontextrestored', rebuild);
      plotRef.current = null;
      if (plot !== null && !lost) onPlot?.(null);
      observer?.disconnect();
      try {
        plot?.destroy();
      } catch {
        // A plot whose context is lost may fail to free what the lost context already freed.
      }
    };
  }, [points, drawing, rebuilds]);

  // New colours (group edits, colour-by): redraw the same points, keeping the camera and selection.
  useEffect(() => {
    const p = plotRef.current;
    if (p !== null && colouring !== drawnColouringRef.current) recolour(p);
  }, [colouring]);

  // Another selection tool: the next shift-drag draws its shape.
  useEffect(() => {
    void plotRef.current?.set({ ...lassoOption(selectTool) });
  }, [selectTool]);

  // A camera from outside (a hand-edited hash): move to it.
  useEffect(() => {
    const p = plotRef.current;
    if (p === null || sameCamera(camera, shownCameraRef.current)) return;
    shownCameraRef.current = camera;
    const c = camera ?? { x: 0, y: 0, zoom: 1 };
    void p.set({ cameraTarget: [c.x, c.y], cameraDistance: 1 / c.zoom });
  }, [camera]);

  // A new selection from the store (another tab, a cleared bundle): show it without an event back.
  useEffect(() => {
    if (plotRef.current !== null) showSelection(plotRef.current, selected);
  }, [selected]);

  return (
    <div ref={box} class="scatter" role="img" aria-label={`Shape space scatter plot, dimensions 1 and 2, coloured by ${colourLabel}`}>
      <canvas ref={canvas} />
    </div>
  );
}

/**
 * regl-scatterplot's option for a selection tool's shape. Version 1.16.0 reads `lassoType` (`'freeform'`,
 * `'rectangle'` or `'brush'`) in `createScatterplot` and `set`, but its `types.d.ts` doesn't list it, hence
 * the untyped object.
 */
const lassoOption = (tool: SelectTool): object => ({ lassoType: tool === 'rectangle' ? 'rectangle' : 'freeform' });

/** Shows a selection on the plot without firing its select event. */
function showSelection(plot: Scatterplot, selected: Uint32Array | undefined): void {
  if (selected === undefined) return;
  if (selected.length === 0) plot.deselect({ preventEvent: true });
  else plot.select(Array.from(selected), { preventEvent: true });
}
