/**
 * The Space Slicer's slices, grid squares and reference shapes (ticket E6; inventory S10-S16).
 *
 * @remarks
 * Everything is Float64 and follows `SpaceSlicer.m` operation for operation:
 * - **Slices** (`compSliceGrouping`, `:501-513`): `proj = SCORE(:,1:2) · v`, `bounds = linspace(min,
 *   max, n + 1)` with R2024a's `linspace` ({@link linspace}), every shape starts in slice 1 and moves to
 *   slice `i` if `proj > bounds(i)`, for `i = 2 … n`. A shape exactly on an inner bound stays in the
 *   lower slice.
 * - **Slice reference** (`slicey_magoo`, `:465-466`, `:482`): the member with the smallest distance to
 *   the slicing axis, `‖SCORE(:,1:2) − proj·vᵀ‖`: the smallest |y| for x slices, the smallest |x| for
 *   y slices.
 * - **Square reference** (`writeAvgShape`, `:252-255`, `:270`): the same rule with `v = [0 1]` for every
 *   square, so the member with the smallest |x|.
 * - Ties go to the first member in ascending shape index (MATLAB's `min`, S16).
 *
 * Shape indices, slice numbers and square positions here are **0-based**; the golden file's are
 * 1-based.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */

/** The slicing axis: `x` is `v = [1 0]`, `y` is `v = [0 1]`. The Space Slicer uses no other. */
export type SliceAxis = 'x' | 'y';

/** The unit vector of an axis. */
function axisVector(axis: SliceAxis): readonly [number, number] {
  return axis === 'x' ? [1, 0] : [0, 1];
}

/**
 * MATLAB R2024a's `linspace(d1, d2, n)`: `d1 + ((0:n-1) .* (d2 - d1)) ./ (n - 1)`, with the first and
 * last values set to exactly `d1` and `d2`.
 *
 * @remarks
 * The formula differs between MATLAB releases (S11, plan Q2). This one reproduces the golden file's
 * bounds bit for bit; the similar `d1 + k · ((d2 − d1) / (n − 1))` does not. MATLAB's special case for
 * `(d2 − d1)·(n − 2)` overflowing is not copied: scores are far from that range.
 *
 * @param d1 - First value.
 * @param d2 - Last value.
 * @param n - Number of values, at least 2.
 * @returns `n` values from `d1` to `d2`.
 * @throws `RangeError` if `n` is not an integer of at least 2.
 */
export function linspace(d1: number, d2: number, n: number): Float64Array {
  if (!Number.isInteger(n) || n < 2) throw new RangeError(`linspace needs at least 2 points, not ${n}`);
  const n1 = n - 1;
  const out = new Float64Array(n);
  if (d1 === d2) return out.fill(d1);
  for (let k = 0; k <= n1; k++) out[k] = d1 + (k * (d2 - d1)) / n1;
  out[0] = d1;
  out[n1] = d2;
  return out;
}

/**
 * The projection `SCORE(:,1:2) · v` of every shape onto an axis.
 *
 * @param score - `points/score.f64`, row-major, `dims` values per shape.
 * @param dims - Values per shape (at least 2).
 * @param axis - The slicing axis.
 * @returns One value per shape.
 */
export function project(score: Float64Array, dims: number, axis: SliceAxis): Float64Array {
  const [v0, v1] = axisVector(axis);
  const n = score.length / dims;
  const proj = new Float64Array(n);
  for (let i = 0; i < n; i++) proj[i] = score[i * dims] * v0 + score[i * dims + 1] * v1;
  return proj;
}

/**
 * Each shape's distance to the slicing axis, `sqrt(diag(normproj · normproj'))` with
 * `normproj = SCORE(:,1:2) − proj · vᵀ`.
 *
 * @param score - `points/score.f64`, row-major, `dims` values per shape.
 * @param dims - Values per shape (at least 2).
 * @param axis - The slicing axis (`y` for grid squares, S15).
 * @returns One distance per shape.
 */
export function axisDistance(score: Float64Array, dims: number, axis: SliceAxis): Float64Array {
  const [v0, v1] = axisVector(axis);
  const n = score.length / dims;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = score[i * dims];
    const y = score[i * dims + 1];
    const p = x * v0 + y * v1;
    const nx = x - p * v0;
    const ny = y - p * v1;
    out[i] = Math.sqrt(nx * nx + ny * ny);
  }
  return out;
}

