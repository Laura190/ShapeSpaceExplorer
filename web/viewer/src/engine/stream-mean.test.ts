/**
 * Tests for the streaming reducer (ticket E5).
 *
 * - Synthetic bundles in memory, with in-process workers that run the real worker runtime (Vitest
 *   runs in Node, which has no Web Workers): agreement with a single running sum, results that do
 *   not depend on the pool or the window, reads, cancelling and errors.
 * - **Committed fixture (CI):** the E4 fixture's Float32 outlines laid out as a bundle, with slots out
 *   of index order; golden sets `first_50`, `stack_1` and `random_500_seed_42` within plan §7.2's gate.
 * - **With `SSE_EXAMPLE_DATA`:** all five golden sets streamed from the Experiment 1 bundle on disk.
 *
 * - **Many sets in one pass** (`streamShapeMeans`): each result bit-identical to its set alone; each
 *   chunk read once; slot reads in runs and capped.
 * - **Sampled mode:** Mulberry32 against the reference algorithm; samples fixed by the seed, in
 *   selection order, and averaged with the same bits as the sample streamed exactly.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5, week 5): many sets;
 * the sampled mode.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { openFsBundle } from '../data/fs-source.node';
import { readOutlineLayout, type OutlineLayout, type OutlineManifest } from '../data/outline-cache';
import type { DataSource } from '../data/source';
import type { JobMessage, ReplyMessage } from '../workers/protocol';
import { WorkerPool, type WorkerLike } from '../workers/pool';
import { serveTasks, type WorkerScope } from '../workers/worker-runtime';
import { OUTLINE_POINTS, ShapeMeanAccumulator } from './bam';
import type { ComplexArray } from './complex';
import { ENGINE_TASKS } from './engine-tasks';
import {
  DEFAULT_SAMPLE_SEED,
  mulberry32,
  planChunks,
  planSetChunks,
  readOutline,
  SAMPLE_GENERATOR,
  sampleIndices,
  shapeMeanChunk,
  slotRuns,
  SLOT_READS,
  streamShapeMean,
  streamShapeMeans,
  type StreamResult,
  type StreamSet,
} from './stream-mean';

const FIXTURES = join(import.meta.dirname, '..', '..', '..', 'fixtures');
const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);
/** Plan §7.2: averages within 1e-5 relative to the largest |value|. */
const GATE = 1e-5;

interface GoldenSet {
  name: string;
  indices: number[];
  reference_index: number;
  mean: { re: number[]; im: number[] };
}

/** A worker on this thread serving the engine's tasks through the real runtime; moves buffers like a real one. */
class InProcessWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<ReplyMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  terminated = false;
  private readonly scope: WorkerScope = {
    onmessage: null,
    postMessage: (message, transfer) => {
      const moved = structuredClone(message, { transfer });
      setTimeout(() => {
        if (!this.terminated) this.onmessage?.({ data: moved } as MessageEvent<ReplyMessage>);
      }, 0);
    },
  };

  constructor() {
    serveTasks(ENGINE_TASKS, this.scope);
  }

  postMessage(message: JobMessage, transfer: Transferable[]): void {
    const moved = structuredClone(message, { transfer });
    setTimeout(() => {
      if (!this.terminated) this.scope.onmessage?.({ data: moved } as MessageEvent<JobMessage>);
    }, 0);
  }

  terminate(): void {
    this.terminated = true;
  }
}

const makePool = (size: number): WorkerPool => new WorkerPool({ createWorker: () => new InProcessWorker(), size, spares: 1 });

/** A bundle in memory: files by path, with a log of the ranges read. */
class MemorySource implements DataSource {
  readonly name = 'memory';
  readonly kind = 'fs' as const;
  readonly reads: { path: string; start: number; end: number }[] = [];
  /** Delay before each read resolves, in ms. */
  delayMs = 0;
  /** A path whose reads fail. */
  failing: string | null = null;

  constructor(private readonly files: Map<string, ArrayBuffer>) {}

  size(path: string): Promise<number> {
    return Promise.resolve(this.file(path).byteLength);
  }

  readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    return this.readRange(path, 0, this.file(path).byteLength, signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    this.reads.push({ path, start, end }); // logged before the check, so a read tried after a cancel shows
    signal?.throwIfAborted();
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    signal?.throwIfAborted();
    if (path === this.failing) throw new Error(`cannot read ${path}`);
    const file = this.file(path);
    if (!(0 <= start && start <= end && end <= file.byteLength)) throw new RangeError(`bad range ${start}-${end} of ${path}`);
    return file.slice(start, end);
  }

