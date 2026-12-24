/**
 * Colouring points by a scalar feature (ticket U5): the quantile clamp, the colour maps, and each
 * point's colour. No DOM.
 *
 * - **Linear features** use viridis (perceptually uniform, readable by colour-blind users and in grey)
 *   between two percentiles of the values, by default the 1st and the 99th, so a few extreme shapes
 *   don't squeeze every other colour together. Values outside get the end colours.
 * - **Cyclic features** (a manifest `period`, Orientation's 180°) use a cyclic map over one period:
 *   values a period apart get the same colour, so −90° and +90° look alike, as they mean the same
 *   axis. No clamp applies.
 * - **Missing values** (NaN) get {@link MISSING_COLOUR} and are left out of the percentiles.
 *
 * Points are drawn as categories (regl-scatterplot's `categorical` colouring, as for stacks and
 * groups): {@link LUT_SIZE} colour steps, then the missing colour last. The legend draws its bar with
 * the same functions, so the bar and the points always agree.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
 */

/** Colour steps in each map. 256 steps are finer than the eye can tell apart on a scatter of points. */
export const LUT_SIZE = 256;

/** Missing values: a mid grey, unlike any colour of either map. */
export const MISSING_COLOUR = '#b4b4b4';

/** The default clamp: the 1st to the 99th percentile. */
export const DEFAULT_CLAMP: readonly [number, number] = Object.freeze<[number, number]>([1, 99]);

/** How values become colours. */
export type FeatureScale =
  | {
      kind: 'linear';
      /** Values at or below get the first colour. */
      lo: number;
      /** Values at or above get the last colour. */
      hi: number;
      /** The percentiles `lo` and `hi` are. */
      percentiles: [number, number];
    }
  | {
      kind: 'cyclic';
      /** One period of values, from `start` to `start + period`, is the whole map. */
      start: number;
      period: number;
    };

/**
 * The finite values, sorted ascending (NaN left out).
 *
 * @param values - A feature column.
 * @returns A new sorted array.
 */
export function sortedFinite(values: Float32Array): Float64Array {
  const out = new Float64Array(values.length);
  let k = 0;
  for (const v of values) if (Number.isFinite(v)) out[k++] = v;
  return out.subarray(0, k).sort();
}

/**
 * A percentile of sorted values, interpolated linearly between the two nearest ranks (numpy's
 * default, `method='linear'`).
 *
 * @param sorted - Ascending values, with no NaN.
 * @param p - The percentile, 0 to 100.
 * @returns The value, or NaN if there are no values.
 */
export function percentile(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  const rank = (Math.min(100, Math.max(0, p)) / 100) * (n - 1);
  const below = Math.floor(rank);
  const above = Math.min(n - 1, below + 1);
  return sorted[below] + (sorted[above] - sorted[below]) * (rank - below);
}

/**
 * The scale for a feature column.
 *
 * @param values - The column.
 * @param period - The feature's period, or `null` for a linear feature.
 * @param clamp - The percentiles to clamp to (linear features only).
 * @returns The scale.
 */
export function featureScale(values: Float32Array, period: number | null, clamp: readonly [number, number] = DEFAULT_CLAMP): FeatureScale {
  if (period !== null) {
    // Start the map at −period/2 when every value lies within ±period/2 (Orientation: −90° to 90°),
    // otherwise at the smallest value, so the legend shows one period that holds the data.
    const sorted = sortedFinite(values);
    const half = period / 2;
    const inside = sorted.length === 0 || (sorted[0] >= -half && sorted[sorted.length - 1] <= half);
    return { kind: 'cyclic', start: inside ? -half : sorted[0], period };
  }
  const sorted = sortedFinite(values);
  return { kind: 'linear', lo: percentile(sorted, clamp[0]), hi: percentile(sorted, clamp[1]), percentiles: [clamp[0], clamp[1]] };
}

/**
 * Where a value falls on the map, 0 to 1.
 *
 * @param scale - The scale.
 * @param v - A value.
 * @returns 0 to 1 (a cyclic scale gives `[0, 1)`), or NaN for a missing value.
 */
export function position(scale: FeatureScale, v: number): number {
  if (!Number.isFinite(v)) return NaN;
  if (scale.kind === 'cyclic') {
    const t = ((v - scale.start) % scale.period) / scale.period;
    return t < 0 ? t + 1 : t;
  }
  const span = scale.hi - scale.lo;
  if (!(span > 0)) return 0.5; // every value the same, or no values
  return Math.min(1, Math.max(0, (v - scale.lo) / span));
}

