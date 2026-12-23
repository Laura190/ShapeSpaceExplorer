/**
 * The medoid reference shape (ticket E6; inventory S17): the shape with the smallest sum of Euclidean
 * distances, in `SCORE(:,1:2)`, to every shape in the set.
 *
 * @remarks
 * MATLAB's `getCenterCoordinate` (`SpaceSlicer.m:195-210`, and a copy in `InteractiveShapeSlicer.m`)
 * is a double loop: for each `i`, `cd = cd + sqrt((x(i)-x(j))^2 + (y(i)-y(j))^2)` over `j = 1 … n` in
 * order, then `if cd < cDist`, so **the first minimum wins** on ties. {@link medoid} gets the same sums
 * bit for bit while computing each distance only once:
 * - `(a − b)² = (b − a)²` exactly, so distance (i, j) equals distance (j, i);
 * - with `i` outer and `j > i` inner, each distance is added to both sums. Sum `j` then receives its
 *   terms from `i = 0 … j − 1` in increasing order, then its own inner loop adds `j + 1 … n − 1`: the
 *   same order as MATLAB's row `j` (MATLAB also adds the zero distance to itself, which changes
 *   nothing).
 *
 * The work is still O(n²): n (n − 1) / 2 square roots. Run it in a worker ({@link runMedoid} in
 * `./medoid-job`) for large sets.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E6).
 */

/** Result of {@link medoid}. */
export interface MedoidResult {
  /** Position of the medoid **in the set** (0-based), or −1 for an empty set (S18). */
  position: number;
  /** Its sum of distances to every member. */
  distanceSum: number;
  /**
   * The second-smallest sum minus the smallest (`Infinity` for a set of one). Near 0 means the choice
   * is fragile: the golden file records the same quantity (`medoid_runner_up_gap`).
   */
  runnerUpGap: number;
}

/** Options for {@link medoid}. */
export interface MedoidOptions {
  /** Called now and then with the fraction of the work done, from 0 to 1. */
  onProgress?: (fraction: number) => void;
  /** Roughly how many distances between progress reports (default 4 million). */
  progressEvery?: number;
}

/**
 * Finds the medoid of the points (x[k], y[k]), exactly as `getCenterCoordinate` does.
 *
 * @param x - First coordinate of each member, in the set's order.
 * @param y - Second coordinate; same length as `x`.
 * @param options - Progress reporting.
 * @returns The medoid's position in the set, its distance sum and the gap to the runner-up.
 * @throws `RangeError` if `x` and `y` differ in length.
 */
export function medoid(x: Float64Array, y: Float64Array, options: MedoidOptions = {}): MedoidResult {
  const n = x.length;
  if (y.length !== n) throw new RangeError(`x has ${n} values but y has ${y.length}`);
  if (n === 0) return { position: -1, distanceSum: Number.NaN, runnerUpGap: Number.NaN };

  const { onProgress, progressEvery = 4_000_000 } = options;
  const total = (n * (n - 1)) / 2;
  let done = 0;
  let nextReport = progressEvery;
  const sums = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const xi = x[i];
    const yi = y[i];
    let si = sums[i];
    for (let j = i + 1; j < n; j++) {
      const dx = xi - x[j];
      const dy = yi - y[j];
      const d = Math.sqrt(dx * dx + dy * dy);
      si += d;
      sums[j] += d;
    }
    sums[i] = si;
    done += n - 1 - i;
    if (onProgress !== undefined && done >= nextReport) {
      onProgress(done / total);
      nextReport = done + progressEvery;
    }
  }
  onProgress?.(1);

  // `if cd < cDist`: strict, scanning in order, so the first minimum wins. A NaN sum never wins, as in
  // MATLAB (NaN < anything is false).
  let position = -1;
  let best = Infinity;
  let second = Infinity;
  for (let i = 0; i < n; i++) {
    const s = sums[i];
    if (s < best) {
      second = best;
      best = s;
      position = i;
    } else if (s < second) {
      second = s;
    }
  }
  return { position, distanceSum: best, runnerUpGap: second - best };
}

/**
 * Copies the first two `SCORE` columns of the given shapes, in the given order, ready for
 * {@link medoid}.
 *
 * @param score - The bundle's `points/score.f64`: row-major, `dims` values per shape.
 * @param dims - Values per shape (`manifest.layers.points.score_dims`).
 * @param indices - Shape indices (0-based), in the set's order.
 * @returns The x and y coordinates.
 */
export function gatherXY(score: Float64Array, dims: number, indices: ArrayLike<number>): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(indices.length);
  const y = new Float64Array(indices.length);
  for (let k = 0; k < indices.length; k++) {
    const row = indices[k] * dims;
    x[k] = score[row];
    y[k] = score[row + 1];
  }
  return { x, y };
}