  private file(path: string): ArrayBuffer {
    const file = this.files.get(path);
    if (file === undefined) throw new Error(`no file ${path}`);
    return file;
  }
}

/**
 * Lays outlines out as a bundle: shape `order[p]` goes to chunk ⌊p / perChunk⌋, slot p mod perChunk.
 *
 * @param outlines - Outlines by shape index (Float64; stored as Float32).
 * @param shapes - Number of shapes in the bundle (indices 0 … shapes − 1); those without an outline are never selected.
 * @param order - The shapes with outlines, in storage order.
 * @param perChunk - Slots per chunk.
 */
function layOut(outlines: Map<number, ComplexArray>, shapes: number, order: number[], perChunk: number): { source: MemorySource; layout: OutlineLayout } {
  const n = outlines.get(order[0])!.re.length;
  const chunkOf = new Uint16Array(shapes);
  const slotOf = new Uint16Array(shapes);
  const files = new Map<string, ArrayBuffer>();
  const chunks: { path: string; count: number }[] = [];
  for (let first = 0; first < order.length; first += perChunk) {
    const members = order.slice(first, first + perChunk);
    const values = new Float32Array(members.length * 2 * n);
    members.forEach((shape, slot) => {
      chunkOf[shape] = chunks.length;
      slotOf[shape] = slot;
      const { re, im } = outlines.get(shape)!;
      for (let j = 0; j < n; j++) {
        values[(slot * n + j) * 2] = re[j];
        values[(slot * n + j) * 2 + 1] = im[j];
      }
    });
    const path = `shapes/chunk_${chunks.length}.f32`;
    files.set(path, values.buffer);
    chunks.push({ path, count: members.length });
  }
  return { source: new MemorySource(files), layout: { chunks, chunkOf, slotOf, pointsPerOutline: n } };
}

/** Float32-rounded random outlines (a smooth closed curve plus noise), so stored and kept values agree. */
function randomOutlines(count: number, n: number, seed: number): Map<number, ComplexArray> {
  let state = seed;
  const random = (): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const out = new Map<number, ComplexArray>();
  for (let i = 0; i < count; i++) {
    const turn = random() * 2 * Math.PI;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const t = (2 * Math.PI * j) / n + turn;
      const r = 10 + 2 * Math.cos(3 * t) + random();
      re[j] = Math.fround(r * Math.cos(t) + 50);
      im[j] = Math.fround(r * Math.sin(t) + 40);
    }
    out.set(i, { re, im });
  }
  return out;
}

/** A single running sum in selection order: MATLAB's `shapemean`. */
function serialMean(outline: (i: number) => ComplexArray, indices: number[], reference: ComplexArray): ComplexArray {
  const acc = new ShapeMeanAccumulator(reference);
  for (const i of indices) acc.add(outline(i));
  return acc.mean();
}

/** max|a − b| / max|b|. */
function relativeError(a: ComplexArray, b: { re: ArrayLike<number>; im: ArrayLike<number> }): number {
  expect(a.re.length).toBe(b.re.length);
  let diff = 0;
  let scale = 0;
  for (let k = 0; k < b.re.length; k++) {
    diff = Math.max(diff, Math.hypot(a.re[k] - b.re[k], a.im[k] - b.im[k]));
    scale = Math.max(scale, Math.hypot(b.re[k], b.im[k]));
  }
  return diff / scale;
}

describe('planChunks', () => {
  const layout: OutlineLayout = {
    chunks: [
      { path: 'a', count: 4 },
      { path: 'b', count: 4 },
    ],
    chunkOf: [1, 0, 1, 0, 1],
    slotOf: [3, 2, 0, 0, 1],
    pointsPerOutline: 4,
  };

  it('groups by chunk in chunk order, keeps selection order and repeats, and spans first to last slot', () => {
    expect(planChunks(layout, [0, 1, 2, 0, 3])).toEqual([
      { chunk: 0, slots: [2, 0], firstSlot: 0, endSlot: 3 },
      { chunk: 1, slots: [3, 0, 3], firstSlot: 0, endSlot: 4 },
    ]);
    expect(planChunks(layout, [4])).toEqual([{ chunk: 1, slots: [1], firstSlot: 1, endSlot: 2 }]);
    expect(planChunks(layout, [])).toEqual([]);
  });

  it('refuses shapes that are not in the bundle', () => {
    for (const bad of [-1, 5, 1.5, NaN]) expect(() => planChunks(layout, [0, bad])).toThrow(RangeError);
  });
});

