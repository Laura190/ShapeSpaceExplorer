/**
 * SVG paths for the Track Viewer's two panels (ticket U4), drawn in data units with y up, as MATLAB's
 * axes (`CellTrackViewer.m`, `plotShapeSpaceOnAxes` and `plotShapeTrack`):
 *
 * - **Shape space:** every shape in grey; the track's path in blue, line and dots; the current frame in
 *   orange, a dot in a ring. Equal axes, tight (`axis equal; axis tight`).
 * - **Contours:** every frame's contour in grey; the centre-of-mass path in blue, a thick line and dots;
 *   the current frame's centre in orange; the current contour in thick orange. Equal axes.
 *
 * Both panels use a `viewBox` in data units with `preserveAspectRatio="xMidYMid meet"` (equal axes),
 * and strokes with `vector-effect: non-scaling-stroke`. A point is a zero-length round-capped stroke.
 * y is negated.
 *
 * The shape space's grey background (every shape: 37,818 in Experiment 3) is drawn on a canvas under
 * the SVG, with the same mapping ({@link meet}, {@link drawDots}). As one SVG path it was repainted at
 * every frame step: about 300 ms a step in WebKit (week-8 log, U4).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */

/** MATLAB's colours in `CellTrackViewer.m`. */
export const TRACK_COLOURS = {
  others: '#808080', // [0.5 0.5 0.5]
  path: '#9cbbe5', // blueCol, [156 187 229]/255
  current: '#ed5e30', // orangeCol, [237 94 48]/255
} as const;

/** A coordinate as short text, to 7 significant figures (scores can be ~1e-6, so not fixed decimals). */
const n4 = (v: number): string => String(Number(v.toPrecision(7)));

/** A box in data units. */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * The bounds of points given as `[x, y, x, y, …]`, skipping NaN.
 *
 * @param xy - The points.
 * @param stride - Values per point (2 for pairs; more for score rows, whose first two are x and y).
 * @returns The box, or `null` for no finite point.
 */
