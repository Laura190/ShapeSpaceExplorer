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
 * - **Many sets in one pass** ({@link streamShapeMeans}): each chunk is read once and summed once per
 *   set with shapes in it, each set against its own reference. Merged per set in chunk order, so each
 *   result is bit-identical to that set averaged alone.
 * - **Sampled mode** (`options.sample`): a set larger than `max` is averaged over a fixed-seed sample
 *   of `max` of its shapes ({@link sampleIndices}: Mulberry32, partial Fisher–Yates over the set's
 *   positions, then back in selection order). The generator and seed are in the result, so a run can
 *   be repeated, and the UI labels it "approximate (N of M)" (R1).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5, week 5): many sets
 * in one pass; slot reads in runs, capped per chunk; the fixed-seed sampled mode.
 */
import type { DataSource } from '../data/source';
import type { OutlineLayout } from '../data/outline-cache';
import type { RunOptions, WorkerPool } from '../workers/pool';
import type { TaskContext } from '../workers/worker-runtime';
import { ShapeMeanAccumulator, type ShapeMeanState } from './bam';
import type { ComplexArray } from './complex';

/** The worker task's name. */
export const SHAPEMEAN_CHUNK_TASK = 'shapemean-chunk';

/** One set's part of a `shapemean-chunk` job. */
export interface ShapeMeanChunkGroup {
  /** Which of the payload's `references` the set aligns to. */
  reference: number;
  /** Where each of the set's shapes starts in `bytes`, in Float32 values, in the order to add them. */
  offsets: Uint32Array;
}

/** What the `shapemean-chunk` job receives: one chunk's bytes, and the sets with shapes in it. */
export interface ShapeMeanChunkPayload {
  /** Part of a chunk's outlines file: interleaved little-endian Float32 (re, im) pairs. Moved. */
  bytes: ArrayBuffer;
  /** The reference outlines the groups align to (Float64), each sent once however many sets share it. */
  references: { re: Float64Array; im: Float64Array }[];
  /** One entry per set with shapes in the chunk. */
  groups: ShapeMeanChunkGroup[];
}

/**
 * The worker's side: aligns one chunk's shapes to each set's reference, and sums each set's shapes.
 *
 * @param payload - A {@link ShapeMeanChunkPayload}.
 * @param context - Used to move the sums back instead of copying them.
 * @returns One state (sums and count) per group, in the groups' order.
 * @throws `RangeError` if a group names a missing reference, a reference's parts differ in length, or an
 * offset runs past the bytes.
 */
export function shapeMeanChunk(payload: unknown, context?: Pick<TaskContext, 'transfer'>): ShapeMeanState[] {
  const { bytes, references, groups } = payload as ShapeMeanChunkPayload;
  const pairs = new Float32Array(bytes);
  const states = groups.map(({ reference, offsets }) => {
    const ref = references[reference] as { re: Float64Array; im: Float64Array } | undefined;
    if (ref === undefined) throw new RangeError(`No reference ${reference}; the job has ${references.length}`);
    if (ref.re.length !== ref.im.length) {
      throw new RangeError(`Reference ${reference} has ${ref.re.length} real and ${ref.im.length} imaginary parts`);
    }
    const acc = new ShapeMeanAccumulator(ref);
    for (const offset of offsets) acc.addInterleaved(pairs, offset);
    return acc.state();
  });
  context?.transfer(...states.flatMap((state) => [state.sumRe.buffer, state.sumIm.buffer]));
  return states;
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

/** One chunk's part of several selections: what {@link planSetChunks} returns. */
export interface SetsChunkPlan {
  /** The chunk's id. */
  chunk: number;
  /** First and one-past-last slot any set needs. */
  firstSlot: number;
  endSlot: number;
  /** The distinct slots any set needs, ascending. */
  distinct: number[];
  /** The sets with shapes in this chunk, in set order, each with its slots in selection order. */
  groups: { set: number; slots: number[] }[];
}

const checkShape = (layout: OutlineLayout, shape: number): void => {
  const shapes = layout.chunkOf.length;
  if (!Number.isInteger(shape) || shape < 0 || shape >= shapes) {
    throw new RangeError(`Shape ${shape} is not in the bundle, which has shapes 0 to ${shapes - 1}`);
  }
};

/**
 * Groups several selections by chunk, so each chunk is read once for all of them.
 *
 * @param layout - Where each shape is.
 * @param sets - The selections, each a list of 0-based shapes in order.
 * @returns One plan per chunk that holds a shape of any set, in chunk order.
 * @throws `RangeError` if an index is not a shape of the bundle.
 */
export function planSetChunks(layout: OutlineLayout, sets: readonly ArrayLike<number>[]): SetsChunkPlan[] {
  const byChunk = new Map<number, Map<number, number[]>>();
  sets.forEach((indices, set) => {
    for (let k = 0; k < indices.length; k++) {
      const shape = indices[k];
      checkShape(layout, shape);
      const chunk = layout.chunkOf[shape];
      let groups = byChunk.get(chunk);
      if (groups === undefined) byChunk.set(chunk, (groups = new Map<number, number[]>()));
      let slots = groups.get(set);
      if (slots === undefined) groups.set(set, (slots = []));
      slots.push(layout.slotOf[shape]);
    }
  });
  return [...byChunk.entries()]
    .sort(([a], [b]) => a - b)
    .map(([chunk, groups]) => {
      const all = new Set<number>();
      for (const slots of groups.values()) for (const slot of slots) all.add(slot);
      const distinct = [...all].sort((a, b) => a - b);
      return {
        chunk,
        firstSlot: distinct[0],
        endSlot: distinct[distinct.length - 1] + 1,
        distinct,
        // Map keeps insertion order, and sets were visited in order, so groups are in set order.
        groups: [...groups.entries()].map(([set, slots]) => ({ set, slots })),
      };
    });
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
  return planSetChunks(layout, [indices]).map(({ chunk, firstSlot, endSlot, groups }) => ({
    chunk,
    slots: groups[0].slots,
    firstSlot,
    endSlot,
  }));
}

/**
 * Splits ascending slots into runs of consecutive slots, so neighbours are read as one range.
 *
 * @param distinct - Distinct slots, ascending.
 * @returns `[first, end)` pairs, ascending.
 */
export function slotRuns(distinct: readonly number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const slot of distinct) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last[1] === slot) last[1] = slot + 1;
    else runs.push([slot, slot + 1]);
  }
  return runs;
}