describe('streamShapeMean on a synthetic bundle', () => {
  const n = 64;
  const outlines = randomOutlines(300, n, 7);
  // Storage order unrelated to index order, so slots are out of order within chunks.
  const order = [...outlines.keys()].sort((a, b) => ((a * 37) % 300) - ((b * 37) % 300));
  const outline = (i: number): ComplexArray => outlines.get(i)!;
  const selection = [...Array.from({ length: 150 }, (_, k) => (k * 7) % 300), 5, 5, 299];
  const reference = outline(42);

  it('matches a single running sum to 1e-12, with repeats counted', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const result = await streamShapeMean(makePool(3), source, layout, reference, selection);
    expect(result.count).toBe(selection.length);
    expect(relativeError(result.mean, serialMean(outline, selection, reference))).toBeLessThan(1e-12);
  });

  it('gives the same bits whatever the pool size and window', async () => {
    const means = [];
    for (const [size, window] of [
      [1, 1],
      [1, 4],
      [3, 2],
      [4, 9],
    ]) {
      const { source, layout } = layOut(outlines, 300, order, 32);
      source.delayMs = size; // different timing too
      means.push((await streamShapeMean(makePool(size), source, layout, reference, selection, { window })).mean);
    }
    for (const mean of means.slice(1)) {
      expect(Array.from(mean.re)).toEqual(Array.from(means[0].re));
      expect(Array.from(mean.im)).toEqual(Array.from(means[0].im));
    }
  });

  it('reads each needed chunk once, from its first selected slot to its last', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const picked = [order[40], order[35], order[33], order[200]]; // chunk 1 slots 8, 3, 1; chunk 6 slot 8
    const slotBytes = 2 * n * 4;
    const result = await streamShapeMean(makePool(2), source, layout, reference, picked);
    expect(source.reads).toEqual([
      { path: 'shapes/chunk_1.f32', start: 1 * slotBytes, end: 9 * slotBytes },
      { path: 'shapes/chunk_6.f32', start: 8 * slotBytes, end: 9 * slotBytes },
    ]);
    expect(result).toMatchObject({ chunks: 2, bytesRead: 9 * slotBytes, count: 4 });
    expect(relativeError(result.mean, serialMean(outline, picked, reference))).toBeLessThan(1e-12);
  });

  it('reads a chunk with few selected shapes slot by slot, with the same result', async () => {
    const big = layOut(outlines, 300, order, 300); // one chunk of 300: 9.4 selected slots read it whole
    const picked = [order[250], order[3], order[120], order[3]];
    const slotBytes = 2 * n * 4;
    const bySlot = await streamShapeMean(makePool(2), big.source, big.layout, reference, picked);
    expect(big.source.reads).toEqual([3, 120, 250].map((slot) => ({ path: 'shapes/chunk_0.f32', start: slot * slotBytes, end: (slot + 1) * slotBytes })));
    expect(bySlot).toMatchObject({ chunks: 1, count: 4, bytesRead: 3 * slotBytes });
    const whole = layOut(outlines, 300, order, 300);
    const inOne = await streamShapeMean(makePool(2), whole.source, whole.layout, reference, picked, { wholeChunkPer1024: 0 });
    expect(whole.source.reads).toEqual([{ path: 'shapes/chunk_0.f32', start: 3 * slotBytes, end: 251 * slotBytes }]);
    expect(Array.from(inOne.mean.re)).toEqual(Array.from(bySlot.mean.re));
    expect(Array.from(inOne.mean.im)).toEqual(Array.from(bySlot.mean.im));
    expect(relativeError(bySlot.mean, serialMean(outline, picked, reference))).toBeLessThan(1e-12);
    // Ten selected slots reach the default threshold (32 × 300 / 1024 = 9.4): one read.
    const ten = layOut(outlines, 300, order, 300);
    await streamShapeMean(makePool(2), ten.source, ten.layout, reference, order.slice(0, 10));
    expect(ten.source.reads).toHaveLength(1);
  });

  it('keeps at most `window` chunks between read and sum', async () => {
    const { source, layout } = layOut(outlines, 300, order, 10); // 30 chunks
    source.delayMs = 1;
    let open = 0;
    let most = 0;
    const read = source.readRange.bind(source);
    source.readRange = async (...args) => {
      most = Math.max(most, ++open);
      return read(...args);
    };
    const pool = makePool(2);
    const run = pool.run.bind(pool);
    pool.run = async <R>(...args: Parameters<WorkerPool['run']>): Promise<R> => {
      try {
        return await run<R>(...args);
      } finally {
        open--;
      }
    };
    await streamShapeMean(pool, source, layout, reference, [...outlines.keys()], { window: 3 });
    expect(most).toBe(3);
  });

  it('reports progress as a growing fraction of the shapes, ending at 1', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const seen: number[] = [];
    await streamShapeMean(makePool(2), source, layout, reference, selection, { onProgress: (f) => seen.push(f) });
    expect(seen.length).toBeGreaterThan(1);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(seen.at(-1)).toBe(1);
  });

  it('returns an empty average for an empty selection, without reading', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    expect(await streamShapeMean(makePool(1), source, layout, reference, [])).toEqual({
      mean: { re: new Float64Array(0), im: new Float64Array(0) },
      count: 0,
      chunks: 0,
      bytesRead: 0,
    });
    expect(source.reads).toEqual([]);
  });

  it('refuses bad shapes, a reference of the wrong length and a bad window before reading', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const pool = makePool(1);
    await expect(streamShapeMean(pool, source, layout, reference, [1, 300])).rejects.toThrow(RangeError);
    const short = { re: new Float64Array(32), im: new Float64Array(32) };
    await expect(streamShapeMean(pool, source, layout, short, [1])).rejects.toThrow(/reference of 32 points/);
    await expect(streamShapeMean(pool, source, layout, reference, [1], { window: 0 })).rejects.toThrow(RangeError);
    await expect(streamShapeMean(pool, source, layout, reference, [1], { wholeChunkPer1024: -1 })).rejects.toThrow(RangeError);
    expect(source.reads).toEqual([]);
  });

  it('rejects with the signal\'s reason when cancelled, and starts no more reads', async () => {
    const { source, layout } = layOut(outlines, 300, order, 10);
    source.delayMs = 5;
    const controller = new AbortController();
    const run = streamShapeMean(makePool(2), source, layout, reference, [...outlines.keys()], {
      signal: controller.signal,
      window: 2,
    });
    await new Promise((resolve) => setTimeout(resolve, 12));
    controller.abort();
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    const started = source.reads.length;
    expect(started).toBeLessThan(30);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(source.reads.length).toBe(started);
  });

  it('rejects at once for a signal already aborted', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    await expect(streamShapeMean(makePool(1), source, layout, reference, [1], { signal: AbortSignal.abort() })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(source.reads).toEqual([]);
  });

  it('rejects with a read\'s error', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    source.failing = 'shapes/chunk_2.f32';
    await expect(streamShapeMean(makePool(2), source, layout, reference, [...outlines.keys()])).rejects.toThrow('cannot read shapes/chunk_2.f32');
  });

  it('readOutline gives one stored outline in Float64', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    expect(await readOutline(source, layout, 123)).toEqual(outline(123));
    await expect(readOutline(source, layout, 300)).rejects.toThrow(RangeError);
  });
});

