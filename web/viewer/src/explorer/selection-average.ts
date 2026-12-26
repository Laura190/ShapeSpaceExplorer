/**
 * The Explorer's average (ticket U2): a selection's medoid as the reference, and its `shapemean`
 * aligned to it, as `InteractiveShapeSlicer.m` computes them (`getCenterCoordinate`, then
 * `shapemean(csd, selectedIdx, mIdx, 0)`; not conjugated: only the Space Slicer conjugates).
 *
 * @remarks
 * - **Order.** MATLAB's brushed points come in `SCORE` row order, so `selectedIdx` is ascending, as
 *   the store's `selectedVisible` is. The medoid's tie rule (the first wins) therefore matches.
 * - **The medoid** runs in a worker (E6), exact up to {@link MEDOID_EXACT_MAX} shapes (X0 decision 6);
 *   above that, over a fixed-seed sample of that many ({@link sampleIndices}), labelled approximate.
 * - **The average** is always exact, over every shape (E5's stream; all 37,818 shapes of Experiment 3
 *   take under a second).
 * - **The overlay** ({@link overlayOutlines}) draws up to {@link OVERLAY_MAX} of the selected outlines,
 *   each aligned to the reference as `shapemean` aligns it, read through E2's cache (plan G4).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import type { OutlineCache, OutlineLayout } from '../data/outline-cache';
import type { DataSource } from '../data/source';
import { applyAlignment, bam, bamFields } from '../engine/bam';
import type { ComplexArray } from '../engine/complex';
import { gatherXY } from '../engine/medoid';
import { runMedoid } from '../engine/medoid-job';
import { DEFAULT_SAMPLE_SEED, readOutline, sampleIndices, streamShapeMeans } from '../engine/stream-mean';
import type { WorkerPool } from '../workers/pool';

/** Largest selection whose medoid is exact (X0 decision 6). */
export const MEDOID_EXACT_MAX = 40_000;

/** Most outlines the overlay draws (plan U2). */
export const OVERLAY_MAX = 1_000;

/** A fixed-seed sample of a larger set: `count` of `of`. */
export interface Sampled {
  count: number;
  of: number;
  seed: number;
}

/** What {@link averageSelection} returns. */
export interface SelectionAverage {
  /** Shapes averaged (all of the selection). */
  n: number;
  /** The reference: the medoid's shape index, 0-based. */
  reference: number;
  /** Its outline (`coords_comp`). */
  referenceOutline: ComplexArray;
  /** The average, aligned to the reference. */
  mean: ComplexArray;
  /** Present when the medoid was found over a sample: "approximate (count of of)". */
  medoidSampled?: Sampled;
  /** The medoid's distance-sum gap to the runner-up; near 0 means a near tie. */
  runnerUpGap: number;
}

/** What {@link averageSelection} needs from the engine and the bundle. */
export interface AverageInputs {
  pool: WorkerPool;
  source: DataSource;
  layout: OutlineLayout;
  /** The bundle's `points/score.f64` and its width. */
  score: Float64Array;
  dims: number;
}

/** Which step is running, and how far it is (0 to 1). */
export interface AverageProgress {
  step: 'medoid' | 'average';
  fraction: number;
}

/**
 * The medoid and average of a selection.
 *
 * @param inputs - The pool, bundle and scores.
 * @param indices - The selection, 0-based, ascending (the store's `selectedVisible`); not empty.
 * @param options - Cancellation, progress, and the largest exact medoid (default {@link MEDOID_EXACT_MAX}).
 * @returns The reference and the average.
 * @throws `RangeError` for an empty selection; the signal's reason if cancelled; what the jobs throw.
 */
export async function averageSelection(
  inputs: AverageInputs,
  indices: Uint32Array,
  options: { signal?: AbortSignal; onProgress?: (p: AverageProgress) => void; medoidMax?: number } = {},
): Promise<SelectionAverage> {
  const { pool, source, layout, score, dims } = inputs;
  const { signal, onProgress, medoidMax = MEDOID_EXACT_MAX } = options;
  if (indices.length === 0) throw new RangeError('Nothing is selected');

  const sampled = indices.length > medoidMax;
  const members = sampled ? sampleIndices(indices, medoidMax, DEFAULT_SAMPLE_SEED) : indices;
  const { x, y } = gatherXY(score, dims, members);
  onProgress?.({ step: 'medoid', fraction: 0 });
  const found = await runMedoid(pool, x, y, { signal, onProgress: (fraction) => onProgress?.({ step: 'medoid', fraction }) });
  const reference = members[found.position];

  onProgress?.({ step: 'average', fraction: 0 });
  const referenceOutline = await readOutline(source, layout, reference, signal);
  const [result] = await streamShapeMeans(pool, source, layout, [{ reference: referenceOutline, indices }], {
    signal,
    onProgress: (fraction) => onProgress?.({ step: 'average', fraction }),
  });
  return {
    n: result.count,
    reference,
    referenceOutline,
    mean: result.mean,
    runnerUpGap: found.runnerUpGap,
    ...(sampled ? { medoidSampled: { count: members.length, of: indices.length, seed: DEFAULT_SAMPLE_SEED } } : {}),
  };
}

/** What {@link overlayOutlines} returns. */
export interface Overlay {
  /** The outlines, aligned to the reference. */
  outlines: ComplexArray[];
  /** Their shape indices, 0-based. */
  shapes: Uint32Array;
  /** Present when the selection had more than the cap. */
  sampled?: Sampled;
}

/**
 * The selected outlines for the overlay, each aligned to the reference as `shapemean` aligns it.
 *
 * @param cache - E2's outline cache.
 * @param reference - The reference outline.
 * @param indices - The selection, 0-based.
 * @param options - The cap (default {@link OVERLAY_MAX}) and cancellation.
 * @returns At most `max` aligned outlines; a fixed-seed sample above it.
 * @throws The signal's reason if cancelled; what the cache throws.
 */
export async function overlayOutlines(
  cache: OutlineCache,
  reference: ComplexArray,
  indices: Uint32Array,
  options: { max?: number; signal?: AbortSignal } = {},
): Promise<Overlay> {
  const max = options.max ?? OVERLAY_MAX;
  const shapes = indices.length > max ? sampleIndices(indices, max, DEFAULT_SAMPLE_SEED) : indices;
  // Timed for `npm run perf` (week 9): the read and the alignment, as performance measures.
  const started = performance.now();
  const read = await cache.get(shapes, options.signal);
  const readEnd = performance.now();
  const ref = bamFields(reference);
  const n = reference.re.length;
  const scratch = { re: new Float64Array(n), im: new Float64Array(n) };
  const outlines: ComplexArray[] = [];
  for (let k = 0; k < shapes.length; k++) {
    // Yield now and then, so a thousand alignments don't hold the page.
    if (k % 200 === 199) {
      await new Promise((r) => setTimeout(r, 0));
      options.signal?.throwIfAborted();
    }
    const pairs = read.get(shapes[k])!;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      re[j] = pairs[2 * j];
      im[j] = pairs[2 * j + 1];
    }
    const own = bamFields({ re, im });
    outlines.push(applyAlignment({ re, im }, bam(own.sum, ref.sum, own.fftConj, ref.fftFlip, scratch)));
  }
  const alignEnd = performance.now();
  performance.measure('sse:overlay-read', { start: started, end: readEnd });
  performance.measure('sse:overlay-align', { start: readEnd, end: alignEnd });
  return {
    outlines,
    shapes,
    ...(shapes.length < indices.length ? { sampled: { count: shapes.length, of: indices.length, seed: DEFAULT_SAMPLE_SEED } } : {}),
  };
}
