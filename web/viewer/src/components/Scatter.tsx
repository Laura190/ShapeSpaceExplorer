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
 */
import { useEffect, useRef } from 'preact/hooks';
import createScatterplot from 'regl-scatterplot';
import { normalisePositions, stackColours, type Points } from '../data/bundle';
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
}

/** Points' categories (0, 1, …) and one `#rrggbb` per category. */
export interface Colouring {
  category: Float32Array;
  colours: string[];
}

/** A regl-scatterplot instance. */
export type Scatterplot = ReturnType<typeof createScatterplot>;

export function Scatter({ points, onDrawn, onError, onPlot, drawing = VIEWER_DRAWING, selected, onSelect, colouring }: Props) {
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
  /** The positions drawn, kept for recolouring. */
  const xyRef = useRef<{ x: Float32Array; y: Float32Array } | null>(null);
  /** The colouring last drawn (`undefined`: by stack). */
  const drawnColouringRef = useRef<Colouring | undefined>(undefined);

  /** Draws the same points with the current colouring, then shows the selection again. */
  const recolour = (p: Scatterplot): void => {
    const xy = xyRef.current;
    if (xy === null) return;
    const wanted = colouringRef.current;
    drawnColouringRef.current = wanted;
    const { category, colours } = wanted ?? stackColours(points.stack);
    void p.set({ pointColor: colours });
    p.draw({ x: xy.x, y: xy.y, valueA: category }, { zDataType: 'categorical' }).then(
      () => showSelection(p, selectedRef.current),
      (e: unknown) => onError?.(`Drawing failed: ${String(e)}`),
    );
  };

  useEffect(() => {
    const container = box.current!;
    const started = performance.now();
    let plot: Scatterplot | null = null;
    let observer: ResizeObserver | null = null;
    let cancelled = false;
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
      });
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

  // A new selection from the store (another tab, a cleared bundle): show it without an event back.
  useEffect(() => {
    if (plotRef.current !== null) showSelection(plotRef.current, selected);
  }, [selected]);

  return (
    <div ref={box} class="scatter" aria-label={`Shape space scatter plot, dimensions 1 and 2, coloured by ${colouring === undefined ? 'stack' : 'group'}`}>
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