describe('planSetChunks and slotRuns', () => {
  const layout: OutlineLayout = {
    chunks: [
      { path: 'a', count: 4 },
      { path: 'b', count: 4 },
    ],
    chunkOf: [1, 0, 1, 0, 1],
    slotOf: [3, 2, 0, 0, 1],
    pointsPerOutline: 4,
  };

  it('groups several sets by chunk, sets in order, each with its slots in selection order', () => {
    expect(planSetChunks(layout, [[0, 1, 0], [], [4, 3, 2]])).toEqual([
      { chunk: 0, firstSlot: 0, endSlot: 3, distinct: [0, 2], groups: [{ set: 0, slots: [2] }, { set: 2, slots: [0] }] },
      { chunk: 1, firstSlot: 0, endSlot: 4, distinct: [0, 1, 3], groups: [{ set: 0, slots: [3, 3] }, { set: 2, slots: [1, 0] }] },
    ]);
    expect(planSetChunks(layout, [])).toEqual([]);
    expect(() => planSetChunks(layout, [[0], [7]])).toThrow(RangeError);
  });

  it('splits slots into runs of neighbours', () => {
    expect(slotRuns([1, 2, 3, 7, 9, 10])).toEqual([
      [1, 4],
      [7, 8],
      [9, 11],
    ]);
    expect(slotRuns([])).toEqual([]);
  });
});