/** Slices along one axis: see {@link sliceAxis}. */
export interface Slices {
  /** `n + 1` bounds, from the smallest projection to the largest. */
  bounds: Float64Array;
  /** Each shape's slice, 0-based. */
  bin: Uint16Array;
  /** Each slice's members: shape indices, ascending. */
  members: Uint32Array[];
  /** Slice width, `bounds(2) − bounds(1)`; strips are scaled to it (S22). */
  step: number;
  /** Each slice's centre on its axis, the mean of its two bounds (S27). */
  centres: Float64Array;
}

/**
 * Cuts the shapes into `n` slices along an axis, as `compSliceGrouping` does.
 *
 * @param score - `points/score.f64`, row-major, `dims` values per shape.
 * @param dims - Values per shape (at least 2).
 * @param axis - The slicing axis.
 * @param n - Number of slices, 1 to 65,535.
 * @returns Bounds, each shape's slice, the members of each slice, the step and the centres.
 * @throws `RangeError` if `n` is out of range.
 */
export function sliceAxis(score: Float64Array, dims: number, axis: SliceAxis, n: number): Slices {
  if (!Number.isInteger(n) || n < 1 || n > 65_535) throw new RangeError(`Slice count must be 1 to 65535, not ${n}`);
  const proj = project(score, dims, axis);
  // MATLAB's min and max skip NaN.
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of proj) {
    if (p < lo) lo = p;
    if (p > hi) hi = p;
  }
  const bounds = linspace(lo, hi, n + 1);

  // idx = ones(N,1); for i = 2:num, idx(proj > bounds(i)) = i; end
  const bin = new Uint16Array(proj.length);
  for (let s = 0; s < proj.length; s++) {
    const p = proj[s];
    for (let k = 1; k < n; k++) if (p > bounds[k]) bin[s] = k;
  }

  const members = groupByBin(bin, n);
  const centres = new Float64Array(n);
  for (let k = 0; k < n; k++) centres[k] = (bounds[k] + bounds[k + 1]) / 2;
  return { bounds, bin, members, step: bounds[1] - bounds[0], centres };
}

/** Shape indices for each bin, ascending (MATLAB's `find(idx == i)`). */
function groupByBin(bin: Uint16Array | Uint32Array, n: number): Uint32Array[] {
  const counts = new Uint32Array(n);
  for (const b of bin) counts[b]++;
  const members = Array.from(counts, (c) => new Uint32Array(c));
  const fill = new Uint32Array(n);
  for (let s = 0; s < bin.length; s++) members[bin[s]][fill[bin[s]]++] = s;
  return members;
}

/**
 * The grid squares: square (k, j) holds the shapes in y slice k and x slice j, ascending (MATLAB's
 * `intersect(yInd, xInd)`, S12).
 *
 * @param xBin - Each shape's x slice (from {@link sliceAxis}).
 * @param yBin - Each shape's y slice.
 * @param nx - Number of x slices.
 * @param ny - Number of y slices.
 * @returns `squares[k][j]`: the members of y slice k and x slice j.
 * @throws `RangeError` if the two bin arrays differ in length.
 */
export function gridSquares(xBin: Uint16Array, yBin: Uint16Array, nx: number, ny: number): Uint32Array[][] {
  if (xBin.length !== yBin.length) throw new RangeError('xBin and yBin must have one value per shape');
  const flat = new Uint32Array(xBin.length);
  for (let s = 0; s < xBin.length; s++) flat[s] = yBin[s] * nx + xBin[s];
  const cells = groupByBin(flat, nx * ny);
  return Array.from({ length: ny }, (_, k) => cells.slice(k * nx, (k + 1) * nx));
}

/**
 * The reference shape of a slice or square: the member with the smallest distance, the first one on
 * ties (`[~, mid] = min(abs(normproj_d(members)))`).
 *
 * @param members - Shape indices, in MATLAB's order (ascending).
 * @param distance - Each shape's distance to the axis (from {@link axisDistance}).
 * @returns The reference's shape index, or −1 for no members. With only NaN distances it is the first
 * member, as MATLAB's `min` returns index 1 for an all-NaN vector.
 */
export function referenceByAxisDistance(members: ArrayLike<number>, distance: Float64Array): number {
  let best = Infinity;
  let reference = -1;
  for (let k = 0; k < members.length; k++) {
    const d = Math.abs(distance[members[k]]);
    // `<=` for the first candidate, so a lone Infinity is still a minimum; NaN never is (as in MATLAB).
    if (reference === -1 ? d <= Infinity : d < best) {
      best = d;
      reference = members[k];
    }
  }
  // All NaN: MATLAB's [~, i] = min(...) gives i = 1 (A's review of #44).
  return reference === -1 && members.length > 0 ? members[0] : reference;
}
