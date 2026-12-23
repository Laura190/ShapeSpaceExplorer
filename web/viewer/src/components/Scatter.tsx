/**
 * WebGL scatter of score dimensions 0 and 1, coloured by stack (regl-scatterplot, chosen in the
 * V1 bake-off: briefs/week-02/A-v1-bakeoff.md).
 *
 * Settings the bake-off found matter: an explicit canvas size, resized by us (width 'auto' halved
 * the frame rate); constant point size when zooming, as in MATLAB; colours as hex.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 4): `onPlot` hands
 * the plot to the drawing check page, which moves its camera.
 */
import { useEffect, useRef } from 'preact/hooks';
import createScatterplot from 'regl-scatterplot';
import { normalisePositions, stackColours, type Points } from '../data/bundle';

interface Props {
  points: Points;
  /** Called once the points are on screen, with the time from mounting in ms. */
  onDrawn?: (ms: number) => void;
  /** Called if WebGL is unavailable or drawing fails. */
  onError?: (message: string) => void;
  /** Called with the plot once its points are drawn, and with null when it is destroyed. */
  onPlot?: (plot: Scatterplot | null) => void;
}

/** A regl-scatterplot instance. */
export type Scatterplot = ReturnType<typeof createScatterplot>;

export function Scatter({ points, onDrawn, onError, onPlot }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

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
      const { x, y } = normalisePositions(points.score, points.n, points.dims);
      const { category, colours } = stackColours(points.stack);
      plot = createScatterplot({
        canvas: canvas.current!,
        ...size(),
        pointSize: 3,
        pointScaleMode: 'constant',
        backgroundColor: '#ffffff',
        colorBy: 'valueA',
        pointColor: colours,
      });
      const p = plot;
      p.draw({ x, y, valueA: category }, { zDataType: 'categorical' }).then(
        () => {
          if (cancelled) return;
          onDrawn?.(performance.now() - started);
          onPlot?.(p);
        },
        (e: unknown) => onError?.(`Drawing failed: ${String(e)}`),
      );
      observer = new ResizeObserver(() => {
        void p.set(size());
      });
      observer.observe(container);
    } catch (e) {
      onError?.(`This browser could not start WebGL for the scatter plot (${String(e)}).`);
    }
    return () => {
      cancelled = true;
      if (plot !== null) onPlot?.(null);
      observer?.disconnect();
      plot?.destroy();
    };
  }, [points]);

  return (
    <div ref={box} class="scatter" aria-label="Shape space scatter plot, dimensions 1 and 2, coloured by stack">
      <canvas ref={canvas} />
    </div>
  );
}