describe('streamShapeMeans: many sets in one pass', () => {
  const n = 64;
  const outlines = randomOutlines(300, n, 11);
  const order = [...outlines.keys()].sort((a, b) => ((a * 37) % 300) - ((b * 37) % 300));
  const outline = (i: number): ComplexArray => outlines.get(i)!;
  const shared = outline(7);
  // Overlapping sets, two sharing one reference object, repeats, and an empty set.
  const sets = [
    { reference: outline(42), indices: Array.from({ length: 120 }, (_, k) => (k * 7) % 300) },
    { reference: shared, indices: [5, 5, 299, 0, 150] },
    { reference: shared, indices: Array.from({ length: 60 }, (_, k) => 299 - k * 3) },
    { reference: outline(1), indices: [] as number[] },
    { reference: outline(200), indices: [...outlines.keys()] },
  ];

  it('gives each set the same bits as streamShapeMean on that set alone, whatever the pool', async () => {
    const alone: StreamResult[] = [];
    for (const set of sets) {
      const { source, layout } = layOut(outlines, 300, order, 32);
      alone.push(await streamShapeMean(makePool(2), source, layout, set.reference, set.indices));
    }
    for (const [size, window] of [
      [1, 1],
      [3, 2],
      [5, 9],
    ]) {
      const { source, layout } = layOut(outlines, 300, order, 32);
      source.delayMs = size;
      const together = await streamShapeMeans(makePool(size), source, layout, sets, { window });
      expect(together).toHaveLength(sets.length);
      together.forEach((result, k) => {
        expect(result.count, `set ${k}`).toBe(alone[k].count);
        expect(result.chunks, `set ${k}`).toBe(alone[k].chunks);
        expect(Array.from(result.mean.re), `set ${k}`).toEqual(Array.from(alone[k].mean.re));
        expect(Array.from(result.mean.im), `set ${k}`).toEqual(Array.from(alone[k].mean.im));
      });
    }
    expect(relativeError(alone[1].mean, serialMean(outline, sets[1].indices, shared))).toBeLessThan(1e-12);
    expect(alone[3]).toMatchObject({ count: 0, chunks: 0, bytesRead: 0 });
  });

  it('reads each chunk once for all the sets', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32); // 10 chunks
    const results = await streamShapeMeans(makePool(3), source, layout, sets, { wholeChunkPer1024: 0 });
    const paths = source.reads.map((read) => read.path);
    expect(paths).toHaveLength(10);
    expect(new Set(paths).size).toBe(10);
    const bytes = source.reads.reduce((sum, read) => sum + read.end - read.start, 0);
    expect(results[0].bytesRead).toBe(bytes);
    expect(results[3].bytesRead).toBe(0);
  });

  it('reads neighbouring slots as one range, and caps one chunk\'s slot reads in flight', async () => {
    const big = layOut(outlines, 300, order, 300); // one chunk of 300 slots
    // Slots 0-2 (one run) and ten single slots far apart: 11 runs. Thirteen slots would read the chunk
    // whole by default, so slot reads are forced.
    const picked = [0, 1, 2, ...Array.from({ length: 10 }, (_, k) => 20 + k * 25)].map((slot) => order[slot]);
    big.source.delayMs = 2;
    let open = 0;
    let most = 0;
    const read = big.source.readRange.bind(big.source);
    big.source.readRange = async (...args) => {
      most = Math.max(most, ++open);
      try {
        return await read(...args);
      } finally {
        open--;
      }
    };
    const slotBytes = 2 * n * 4;
    const [result] = await streamShapeMeans(makePool(2), big.source, big.layout, [{ reference: outline(3), indices: picked }], {
      wholeChunkPer1024: Infinity,
      slotReads: 4,
    });
    expect(big.source.reads).toHaveLength(11);
    expect(big.source.reads[0]).toEqual({ path: 'shapes/chunk_0.f32', start: 0, end: 3 * slotBytes });
    expect(most).toBe(4);
    expect(result.bytesRead).toBe(13 * slotBytes);
    expect(relativeError(result.mean, serialMean(outline, picked, outline(3)))).toBeLessThan(1e-12);
    expect(SLOT_READS).toBeGreaterThanOrEqual(1);
  });

  it('reports progress over all the sets\' shapes, ending at 1', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const seen: number[] = [];
    await streamShapeMeans(makePool(2), source, layout, sets, { onProgress: (f) => seen.push(f) });
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(seen.at(-1)).toBe(1);
  });

  it('refuses a bad slot cap or a wrong reference before reading; no sets reads nothing', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const pool = makePool(1);
    await expect(streamShapeMeans(pool, source, layout, sets, { slotReads: 0 })).rejects.toThrow(RangeError);
    const short = { re: new Float64Array(8), im: new Float64Array(8) };
    await expect(streamShapeMeans(pool, source, layout, [sets[0], { reference: short, indices: [1] }])).rejects.toThrow(/reference of 8 points/);
    expect(await streamShapeMeans(pool, source, layout, [])).toEqual([]);
    expect(source.reads).toEqual([]);
  });

  it('the worker task sums each group against its own reference, and refuses a missing one', () => {
    const values = new Float32Array(2 * n * 2);
    [outline(10), outline(11)].forEach(({ re, im }, slot) => {
      for (let j = 0; j < n; j++) {
        values[(slot * n + j) * 2] = re[j];
        values[(slot * n + j) * 2 + 1] = im[j];
      }
    });
    const ref = (i: number): { re: Float64Array; im: Float64Array } => ({ re: Float64Array.from(outline(i).re), im: Float64Array.from(outline(i).im) });
    const states = shapeMeanChunk({
      bytes: values.buffer.slice(0),
      references: [ref(42), ref(7)],
      groups: [
        { reference: 1, offsets: Uint32Array.of(2 * n, 0) },
        { reference: 0, offsets: Uint32Array.of(0) },
      ],
    });
    expect(states.map((state) => state.count)).toEqual([2, 1]);
    const one = new ShapeMeanAccumulator(outline(42));
    one.add(outline(10));
    expect(Array.from(states[1].sumRe)).toEqual(Array.from(one.state().sumRe));
    expect(() => shapeMeanChunk({ bytes: values.buffer.slice(0), references: [], groups: [{ reference: 0, offsets: Uint32Array.of(0) }] })).toThrow(RangeError);
  });
});

