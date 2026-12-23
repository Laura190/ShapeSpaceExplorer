/**
 * The streaming reducer (ticket E5): an exact `shapemean` over any set of shapes, streamed chunk by
 * chunk through the worker pool, so working memory stays flat however many shapes are averaged
 * (plan G4).
 *
 * @remarks
 * - **Reads:** straight from the {@link DataSource}, by X0 decision 3's rule, as the display cache
 *   reads: a chunk with few selected shapes (under 32 per 1,024 slots, by default) is read slot by
 *   slot; any other is read once, from its first selected slot to its last. The display cache (E2) is
 *   not used: it keeps outlines for drawing, and averaging a whole bundle through it would only evict
 *   them. A bundle's chunks are not in index order (Experiment 1's first 50 shapes are in 7 of its 8
 *   chunks), so the slot reads matter for small selections.
 * - **Workers:** the chunk's bytes are *moved* to a worker (task `shapemean-chunk`), which aligns its
 *   shapes to the reference and returns their sums. The bytes are then gone from both threads.
 * - **Flat memory:** at most `window` chunks are between "read started" and "summed" at once (by
 *   default the pool's size plus 2, so reads overlap the work). A chunk's bytes stay on the main thread
 *   until the pool sends its job, so at most `window` chunks' bytes are alive anywhere. The sums kept
 *   for merging are 8 KiB a chunk (512 points).
 * - **Deterministic:** each chunk's sum is formed in the order its shapes were selected, and the
 *   chunks' sums are merged in chunk order at the end. The result therefore does not depend on the
 *   pool's size or on which worker finishes first. It differs from MATLAB's single running sum only by
 *   the order of the additions: about 1e-16 relative per shape.
 * - **Cancelling:** the signal aborts the reads and the pool's jobs, and the call rejects with the
 *   signal's reason. Repeated restarts must keep cancels on one pool at least 100 ms apart (plan E3):
 *   go through {@link RestartCoalescer} rather than aborting directly.
 * - This is the single-accumulator path. Many accumulators in one pass (all slices at once) and the
 *   fixed-seed sampled mode follow (week 5).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 */
import type { DataSource } from '../data/source';
import type { OutlineLayout } from '../data/outline-cache';
import type { RunOptions, WorkerPool } from '../workers/pool';
import type { TaskContext } from '../workers/worker-runtime';
import { ShapeMeanAccumulator, type ShapeMeanState } from './bam';
import type { ComplexArray } from './complex';

/** The worker task's name. */
export const SHAPEMEAN_CHUNK_TASK = 'shapemean-chunk';

/** What the `shapemean-chunk` job receives. */
export interface ShapeMeanChunkPayload {
  /** Part of a chunk's outlines file: interleaved little-endian Float32 (re, im) pairs. Moved. */
  bytes: ArrayBuffer;
  /** Where each shape to add starts in `bytes`, in Float32 values, in the order to add them. */
  offsets: Uint32Array;
  /** The reference outline's real parts (Float64). */
  referenceRe: Float64Array;
  /** The reference outline's imaginary parts (Float64). */
  referenceIm: Float64Array;
}

/**
 * The worker's side: aligns one chunk's shapes to the reference and sums them.
 *
 * @param payload - A {@link ShapeMeanChunkPayload}.
 * @param context - Used to move the sums back instead of copying them.
 * @returns The sums and their count.
 * @throws `RangeError` if an offset runs past the bytes, or the reference's parts differ in length.
 */
export function shapeMeanChunk(payload: unknown, context?: Pick<TaskContext, 'transfer'>): ShapeMeanState {
  const { bytes, offsets, referenceRe, referenceIm } = payload as ShapeMeanChunkPayload;
  if (referenceRe.length !== referenceIm.length) {
    throw new RangeError(`The reference has ${referenceRe.length} real and ${referenceIm.length} imaginary parts`);
  }
  const pairs = new Float32Array(bytes);
  const acc = new ShapeMeanAccumulator({ re: referenceRe, im: referenceIm });
  for (const offset of offsets) acc.addInterleaved(pairs, offset);
  const state = acc.state();
  context?.transfer(state.sumRe.buffer, state.sumIm.buffer);
  return state;
}