export function bounds(xy: ArrayLike<number>, stride = 2): Box | null {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let k = 0; k + 1 < xy.length; k += stride) {
    const x = xy[k];
    const y = xy[k + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x0 > x1 ? null : { x0, x1, y0, y1 };
}

/**
 * An SVG `viewBox` for a box, y up, with a margin of `pad` (a fraction of the larger side).
 *
 * @param b - The box.
 * @param pad - The margin (default 4%).
 * @returns `"minX minY width height"`.
 */
export function viewBox(b: Box, pad = 0.04): string {
  return viewBoxNumbers(b, pad).join(' ');
}

/**
 * The numbers of {@link viewBox}, as drawn: min x, min y, width, height (y up, so min y is -top).
 *
 * @param b - The box.
 * @param pad - The margin (default 4%).
 * @returns The four numbers, each to 7 significant figures.
 */
export function viewBoxNumbers(b: Box, pad = 0.04): [number, number, number, number] {
  const w = Math.max(b.x1 - b.x0, 1e-12);
  const h = Math.max(b.y1 - b.y0, 1e-12);
  const m = pad * Math.max(w, h);
  const [x, y, vw, vh] = [b.x0 - m, -(b.y1 + m), w + 2 * m, h + 2 * m].map((v) => Number(n4(v)));
  return [x, y, vw, vh];
}

/** Maps a point in data units (y up) to pixels: `px = x * scale + dx`, `py = -y * scale + dy`. */
export interface Mapping {
  scale: number;
  dx: number;
  dy: number;
}

/**
 * The mapping an SVG with `preserveAspectRatio="xMidYMid meet"` uses for a `viewBox` in an element of
 * `width` × `height` pixels: one scale (equal axes), the view centred on the spare side.
 *
 * @param vb - The viewBox, from {@link viewBoxNumbers}.
 * @param width - The element's width, pixels.
 * @param height - Its height, pixels.
 * @returns The mapping.
 */
export function meet(vb: readonly [number, number, number, number], width: number, height: number): Mapping {
  const [x, y, w, h] = vb;
  const scale = Math.min(width / w, height / h);
  return { scale, dx: (width - w * scale) / 2 - x * scale, dy: (height - h * scale) / 2 - y * scale };
}

/**
 * Draws dots (filled circles), as {@link dotsPath} with a round cap, on a canvas, skipping NaN.
 *
 * @param ctx - The canvas's 2D context, already scaled for the device's pixel ratio.
 * @param xy - The points, `[x, y, …]`, y up.
 * @param m - The mapping, from {@link meet}.
 * @param radius - The dot's radius, pixels (half the SVG's stroke width).
 * @param colour - The fill.
 * @returns The number of dots drawn.
 */
export function drawDots(ctx: CanvasRenderingContext2D, xy: ArrayLike<number>, m: Mapping, radius: number, colour: string): number {
  ctx.beginPath();
  let n = 0;
  for (let k = 0; k + 1 < xy.length; k += 2) {
    const x = xy[k];
    const y = xy[k + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const px = x * m.scale + m.dx;
    const py = -y * m.scale + m.dy;
    ctx.moveTo(px + radius, py);
    ctx.arc(px, py, radius, 0, 2 * Math.PI);
    n++;
  }
  ctx.fillStyle = colour;
  ctx.fill();
  return n;
}

/**
 * Dots: one zero-length subpath per point (draw with a round cap), y negated, skipping NaN.
 *
 * @param xy - The points.
 * @param stride - Values per point.
 * @returns The path's `d`.
 */
export function dotsPath(xy: ArrayLike<number>, stride = 2): string {
  const parts: string[] = [];
  for (let k = 0; k + 1 < xy.length; k += stride) {
    if (Number.isFinite(xy[k]) && Number.isFinite(xy[k + 1])) parts.push(`M${n4(xy[k])} ${n4(-xy[k + 1])}h0`);
  }
  return parts.join('');
}

/**
 * A line through points in order, y negated; a NaN point breaks the line.
 *
 * @param xy - The points, `[x, y, …]`.
 * @returns The path's `d`.
 */
export function linePath(xy: ArrayLike<number>): string {
  const parts: string[] = [];
  let pen = false;
  for (let k = 0; k + 1 < xy.length; k += 2) {
    if (!Number.isFinite(xy[k]) || !Number.isFinite(xy[k + 1])) {
      pen = false;
      continue;
    }
    parts.push(`${pen ? 'L' : 'M'}${n4(xy[k])} ${n4(-xy[k + 1])}`);
    pen = true;
  }
  return parts.join('');
}

/** Side of the box {@link scaleToBox} maps data into. */
export const DRAW_SIZE = 1000;

/**
 * Maps points into a box `DRAW_SIZE` wide on its longer side, keeping the aspect ratio. Scores can be
 * around 1e-6 (Experiment 1); browsers draw an SVG with such a tiny `viewBox` badly or not at all.
 *
 * @param xy - Points, `stride` values each (x and y first).
 * @param box - Their bounds.
 * @param stride - Values per point.
 * @returns `[x, y, …]` in the box.
 */
export function scaleToBox(xy: ArrayLike<number>, box: Box, stride = 2): Float64Array {
  const s = DRAW_SIZE / Math.max(box.x1 - box.x0, box.y1 - box.y0, 1e-300);
  const n = Math.floor(xy.length / stride);
  const out = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    out[2 * i] = (xy[i * stride] - box.x0) * s;
    out[2 * i + 1] = (xy[i * stride + 1] - box.y0) * s;
  }
  return out;
}

/**
 * The shape-space positions of a track's shapes, `[x, y, …]` in frame order (score dimensions 1, 2).
 *
 * @param score - `points/score.f64`.
 * @param dims - Values per shape.
 * @param first - The track's first shape.
 * @param n - Its frames.
 * @returns The positions.
 */
export function trackPositions(score: Float64Array, dims: number, first: number, n: number): Float64Array {
  const out = new Float64Array(2 * n);
  for (let f = 0; f < n; f++) {
    out[2 * f] = score[(first + f) * dims];
    out[2 * f + 1] = score[(first + f) * dims + 1];
  }
  return out;
}