describe('the sampled mode', () => {
  it('mulberry32 gives the reference algorithm\'s numbers', () => {
    // Seed 1, from the reference C algorithm re-written with explicit 32-bit arithmetic (week-5 log).
    const random = mulberry32(1);
    expect([random(), random(), random()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
    const again = mulberry32(2 ** 32 + 1); // the seed is taken modulo 2^32
    expect(again()).toBe(0.6270739405881613);
  });

  it('sampleIndices draws a fixed sample of positions, kept in selection order', () => {
    const selection = Array.from({ length: 1000 }, (_, k) => (k * 7919) % 1000);
    const a = sampleIndices(selection, 100, 5);
    expect(a).toHaveLength(100);
    expect(Array.from(sampleIndices(selection, 100, 5))).toEqual(Array.from(a));
    expect(Array.from(sampleIndices(selection, 100, 6))).not.toEqual(Array.from(a));
    // In selection order: each drawn shape's position is after the previous one's.
    const positionOf = new Map(selection.map((shape, k) => [shape, k]));
    const positions = Array.from(a, (shape) => positionOf.get(shape)!);
    expect([...positions].sort((x, y) => x - y)).toEqual(positions);
    expect(new Set(positions).size).toBe(100);
    // Small enough: the whole selection, unchanged. The default seed is DEFAULT_SAMPLE_SEED.
    expect(Array.from(sampleIndices([4, 2, 2], 3))).toEqual([4, 2, 2]);
    expect(Array.from(sampleIndices(selection, 10))).toEqual(Array.from(sampleIndices(selection, 10, DEFAULT_SAMPLE_SEED)));
    for (const bad of [0, -1, 1.5, NaN]) expect(() => sampleIndices(selection, bad)).toThrow(RangeError);
    expect(() => sampleIndices(selection, 10, 0.5)).toThrow(RangeError);
  });

  it('sampleIndices draws positions, so a repeated shape can come up twice, and every position about equally often', () => {
    const counts = new Array<number>(20).fill(0);
    let repeats = 0;
    for (let seed = 0; seed < 2000; seed++) {
      const drawn = sampleIndices([...Array.from({ length: 19 }, (_, k) => k), 0], 5, seed); // shape 0 at positions 0 and 19
      if (drawn.filter((shape) => shape === 0).length === 2) repeats++;
      for (const shape of drawn) counts[shape]++;
    }
    expect(repeats).toBeGreaterThan(0);
    // Each position is drawn with probability 5/20: 500 of 2,000 times, so about 1,000 for shape 0.
    for (let shape = 1; shape < 19; shape++) expect(Math.abs(counts[shape] - 500), `shape ${shape}`).toBeLessThan(100);
    expect(Math.abs(counts[0] - 1000)).toBeLessThan(150);
  });

  const n = 64;
  const outlines = randomOutlines(300, n, 23);
  const order = [...outlines.keys()].sort((a, b) => ((a * 37) % 300) - ((b * 37) % 300));
  const reference = outlines.get(9)!;
  const big = Array.from({ length: 250 }, (_, k) => (k * 11) % 300);
  const small = [3, 1, 4, 1, 5];

  it('averages a large set over its sample, with the same bits as that sample streamed exactly, and says so', async () => {
    const { source, layout } = layOut(outlines, 300, order, 32);
    const [sampled, exact] = await streamShapeMeans(
      makePool(3),
      source,
      layout,
      [
        { reference, indices: big },
        { reference, indices: small },
      ],
      { sample: { max: 40, seed: 7 } },
    );
    expect(sampled.count).toBe(40);
    expect(sampled.sampled).toEqual({ of: 250, generator: SAMPLE_GENERATOR, seed: 7 });
    expect(SAMPLE_GENERATOR).toBe('mulberry32');
    const again = layOut(outlines, 300, order, 32);
    const direct = await streamShapeMean(makePool(1), again.source, again.layout, reference, sampleIndices(big, 40, 7));
    expect(Array.from(sampled.mean.re)).toEqual(Array.from(direct.mean.re));
    expect(Array.from(sampled.mean.im)).toEqual(Array.from(direct.mean.im));
    expect(exact.sampled).toBeUndefined();
    expect(exact.count).toBe(5);
  });

  it('gives the same sample whatever the pool, records the default seed, and refuses a bad max or seed', async () => {
    const means = [];
    for (const size of [1, 4]) {
      const { source, layout } = layOut(outlines, 300, order, 32);
      const [result] = await streamShapeMeans(makePool(size), source, layout, [{ reference, indices: big }], { sample: { max: 60 } });
      expect(result.sampled).toEqual({ of: 250, generator: 'mulberry32', seed: DEFAULT_SAMPLE_SEED });
      means.push(Array.from(result.mean.re));
    }
    expect(means[1]).toEqual(means[0]);
    const { source, layout } = layOut(outlines, 300, order, 32);
    const pool = makePool(1);
    for (const sample of [{ max: 0 }, { max: 2.5 }, { max: 10, seed: 1.5 }]) {
      await expect(streamShapeMeans(pool, source, layout, [{ reference, indices: big }], { sample })).rejects.toThrow(RangeError);
    }
    expect(source.reads).toEqual([]);
  });
});

describe('streamShapeMean: golden sets from the committed fixture (CI)', () => {
  const n = OUTLINE_POINTS;
  const dir = join(FIXTURES, 'bam-exp1');
  const meta = JSON.parse(readFileSync(join(dir, 'vectors.json'), 'utf8')) as { f32_shapes: number[]; f32_gate_sets: string[] };
  const bytes = readFileSync(join(dir, 'outlines.f32'));
  const values = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const outlines = new Map<number, ComplexArray>();
  meta.f32_shapes.forEach((shape, k) => {
    outlines.set(shape, {
      re: Float64Array.from({ length: n }, (_, j) => values[(k * n + j) * 2]),
      im: Float64Array.from({ length: n }, (_, j) => values[(k * n + j) * 2 + 1]),
    });
  });
  const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURES, 'golden-exp1', 'golden_exp1.subset.json.gz'))).toString('utf8')) as {
    index_sets: { sets: GoldenSet[] };
  };
  // Reversed storage order: slots run against index order, unlike a real bundle.
  const { source, layout } = layOut(outlines, Math.max(...meta.f32_shapes) + 1, [...meta.f32_shapes].reverse(), 97);

  it.each(meta.f32_gate_sets)('%s: within the §7.2 gate of MATLAB, and 1e-12 of a single running sum', async (name) => {
    const set = golden.index_sets.sets.find((s) => s.name === name)!;
    const indices = set.indices.map((i) => i - 1);
    const reference = outlines.get(set.reference_index - 1)!;
    const result = await streamShapeMean(makePool(3), source, layout, reference, indices);
    expect(result.count).toBe(indices.length);
    expect(relativeError(result.mean, set.mean)).toBeLessThan(GATE);
    expect(relativeError(result.mean, set.mean)).toBeLessThan(1e-7);
    expect(relativeError(result.mean, serialMean((i) => outlines.get(i)!, indices, reference))).toBeLessThan(1e-12);
  });

  it('streams all three sets in one pass, each with the same bits as alone', async () => {
    const chosen = meta.f32_gate_sets.map((name) => golden.index_sets.sets.find((s) => s.name === name)!);
    const sets = chosen.map((set) => ({ reference: outlines.get(set.reference_index - 1)!, indices: set.indices.map((i) => i - 1) }));
    const together = await streamShapeMeans(makePool(3), source, layout, sets);
    for (const [k, set] of sets.entries()) {
      const alone = await streamShapeMean(makePool(2), source, layout, set.reference, set.indices);
      expect(Array.from(together[k].mean.re), chosen[k].name).toEqual(Array.from(alone.mean.re));
      expect(Array.from(together[k].mean.im), chosen[k].name).toEqual(Array.from(alone.mean.im));
      expect(relativeError(together[k].mean, chosen[k].mean), chosen[k].name).toBeLessThan(GATE);
    }
  });
});