/**
 * The colour step for a position: linear maps put 0 and 1 on the first and last step; cyclic maps
 * divide the circle into {@link LUT_SIZE} equal steps, so 0 and 1 are the same step.
 *
 * @param scale - The scale.
 * @param t - From {@link position}.
 * @returns 0 to `LUT_SIZE - 1`, or `LUT_SIZE` (the missing colour) for NaN.
 */
export function step(scale: FeatureScale, t: number): number {
  if (Number.isNaN(t)) return LUT_SIZE;
  if (scale.kind === 'cyclic') return Math.floor(t * LUT_SIZE) % LUT_SIZE;
  return Math.round(t * (LUT_SIZE - 1));
}

/**
 * Viridis at t, from a polynomial fit to matplotlib's table (Matt Zucker, public domain, 2019). It
 * is within 4/255 per channel of matplotlib's first, middle and last entries (`#440154`, `#21918c`,
 * `#fde725`; tested), which is closer than the eye can tell on a point.
 *
 * @param t - 0 to 1.
 * @returns [r, g, b], each 0 to 1.
 */
export function viridis(t: number): [number, number, number] {
  const c0 = [0.2777273272234177, 0.005407344544966578, 0.3340998053353061];
  const c1 = [0.1050930431085774, 1.404613529898575, 1.384590162594685];
  const c2 = [-0.3308618287255563, 0.214847559468213, 0.09509516302823659];
  const c3 = [-4.634230498983486, -5.799100973351585, -19.33244095627987];
  const c4 = [6.228269936347081, 14.17993336680509, 56.69055260068105];
  const c5 = [4.776384997670288, -13.74514537774601, -65.35303263337234];
  const c6 = [-5.435455855934631, 4.645852612178535, 26.3124352495832];
  const ch = (k: number) => c0[k] + t * (c1[k] + t * (c2[k] + t * (c3[k] + t * (c4[k] + t * (c5[k] + t * c6[k])))));
  return [clamp01(ch(0)), clamp01(ch(1)), clamp01(ch(2))];
}

/**
 * The cyclic map at t: one turn round the OKLCH hue circle, with lightness that rises and falls once,
 * so neighbouring angles look alike, opposite ones differ in both hue and lightness, and t = 0 and
 * t = 1 are the same colour. Chroma stays inside the sRGB gamut for every hue.
 *
 * @param t - 0 to 1 (any real number: the map repeats every 1).
 * @returns [r, g, b], each 0 to 1.
 */
export function cyclic(t: number): [number, number, number] {
  const angle = 2 * Math.PI * t;
  const L = 0.66 + 0.12 * Math.cos(angle);
  const C = 0.09;
  const h = angle + 0.5; // start (−90°, an axis along x) at a blue-violet
  return oklabToSrgb(L, C * Math.cos(h), C * Math.sin(h));
}

/**
 * The {@link LUT_SIZE} colours of a scale's map, then the missing colour.
 *
 * @param kind - The scale's kind.
 * @returns `LUT_SIZE + 1` colours as `#rrggbb`.
 */
export function palette(kind: FeatureScale['kind']): string[] {
  const colours = Array.from({ length: LUT_SIZE }, (_, k) =>
    hex(kind === 'cyclic' ? cyclic(k / LUT_SIZE) : viridis(k / (LUT_SIZE - 1))),
  );
  colours.push(MISSING_COLOUR);
  return colours;
}

/**
 * The colour of one value (for the legend and the tests).
 *
 * @param scale - The scale.
 * @param v - A value; NaN gives the missing colour.
 * @returns `#rrggbb`.
 */
export function colourOf(scale: FeatureScale, v: number): string {
  const s = step(scale, position(scale, v));
  if (s === LUT_SIZE) return MISSING_COLOUR;
  return hex(scale.kind === 'cyclic' ? cyclic(s / LUT_SIZE) : viridis(s / (LUT_SIZE - 1)));
}

/** A colouring for the scatter: each point's colour step, the colours, and the number missing. */
export interface FeatureColouring {
  category: Float32Array;
  colours: string[];
  missing: number;
}

/**
 * Each point's colour, for the scatter.
 *
 * @param values - The feature column.
 * @param scale - Its scale.
 * @returns The colouring.
 */
export function featureColouring(values: Float32Array, scale: FeatureScale): FeatureColouring {
  const category = new Float32Array(values.length);
  let missing = 0;
  for (let i = 0; i < values.length; i++) {
    const s = step(scale, position(scale, values[i]));
    if (s === LUT_SIZE) missing++;
    category[i] = s;
  }
  return { category, colours: palette(scale.kind), missing };
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** OKLab (Björn Ottosson, 2020) to gamma-encoded sRGB, each channel clipped to 0..1. */
function oklabToSrgb(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const enc = (x: number) => clamp01(x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
  return [enc(lin[0]), enc(lin[1]), enc(lin[2])];
}

function hex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
}
