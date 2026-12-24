/**
 * The Space Slicer view's layout (ticket U3): slices, bounds, grid squares and their counts, the
 * strips' sets, and the two CSV tables, all from the store's points with no engine work, so a change
 * of slice count recomputes at once.
 *
 * @remarks
 * Built on E6's `sliceAxis` and `gridSquares` (`engine/slicer.ts`), which follow `SpaceSlicer.m`
 * operation for operation. This module only arranges their output for the view:
 * - **Strip references** (`slicey_magoo`, `:482`): an x slice's reference is its member nearest the x
 *   axis (smallest |y|), a y slice's the member nearest the y axis (smallest |x|).
 * - **Square counts** (`calculateAllHistos`, `:431`): `matrix(k, j) = length(intersect(yInd, xInd))`.
 * - **CSV tables** (`writeToFile`, `:342`): `4_Table_Square_Histograms.csv` (one column, `Squares`, for
 *   all shapes; `:92`) and `4_Table_Group_Histograms.csv` (one column per group; `:149`, U6's
 *   `groupHistogramsCsv`).
 *
 * Indices here are 0-based; the CSVs' square names are 1-based, as MATLAB writes them.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { groupHistogramsCsv, squareGroupCounts, type GroupMembership } from '../data/groups';
import { axisDistance, gridSquares, referenceByAxisDistance, sliceAxis, type SliceAxis, type Slices } from '../engine/slicer';
import type { AverageSet } from '../validate/averages';

/** The Slicer's arrangement of the shapes for one pair of slice counts: see {@link slicerLayout}. */
export interface SlicerLayout {
  /** Number of x slices (columns). */
  nx: number;
  /** Number of y slices (rows). */
  ny: number;
  /** The x slices: bounds, each shape's slice, members, step and centres. */
  x: Slices;
  /** The y slices. */
  y: Slices;
  /** Each x slice's reference shape (−1 for an empty slice). */
  xReferences: Int32Array;
  /** Each y slice's reference shape (−1 for an empty slice). */
  yReferences: Int32Array;
  /** `squares[k][j]`: the shapes in y slice k and x slice j, ascending. */
  squares: Uint32Array[][];
  /** `squareCounts[k][j]`: how many shapes square (k, j) holds. */
  squareCounts: number[][];
}

/**
 * Slices the shapes along both axes, and forms the grid squares and the strips' references.
 *
 * @param score - `points/score.f64`, row-major, `dims` values per shape.
 * @param dims - Values per shape (at least 2).
 * @param nx - Number of x slices.
 * @param ny - Number of y slices.
 * @returns The layout.
 * @throws `RangeError` if a count is out of `sliceAxis`'s range.
 */
export function slicerLayout(score: Float64Array, dims: number, nx: number, ny: number): SlicerLayout {
  const x = sliceAxis(score, dims, 'x', nx);
  const y = sliceAxis(score, dims, 'y', ny);
  const squares = gridSquares(x.bin, y.bin, nx, ny);
  return {
    nx,
    ny,
    x,
    y,
    xReferences: references(score, dims, 'x', x),
    yReferences: references(score, dims, 'y', y),
    squares,
    squareCounts: squares.map((row) => row.map((cell) => cell.length)),
  };
}

/** Each slice's reference: the member nearest the slicing axis (`slicey_magoo`, `:465-482`). */
function references(score: Float64Array, dims: number, axis: SliceAxis, slices: Slices): Int32Array {
  const distance = axisDistance(score, dims, axis);
  return Int32Array.from(slices.members, (members) => referenceByAxisDistance(members, distance));
}

/** One strip shape to compute: which axis and slice, and the set to average. */
export interface StripItem {
  axis: SliceAxis;
  /** The slice, 0-based. */
  slice: number;
  set: AverageSet;
}

/**
 * The strips' sets, x slices first, then y slices, each in slice order: what one pass of the
 * averager takes (E5: every chunk read once for all of them). An empty slice's set is empty.
 *
 * @param layout - From {@link slicerLayout}.
 * @returns `nx + ny` items.
 */
export function stripItems(layout: SlicerLayout): StripItem[] {
  const items: StripItem[] = [];
  for (const axis of ['x', 'y'] as const) {
    const slices = layout[axis];
    const refs = axis === 'x' ? layout.xReferences : layout.yReferences;
    slices.members.forEach((indices, slice) => items.push({ axis, slice, set: { reference: refs[slice], indices } }));
  }
  return items;
}

/** The two CSV files' names, as MATLAB writes them in `Figures/SpaceSlicer/Slicer_<x>x_<y>y/`. */
export const SQUARE_CSV = '4_Table_Square_Histograms.csv';
export const GROUP_CSV = '4_Table_Group_Histograms.csv';

/**
 * Writes `4_Table_Square_Histograms.csv` as MATLAB's `writeToFile(matrix, squareNames, {'Squares'},
 * ...)` does (`SpaceSlicer.m:92`), byte for byte.
 *
 * @remarks
 * The same writer as the group table, with one column named `Squares`: a header ` , Squares`, then a
 * row `y_<k>_x_<j>,<count>,` per square, x within y, `\n` line ends.
 *
 * @param counts - `counts[k][j]`, from {@link SlicerLayout.squareCounts}.
 * @returns The file's text.
 */
export function squareHistogramsCsv(counts: readonly (readonly number[])[]): string {
  return groupHistogramsCsv(
    ['Squares'],
    counts.map((row) => row.map((c) => [c])),
  );
}

/**
 * Writes `4_Table_Group_Histograms.csv` for the layout's squares (`SpaceSlicer.m:149`).
 *
 * @param layout - From {@link slicerLayout}.
 * @param names - The group names, in order.
 * @param membership - The groups' members, for the same shapes.
 * @returns The file's text.
 */
export function groupHistogramsCsvFor(layout: SlicerLayout, names: readonly string[], membership: GroupMembership): string {
  return groupHistogramsCsv(names, squareGroupCounts(layout.squares, membership));
}