describe.skipIf(!haveData)('streamShapeMean on the Experiment 1 bundle: all five golden sets (SSE_EXAMPLE_DATA)', () => {
  it('streams every golden set from disk within the §7.2 gate', async () => {
    const source = await openFsBundle(BUNDLE);
    const manifest = JSON.parse(new TextDecoder().decode(await source.readFile('manifest.json'))) as OutlineManifest;
    const layout = await readOutlineLayout(source, manifest);
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } };
    const pool = makePool(4);
    for (const set of golden.index_sets.sets) {
      const reference = await readOutline(source, layout, set.reference_index - 1);
      const started = performance.now();
      const result = await streamShapeMean(pool, source, layout, reference, set.indices.map((i) => i - 1));
      const error = relativeError(result.mean, set.mean);
      if (process.env.BAM_REPORT) {
        console.log(
          `${set.name} n=${result.count}: ${error.toExponential(2)}, ${result.chunks} chunks, ` +
            `${(result.bytesRead / 2 ** 20).toFixed(1)} MiB, ${(performance.now() - started).toFixed(0)} ms (in-process workers)`,
        );
      }
      expect(result.count, set.name).toBe(set.indices.length);
      expect(error, set.name).toBeLessThan(GATE);
      expect(error, set.name).toBeLessThan(1e-7);
    }
    pool.terminate();
  });

  it('samples 2,000 of all 7,845 shapes within 2e-2 of the exact average (the sample is labelled approximate)', async () => {
    const source = await openFsBundle(BUNDLE);
    const manifest = JSON.parse(new TextDecoder().decode(await source.readFile('manifest.json'))) as OutlineManifest;
    const layout = await readOutlineLayout(source, manifest);
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } };
    const all = golden.index_sets.sets.find((set) => set.name === 'all')!;
    const set = { reference: await readOutline(source, layout, all.reference_index - 1), indices: all.indices.map((i) => i - 1) };
    const pool = makePool(4);
    const [exact] = await streamShapeMeans(pool, source, layout, [set]);
    for (const seed of [1, 2, 3]) {
      const [sampled] = await streamShapeMeans(pool, source, layout, [set], { sample: { max: 2000, seed } });
      expect(sampled.sampled).toEqual({ of: 7845, generator: 'mulberry32', seed });
      // Measured 5e-3 to 9e-3 on seeds 1-5 (week-5 log); far outside the 1e-5 gate, hence the label.
      expect(relativeError(sampled.mean, exact.mean)).toBeLessThan(2e-2);
      expect(relativeError(sampled.mean, exact.mean)).toBeGreaterThan(GATE);
    }
    pool.terminate();
  });

  it('streams all five golden sets in one pass, each with the same bits as alone', async () => {
    const source = await openFsBundle(BUNDLE);
    const manifest = JSON.parse(new TextDecoder().decode(await source.readFile('manifest.json'))) as OutlineManifest;
    const layout = await readOutlineLayout(source, manifest);
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } };
    const pool = makePool(4);
    const sets: StreamSet[] = [];
    for (const set of golden.index_sets.sets) {
      sets.push({ reference: await readOutline(source, layout, set.reference_index - 1), indices: set.indices.map((i) => i - 1) });
    }
    const started = performance.now();
    const together = await streamShapeMeans(pool, source, layout, sets);
    const ms = performance.now() - started;
    let separately = 0;
    for (const [k, set] of sets.entries()) {
      const alone = await streamShapeMean(pool, source, layout, set.reference, set.indices);
      separately += alone.bytesRead;
      const name = golden.index_sets.sets[k].name;
      expect(Array.from(together[k].mean.re), name).toEqual(Array.from(alone.mean.re));
      expect(Array.from(together[k].mean.im), name).toEqual(Array.from(alone.mean.im));
    }
    if (process.env.BAM_REPORT) {
      console.log(
        `one pass, ${sets.length} sets: ${(together[0].bytesRead / 2 ** 20).toFixed(1)} MiB read ` +
          `(${(separately / 2 ** 20).toFixed(1)} MiB one set at a time), ${ms.toFixed(0)} ms (in-process workers)`,
      );
    }
    expect(together[0].bytesRead).toBeLessThan(separately);
    pool.terminate();
  });
});
