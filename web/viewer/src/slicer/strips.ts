/**
 * The Space Slicer's average strips (ticket U3): one average shape per x slice (drawn in blue) and per
 * y slice (green), as `slicey_magoo` draws them (`SpaceSlicer.m:457-497`).
 *
 * @remarks
 * - **One pass:** every slice of both axes is averaged in one call of the averager. The view passes
 *   E7's `onePassAverager` (E5's `streamShapeMeans`), so each chunk of outlines is read once for all
 *   the slices, and the numbers are the ones E7 checks against MATLAB.
 * - **Display:** each mean goes through E6's `slicerDisplay` with the slice width, giving the `display`
 *   stage: conjugated, turned to its first principal axis, flipped, turned by 45°, and scaled to half a
 *   slice width (`0.5·step·s / (1.1·max|s|)`). Drawn at the slice's centre on its axis.
 * - **Empty slices** give `null`, shown as empty, as MATLAB's `avshapes{i} = []`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import type { ComplexArray } from '../engine/complex';
import { slicerDisplay } from '../engine/display';
import type { SliceAxis } from '../engine/slicer';
import type { Averager } from '../validate/averages';
import { stripItems, type SlicerLayout } from './layout';

/** MATLAB's strip colours (`SpaceSlicer.m:12-14`): x slices blue, y slices green; points orange. */
export const SLICER_COLOURS = {
  x: '#8aa4d0', // [138 164 208]/255, blueCol
  y: '#a7bc44', // [167 188 68]/255, greenCol
  points: '#ed5e30', // [237 94 48]/255, orangeCol
  bounds: '#808080', // [0.5 0.5 0.5], the content-only figure's bound lines
} as const;

/** One strip shape, ready to draw. */
export interface StripShape {
  axis: SliceAxis;
  /** The slice, 0-based. */
  slice: number;
  /** Shapes averaged. */
  count: number;
  /** The reference shape (−1 for an empty slice). */
  reference: number;
  /** The slice's centre on its axis (score units). */
  centre: number;
  /**
   * The display shape, in score units around (0, 0): add the centre on the slice's axis to place it.
   * `null` for an empty slice.
   */
  shape: ComplexArray | null;
  /** True if the display normalisation collapsed the shape to a point (S24). */
  collapsed: boolean;
}

/** Both strips: what {@link computeStrips} returns. */
export interface Strips {
  /** The slice counts they were computed for. */
  nx: number;
  ny: number;
  x: StripShape[];
  y: StripShape[];
}

/**
 * Averages every slice of both axes in one pass, and normalises each mean for display.
 *
 * @param layout - From `slicerLayout`.
 * @param average - Averages several sets in one pass (`onePassAverager`).
 * @param signal - Cancels it.
 * @param onProgress - The fraction of shapes summed, 0 to 1.
 * @returns The x and y strip shapes, in slice order.
 * @throws What the averager throws, including the signal's reason when cancelled.
 */
export async function computeStrips(layout: SlicerLayout, average: Averager, signal?: AbortSignal, onProgress?: (fraction: number) => void): Promise<Strips> {
  const items = stripItems(layout);
  const means = await average(
    items.map((item) => item.set),
    signal,
    onProgress,
  );
  const strips: Strips = { nx: layout.nx, ny: layout.ny, x: [], y: [] };
  items.forEach((item, k) => {
    const slices = layout[item.axis];
    const mean = means[k];
    const empty = item.set.indices.length === 0 || mean.re.length === 0;
    const steps = empty ? null : slicerDisplay(mean, slices.step);
    strips[item.axis].push({
      axis: item.axis,
      slice: item.slice,
      count: item.set.indices.length,
      reference: item.set.reference,
      centre: slices.centres[item.slice],
      shape: steps?.display ?? null,
      collapsed: steps?.collapsed ?? false,
    });
  });
  return strips;
}

/**
 * An SVG path for a closed outline, `M x y L … Z`, from shape coordinates to the page: `(re, im)` maps
 * to `(ox + re·scale, oy − im·scale)` (y up, as MATLAB's axes).
 *
 * @param shape - The outline.
 * @param ox - Page x of the shape's origin.
 * @param oy - Page y of the shape's origin.
 * @param scale - Page units per score unit.
 * @returns The path's `d`; empty for no points.
 */
export function outlinePath(shape: ComplexArray, ox: number, oy: number, scale: number): string {
  const n = shape.re.length;
  if (n === 0) return '';
  const parts: string[] = [];
  for (let k = 0; k < n; k++) parts.push(`${k === 0 ? 'M' : 'L'}${(ox + shape.re[k] * scale).toFixed(2)} ${(oy - shape.im[k] * scale).toFixed(2)}`);
  return `${parts.join('')}Z`;
}