/** Options for {@link streamShapeMeans} and {@link streamShapeMean}. */
export interface StreamOptions extends RunOptions {
  /** Most chunks being read or summed at once; defaults to the pool's size plus 2. */
  window?: number;
  /**
   * Smallest number of a chunk's needed slots, per 1,024 slots of chunk, for which the chunk is read
   * in one piece rather than slot by slot (default 32, as the outline cache). 0 means always in one
   * piece, `Infinity` always slot by slot.
   */
  wholeChunkPer1024?: number;
  /**
   * Most slot reads in flight for one chunk read slot by slot (default {@link SLOT_READS}). Neighbouring
   * slots are read as one range, which counts as one read.
   */
  slotReads?: number;
  /**
   * The sampled mode: each set with more than `max` shapes is averaged over a fixed-seed sample of `max`
   * of them ({@link sampleIndices}); smaller sets stay exact. Omitted: every set is exact.
   */
  sample?: { max: number; seed?: number };
}

/** The sampled mode's generator, recorded in each sampled result. */
export const SAMPLE_GENERATOR = 'mulberry32';

/** The sampled mode's seed when none is given. */
export const DEFAULT_SAMPLE_SEED = 1;

/**
 * Mulberry32 (Tommy Ettinger, public domain): a 32-bit generator, plenty for drawing at most tens of
 * thousands of shapes.
 *
 * @param seed - Any integer; taken modulo 2^32.
 * @returns A function giving the next number in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A fixed-seed sample of a selection: `size` of its positions, drawn without replacement by a partial
 * Fisher–Yates shuffle driven by {@link mulberry32}, then put back in selection order. Positions are
 * drawn, not shapes, so a shape selected twice can be drawn twice, as repeats count in `shapemean`.
 *
 * @param indices - The selection, in order.
 * @param size - How many to draw; the whole selection (unchanged) when it has no more than this.
 * @param seed - The generator's seed.
 * @returns The sampled shapes, in selection order.
 * @throws `RangeError` if `size` is not a positive integer or the seed is not an integer.
 */
export function sampleIndices(indices: ArrayLike<number>, size: number, seed: number = DEFAULT_SAMPLE_SEED): Uint32Array {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`A sample size must be a positive integer, not ${size}`);
  if (!Number.isInteger(seed)) throw new RangeError(`A seed must be an integer, not ${seed}`);
  const m = indices.length;
  if (m <= size) return Uint32Array.from(indices);
  const random = mulberry32(seed);
  const positions = new Uint32Array(m);
  for (let k = 0; k < m; k++) positions[k] = k;
  for (let k = 0; k < size; k++) {
    const pick = k + Math.floor(random() * (m - k));
    const kept = positions[k];
    positions[k] = positions[pick];
    positions[pick] = kept;
  }
  const chosen = positions.subarray(0, size).sort();
  return Uint32Array.from(chosen, (position) => indices[position]);
}

