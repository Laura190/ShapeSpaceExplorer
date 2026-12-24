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
 */
import { useEffect, useRef } from 'preact/hooks';
import createScatterplot from 'regl-scatterplot';
import { normalisePositions, stackColours, type Points } from '../data/bundle';
import type { Camera } from '../store/hash';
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
  /** Called when the user selects points (a lasso, a click), and with `[]` when they deselect. */
  onSelect?: (indices: number[]) => void;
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
}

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

export function Scatter({ points, onDrawn, onError, onPlot, drawing = VIEWER_DRAWING, selected, onSelect, colouring, colourLabel = 'stack', camera = null, onCamera }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const plotRef = useRef<Scatterplot | null>(null);
  // The latest callbacks, so the plot's subscriptions don't need re-making.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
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
        ...(camera !== null ? { cameraTarget: [camera.x, camera.y] as [number, number], cameraDistance: 1 / camera.zoom } : {}),
      });
      shownCameraRef.current = cameraRef.current;
      const p = plot;
      p.draw({ x, y, valueA: category }, { zDataType: 'categorical' }).then(
        () => {
          if (cancelled) return;
          plotRef.current = p;
          // The colouring changed while this draw ran (the effect below had no plot yet): draw it now.
          if (colouringRef.current !== drawnColouringRef.current) recolour(p);
          showSelection(p, selectedRef.current);
          onDrawn?.(performance.now() - started);
          onPlot?.(p);
        },
        (e: unknown) => onError?.(`Drawing failed: ${String(e)}`),
      );
      p.subscribe('select', ({ points: picked }) => onSelectRef.current?.(picked));
      p.subscribe('deselect', () => onSelectRef.current?.([]));
      // Pans and zooms: report once the camera rests, not every frame.
      p.subscribe('view', () => {
        if (cameraTimer !== null) clearTimeout(cameraTimer);
        cameraTimer = setTimeout(() => {
          cameraTimer = null;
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
      plotRef.current = null;
      if (plot !== null) onPlot?.(null);
      observer?.disconnect();
      plot?.destroy();
    };
  }, [points, drawing]);

  // New colours (group edits, colour-by): redraw the same points, keeping the camera and selection.
  useEffect(() => {
    const p = plotRef.current;
    if (p !== null && colouring !== drawnColouringRef.current) recolour(p);
  }, [colouring]);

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
    <div ref={box} class="scatter" aria-label={`Shape space scatter plot, dimensions 1 and 2, coloured by ${colourLabel}`}>
      <canvas ref={canvas} />
    </div>
  );
}

/** Shows a selection on the plot without firing its select event. */
function showSelection(plot: Scatterplot, selected: Uint32Array | undefined): void {
  if (selected === undefined) return;
  if (selected.length === 0) plot.deselect({ preventEvent: true });
  else plot.select(Array.from(selected), { preventEvent: true });
}