/** One chunk's part of a selection. */
export interface ChunkPlan {
  /** The chunk's id. */
  chunk: number;
  /** First and one-past-last slot to read. */
  firstSlot: number;
  endSlot: number;
  /** The selected shapes' slots, in selection order (repeats kept, as MATLAB adds them twice). */
  slots: number[];
}

/**
 * Groups a selection by chunk.
 *
 * @param layout - Where each shape is.
 * @param indices - The selected shapes, 0-based.
 * @returns One plan per chunk that holds a selected shape, in chunk order.
 * @throws `RangeError` if an index is not a shape of the bundle.
 */
export function planChunks(layout: OutlineLayout, indices: ArrayLike<number>): ChunkPlan[] {
  const byChunk = new Map<number, number[]>();
  const shapes = layout.chunkOf.length;
  for (let k = 0; k < indices.length; k++) {
    const shape = indices[k];
    if (!Number.isInteger(shape) || shape < 0 || shape >= shapes) {
      throw new RangeError(`Shape ${shape} is not in the bundle, which has shapes 0 to ${shapes - 1}`);
    }
    const chunk = layout.chunkOf[shape];
    let slots = byChunk.get(chunk);
    if (slots === undefined) byChunk.set(chunk, (slots = []));
    slots.push(layout.slotOf[shape]);
  }
  return [...byChunk.entries()]
    .sort(([a], [b]) => a - b)
    .map(([chunk, slots]) => {
      let first = slots[0];
      let last = slots[0];
      for (const slot of slots) {
        if (slot < first) first = slot;
        if (slot > last) last = slot;
      }
      return { chunk, slots, firstSlot: first, endSlot: last + 1 };
    });
}

/** Options for {@link streamShapeMean}. */
export interface StreamOptions extends RunOptions {
  /** Most chunks being read or summed at once; defaults to the pool's size plus 2. */
  window?: number;
  /**
   * Smallest number of a chunk's selected slots, per 1,024 slots of chunk, for which the chunk is read
   * in one piece rather than slot by slot (default 32, as the outline cache). 0 means always in one
   * piece, `Infinity` always slot by slot.
   */
  wholeChunkPer1024?: number;
}

/** What {@link streamShapeMean} returns. */
export interface StreamResult {
  /** The average; empty (length 0) for an empty selection, as `shapemean` returns `[]`. */
  mean: ComplexArray;
  /** Shapes averaged (repeats counted). */
  count: number;
  /** Chunks read. */
  chunks: number;
  /** Bytes of outlines read. */
  bytesRead: number;
}

/**
 * An exact `shapemean` of a selection, streamed through the pool's workers.
 *
 * @param pool - A pool of engine workers (`createEngineWorker`).
 * @param source - The bundle.
 * @param layout - Its outline layout (`readOutlineLayout`).
 * @param reference - The reference outline (`CSD.point(middle_idx).coords_comp`), in Float64.
 * @param indices - The selected shapes, 0-based, in order.
 * @param options - Progress (a fraction of the shapes summed, 0 to 1), cancellation, the window and
 * the read rule.
 * @returns The average and what it cost.
 * @throws `RangeError` if an index is not a shape of the bundle, the window is below 1 or
 * `wholeChunkPer1024` is negative.
 * @throws The signal's reason if cancelled, or what a read or a job throws.
 */