/** Default cap on one chunk's slot reads in flight. See the week-5 log for the measurement. */
export const SLOT_READS = 8;

/** What {@link streamShapeMean} returns, and {@link streamShapeMeans} returns per set. */
export interface StreamResult {
  /** The average; empty (length 0) for an empty selection, as `shapemean` returns `[]`. */
  mean: ComplexArray;
  /** Shapes averaged (repeats counted). */
  count: number;
  /** Chunks that hold a shape of this set. */
  chunks: number;
  /**
   * Bytes of outlines the whole call read. Reads are shared between sets, so this is the same for
   * every set of one {@link streamShapeMeans} call.
   */
  bytesRead: number;
  /**
   * Present only when the set was sampled: `count` of `of` shapes, drawn by `generator` from `seed`.
   * Label it "approximate (count of of)".
   */
  sampled?: { of: number; generator: typeof SAMPLE_GENERATOR; seed: number };
}

/** One selection for {@link streamShapeMeans}. */
export interface StreamSet {
  /** The reference outline (`CSD.point(reference).coords_comp`), in Float64. Sets may share one object. */
  reference: ComplexArray;
  /** The selected shapes, 0-based, in order. */
  indices: ArrayLike<number>;
}

/** Runs `work` on each item with at most `limit` running at once; results in the items' order. */
async function limited<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const runner = async (): Promise<void> => {
    while (next < items.length) {
      const k = next++;
      out[k] = await work(items[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return out;
}

/**
 * Exact `shapemean`s of several selections in one pass: each chunk is read once and fed to every set
 * with shapes in it, through the pool's workers. Slicer slices, grid squares and groups each have their
 * own reference.
 *
 * @remarks Each set's chunk sums are merged in chunk order, as {@link streamShapeMean} merges them, so
 * every result is bit-identical to averaging that set alone, whatever the pool's size or the other sets.
 *
 * @param pool - A pool of engine workers (`createEngineWorker`).
 * @param source - The bundle.
 * @param layout - Its outline layout (`readOutlineLayout`).
 * @param sets - The selections, each with its reference.
 * @param options - Progress (a fraction of all sets' shapes summed, 0 to 1), cancellation, the window,
 * the read rules and the sampled mode.
 * @returns One result per set, in the sets' order; a sampled set's result says so in `sampled`.
 * @throws `RangeError` if an index is not a shape of the bundle, a reference has the wrong length, the
 * window or `slotReads` is below 1, `wholeChunkPer1024` is negative, or `sample` has a bad `max` or
 * `seed`.
 * @throws The signal's reason if cancelled, or what a read or a job throws.
 */
export async function streamShapeMeans(
  pool: WorkerPool,
  source: DataSource,
  layout: OutlineLayout,
  sets: readonly StreamSet[],
  options: StreamOptions = {},
): Promise<StreamResult[]> {
  const { signal, onProgress } = options;
  const window = options.window ?? pool.size + 2;
  if (!Number.isInteger(window) || window < 1) throw new RangeError(`The window must be at least 1, not ${window}`);
  const wholeChunkPer1024 = options.wholeChunkPer1024 ?? 32;
  if (!(wholeChunkPer1024 >= 0)) throw new RangeError(`wholeChunkPer1024 must be 0 or more, not ${wholeChunkPer1024}`);
  const slotReads = options.slotReads ?? SLOT_READS;
  if (!Number.isInteger(slotReads) || slotReads < 1) throw new RangeError(`slotReads must be at least 1, not ${slotReads}`);
  const n = layout.pointsPerOutline;
  const sample = options.sample;
  if (sample !== undefined) {
    if (!Number.isInteger(sample.max) || sample.max < 1) throw new RangeError(`sample.max must be a positive integer, not ${sample.max}`);
    if (sample.seed !== undefined && !Number.isInteger(sample.seed)) throw new RangeError(`sample.seed must be an integer, not ${sample.seed}`);
  }
  const seed = sample?.seed ?? DEFAULT_SAMPLE_SEED;
  // Sampling happens before planning, so the sample cannot depend on the pool or the reads.
  const chosen = sets.map(({ indices }) => (sample !== undefined && indices.length > sample.max ? sampleIndices(indices, sample.max, seed) : indices));

  // Each distinct reference object is converted to Float64 once; sets that share it share the copy.
  const referenceIds = new Map<ComplexArray, number>();
  const references: { re: Float64Array; im: Float64Array }[] = [];
  const setReference = sets.map(({ reference }) => {
    let id = referenceIds.get(reference);
    if (id === undefined) {
      if (reference.re.length !== n || reference.im.length !== n) {
        throw new RangeError(`A reference of ${reference.re.length} points, but the bundle's outlines have ${n}`);
      }
      id = references.length;
      referenceIds.set(reference, id);
      references.push({ re: Float64Array.from(reference.re), im: Float64Array.from(reference.im) });
    }
    return id;
  });
  const plans = planSetChunks(layout, chosen);
  signal?.throwIfAborted();

  const slotValues = 2 * n;
  const slotBytes = slotValues * 4;
  const sums: ShapeMeanState[][] = new Array<ShapeMeanState[]>(plans.length);
  let next = 0;
  let summed = 0;
  let bytesRead = 0;
  const total = chosen.reduce((sum, indices) => sum + indices.length, 0);

  const runOne = async (k: number): Promise<void> => {
    const plan = plans[k];
    const chunk = layout.chunks[plan.chunk];
    let bytes: ArrayBuffer;
    let valueAt: (slot: number) => number;
    if (plan.distinct.length >= (wholeChunkPer1024 * chunk.count) / 1024) {
      bytes = await source.readRange(chunk.path, plan.firstSlot * slotBytes, plan.endSlot * slotBytes, signal);
      valueAt = (slot) => (slot - plan.firstSlot) * slotValues;
    } else {
      // Runs of neighbouring slots are read as one range, at most `slotReads` at once. Packed in slot
      // order, the bytes are the distinct slots one after another.
      const runs = slotRuns(plan.distinct);
      const parts = await limited(runs, slotReads, ([first, end]) => source.readRange(chunk.path, first * slotBytes, end * slotBytes, signal));
      const packed = new Uint8Array(plan.distinct.length * slotBytes);
      let at = 0;
      for (const part of parts) {
        packed.set(new Uint8Array(part), at);
        at += part.byteLength;
      }
      bytes = packed.buffer;
      const position = new Map(plan.distinct.map((slot, i) => [slot, i]));
      valueAt = (slot) => position.get(slot)! * slotValues;
    }
    bytesRead += bytes.byteLength;
    // Only the references this chunk's sets use go with the job.
    const local = new Map<number, number>();
    const jobReferences: { re: Float64Array; im: Float64Array }[] = [];
    const groups = plan.groups.map(({ set, slots }) => {
      const id = setReference[set];
      let reference = local.get(id);
      if (reference === undefined) {
        reference = jobReferences.length;
        local.set(id, reference);
        jobReferences.push(references[id]);
      }
      return { reference, offsets: Uint32Array.from(slots, valueAt) };
    });
    const payload: ShapeMeanChunkPayload = { bytes, references: jobReferences, groups };
    sums[k] = await pool.run<ShapeMeanState[]>({ task: SHAPEMEAN_CHUNK_TASK, payload, transfer: [bytes] }, { signal });
    for (const state of sums[k]) summed += state.count;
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

  // Each set's sums, merged in chunk order.
  const accs = sets.map((_, set) => new ShapeMeanAccumulator(references[setReference[set]]));
  const chunks = new Array<number>(sets.length).fill(0);
  plans.forEach((plan, k) => {
    plan.groups.forEach(({ set }, g) => {
      accs[set].merge(sums[k][g]);
      chunks[set]++;
    });
  });
  const empty = (): ComplexArray => ({ re: new Float64Array(0), im: new Float64Array(0) });
  return accs.map((acc, set) => {
    const result: StreamResult = {
      mean: acc.count === 0 ? empty() : acc.mean(),
      count: acc.count,
      chunks: chunks[set],
      bytesRead: acc.count === 0 ? 0 : bytesRead,
    };
    if (chosen[set] !== sets[set].indices) result.sampled = { of: sets[set].indices.length, generator: SAMPLE_GENERATOR, seed };
    return result;
  });
}

/**
 * An exact `shapemean` of one selection, streamed through the pool's workers: {@link streamShapeMeans}
 * with one set.
 *
 * @param pool - A pool of engine workers (`createEngineWorker`).
 * @param source - The bundle.
 * @param layout - Its outline layout (`readOutlineLayout`).
 * @param reference - The reference outline (`CSD.point(middle_idx).coords_comp`), in Float64.
 * @param indices - The selected shapes, 0-based, in order.
 * @param options - Progress (a fraction of the shapes summed, 0 to 1), cancellation, the window and
 * the read rules.
 * @returns The average and what it cost.
 * @throws `RangeError` if an index is not a shape of the bundle, the window or `slotReads` is below 1 or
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
  const [result] = await streamShapeMeans(pool, source, layout, [{ reference, indices }], options);
  return result;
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