export async function streamShapeMean(
  pool: WorkerPool,
  source: DataSource,
  layout: OutlineLayout,
  reference: ComplexArray,
  indices: ArrayLike<number>,
  options: StreamOptions = {},
): Promise<StreamResult> {
  const { signal, onProgress } = options;
  const window = options.window ?? pool.size + 2;
  if (!Number.isInteger(window) || window < 1) throw new RangeError(`The window must be at least 1, not ${window}`);
  const wholeChunkPer1024 = options.wholeChunkPer1024 ?? 32;
  if (!(wholeChunkPer1024 >= 0)) throw new RangeError(`wholeChunkPer1024 must be 0 or more, not ${wholeChunkPer1024}`);
  const n = layout.pointsPerOutline;
  if (reference.re.length !== n || reference.im.length !== n) {
    throw new RangeError(`A reference of ${reference.re.length} points, but the bundle's outlines have ${n}`);
  }
  const plans = planChunks(layout, indices);
  signal?.throwIfAborted();
  const empty = { re: new Float64Array(0), im: new Float64Array(0) };
  if (plans.length === 0) return { mean: empty, count: 0, chunks: 0, bytesRead: 0 };

  const slotValues = 2 * n;
  const slotBytes = slotValues * 4;
  const referenceRe = Float64Array.from(reference.re);
  const referenceIm = Float64Array.from(reference.im);
  const sums: ShapeMeanState[] = new Array<ShapeMeanState>(plans.length);
  let next = 0;
  let summed = 0;
  let bytesRead = 0;
  const total = indices.length;

  const runOne = async (k: number): Promise<void> => {
    const plan = plans[k];
    const chunk = layout.chunks[plan.chunk];
    const distinct = [...new Set(plan.slots)].sort((a, b) => a - b);
    let bytes: ArrayBuffer;
    let valueAt: (slot: number) => number;
    if (distinct.length >= (wholeChunkPer1024 * chunk.count) / 1024) {
      bytes = await source.readRange(chunk.path, plan.firstSlot * slotBytes, plan.endSlot * slotBytes, signal);
      valueAt = (slot) => (slot - plan.firstSlot) * slotValues;
    } else {
      const parts = await Promise.all(distinct.map((slot) => source.readRange(chunk.path, slot * slotBytes, (slot + 1) * slotBytes, signal)));
      const packed = new Uint8Array(parts.length * slotBytes);
      parts.forEach((part, i) => packed.set(new Uint8Array(part), i * slotBytes));
      bytes = packed.buffer;
      const position = new Map(distinct.map((slot, i) => [slot, i]));
      valueAt = (slot) => position.get(slot)! * slotValues;
    }
    bytesRead += bytes.byteLength;
    const payload: ShapeMeanChunkPayload = {
      bytes,
      offsets: Uint32Array.from(plan.slots, valueAt),
      referenceRe,
      referenceIm,
    };
    sums[k] = await pool.run<ShapeMeanState>({ task: SHAPEMEAN_CHUNK_TASK, payload, transfer: [bytes] }, { signal });
    summed += sums[k].count;
    onProgress?.(summed / total);
  };

  // `window` lanes, each taking the next chunk until none is left. The first failure (a cancel, a
  // read or a job) stops every lane from taking more, and is what the call rejects with.
  let failure: { error: unknown } | null = null;
  const lane = async (): Promise<void> => {
    while (failure === null && next < plans.length) {
      const k = next++;
      try {
        await runOne(k);
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(window, plans.length) }, lane));
  if (failure !== null) throw (failure as { error: unknown }).error;

  const acc = new ShapeMeanAccumulator({ re: referenceRe, im: referenceIm });
  for (const state of sums) acc.merge(state);
  return { mean: acc.mean(), count: acc.count, chunks: plans.length, bytesRead };
}

/**
 * Reads one shape's outline as a Float64 complex array, for example the reference.
 *
 * @param source - The bundle.
 * @param layout - Its outline layout.
 * @param shape - The shape, 0-based.
 * @param signal - Cancels the read.
 * @returns The outline.
 * @throws `RangeError` if `shape` is not a shape of the bundle.
 */
export async function readOutline(source: DataSource, layout: OutlineLayout, shape: number, signal?: AbortSignal): Promise<ComplexArray> {
  if (!Number.isInteger(shape) || shape < 0 || shape >= layout.chunkOf.length) {
    throw new RangeError(`Shape ${shape} is not in the bundle, which has shapes 0 to ${layout.chunkOf.length - 1}`);
  }
  const n = layout.pointsPerOutline;
  const slotBytes = 2 * n * 4;
  const start = layout.slotOf[shape] * slotBytes;
  const pairs = new Float32Array(await source.readRange(layout.chunks[layout.chunkOf[shape]].path, start, start + slotBytes, signal));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    re[j] = pairs[2 * j];
    im[j] = pairs[2 * j + 1];
  }
  return { re, im };
}
