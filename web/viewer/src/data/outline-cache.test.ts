/**
 * Unit tests for the outline cache (ticket E2): eviction order, the budget, cancellation, plus the
 * slot-or-chunk reads and deduplication, against a fake DataSource that counts and can hold reads.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E2).
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BundleError, readPoints } from './bundle';
import { openFsBundle } from './fs-source.node';
import { OutlineCache, openOutlineCache, type OutlineLayout } from './outline-cache';
import { FileNotFoundError, type DataSource } from './source';

const POINTS = 4; // points per outline, kept small: 4 × 2 × 4 = 32 bytes per outline
const SLOT = POINTS * 2 * 4;

/** Outline values that identify the shape: shape s, value k is s + k / 100. */
const valuesOf = (shape: number): number[] => Array.from({ length: POINTS * 2 }, (_, k) => shape + k / 100);

/**
 * A bundle in memory: `chunks` chunks of `perChunk` shapes, shape s in chunk ⌊s / perChunk⌋ at slot
 * s mod perChunk, but stored in reverse slot order so the slot table matters.
 */
function makeBundle(chunkCount: number, perChunk: number) {
  const n = chunkCount * perChunk;
  const chunkOf = new Uint16Array(n);
  const slotOf = new Uint16Array(n);
  const files = new Map<string, ArrayBuffer>();
  for (let c = 0; c < chunkCount; c++) {
    const data = new Float32Array(perChunk * POINTS * 2);
    for (let k = 0; k < perChunk; k++) {
      const shape = c * perChunk + k;
      const slot = perChunk - 1 - k;
      chunkOf[shape] = c;
      slotOf[shape] = slot;
      data.set(valuesOf(shape), slot * POINTS * 2);
    }
    files.set(`shapes/chunk-${c}.f32`, data.buffer);
  }
  const layout: OutlineLayout = {
    chunks: Array.from({ length: chunkCount }, (_, c) => ({ path: `shapes/chunk-${c}.f32`, count: perChunk })),
    chunkOf,
    slotOf,
    pointsPerOutline: POINTS,
  };
  return { n, files, layout, chunkOf, slotOf };
}

/** A DataSource over in-memory files that logs reads and can hold them until released. */
class FakeSource implements DataSource {
  readonly name = 'fake';
  readonly kind = 'fs';
  readonly reads: { path: string; start: number; end: number }[] = [];
  aborted = 0;
  /** While true, reads wait for {@link FakeSource.release}. */
  hold = false;
  private readonly held: (() => void)[] = [];

  constructor(private readonly files: Map<string, ArrayBuffer>) {}

  size(path: string): Promise<number> {
    const f = this.files.get(path);
    return f === undefined ? Promise.reject(new FileNotFoundError(path)) : Promise.resolve(f.byteLength);
  }

  readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    return this.readRange(path, 0, this.files.get(path)?.byteLength ?? 0, signal);
  }

  readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    this.reads.push({ path, start, end });
    return new Promise((resolve, reject) => {
      const finish = (): void => {
        const f = this.files.get(path);
        if (f === undefined) reject(new FileNotFoundError(path));
        else resolve(f.slice(start, end));
      };
      signal?.addEventListener('abort', () => {
        this.aborted++;
        reject(signal.reason as Error);
      });
      if (this.hold) this.held.push(finish);
      else queueMicrotask(finish);
    });
  }

  /** Lets every held read finish. */
  release(): void {
    this.hold = false;
    for (const f of this.held.splice(0)) f();
  }

  /** Number of reads started. */
  get count(): number {
    return this.reads.length;
  }
}

/** A cache over a fresh bundle of 4 chunks × 64 shapes. */
function setUp(options: ConstructorParameters<typeof OutlineCache>[2] = {}) {
  const bundle = makeBundle(4, 64);
  const source = new FakeSource(bundle.files);
  const cache = new OutlineCache(source, bundle.layout, options);
  return { bundle, source, cache };
}

/** Resolves after pending microtasks and timers. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('OutlineCache reads', () => {
  it('returns each shape\'s own outline, found through the slot table', async () => {
    const { cache } = setUp();
    const got = await cache.get([3, 70, 255]);
    for (const s of [3, 70, 255]) expect(Array.from(got.get(s)!)).toEqual(valuesOf(s).map(Math.fround));
  });

  it('reads single slots when a chunk needs few outlines, and the whole chunk when it needs many', async () => {
    // 64-shape chunks: the default switch is 32 × 64 / 1024 = 2 outlines.
    const { cache, source } = setUp();
    await cache.get([5]); // one from chunk 0: a slot
    expect(source.reads).toEqual([{ path: 'shapes/chunk-0.f32', start: (63 - 5) * SLOT, end: (64 - 5) * SLOT }]);
    await cache.get([64, 65, 66]); // three from chunk 1: the whole chunk
    expect(source.reads[1]).toEqual({ path: 'shapes/chunk-1.f32', start: 0, end: 64 * SLOT });
    expect(cache.stats).toMatchObject({ slotReads: 1, chunkReads: 1, bytesRead: SLOT + 64 * SLOT });
  });

  it('can be told to always read slots, or always whole chunks', async () => {
    const slots = setUp({ wholeChunkPer1024: Infinity });
    await slots.cache.get([0, 1, 2, 3]);
    expect(slots.cache.stats).toMatchObject({ slotReads: 4, chunkReads: 0 });
    const chunks = setUp({ wholeChunkPer1024: 0 });
    await chunks.cache.get([0]);
    expect(chunks.cache.stats).toMatchObject({ slotReads: 0, chunkReads: 1 });
  });

  it('serves repeats from the cache and counts hits and misses', async () => {
    const { cache, source } = setUp();
    await cache.get([1, 1, 2]);
    const reads = source.count;
    const again = await cache.get([2, 1]);
    expect(source.count).toBe(reads);
    expect([...again.keys()].sort()).toEqual([1, 2]);
    expect(cache.stats).toMatchObject({ hits: 2, misses: 2 });
  });

  it('takes any iterable, a generator included', async () => {
    const { cache } = setUp();
    function* some(): Generator<number> {
      yield 7;
      yield 8;
    }
    expect([...(await cache.get(some())).keys()]).toEqual([7, 8]);
  });

  it('refuses a shape outside the bundle, and an already-aborted signal', async () => {
    const { cache } = setUp();
    await expect(cache.get([256])).rejects.toThrow(RangeError);
    await expect(cache.get([-1])).rejects.toThrow(RangeError);
    const controller = new AbortController();
    controller.abort();
    await expect(cache.get([0], controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('passes on a read error, and reads again on the next request', async () => {
    const { bundle, source, cache } = setUp();
    const saved = bundle.files.get('shapes/chunk-2.f32')!;
    bundle.files.delete('shapes/chunk-2.f32');
    await expect(cache.get([130])).rejects.toBeInstanceOf(FileNotFoundError);
    bundle.files.set('shapes/chunk-2.f32', saved);
    expect((await cache.get([130])).has(130)).toBe(true);
    expect(source.count).toBe(2);
  });
});

describe('OutlineCache eviction and budget', () => {
  it('evicts the least recently used outline first', async () => {
    const { cache } = setUp({ budgetBytes: 3 * SLOT, wholeChunkPer1024: Infinity });
    await cache.get([0]);
    await cache.get([1]);
    await cache.get([2]);
    await cache.get([0]); // 0 is now the most recently used; 1 the least
    await cache.get([3]);
    expect([0, 1, 2, 3].map((s) => cache.has(s))).toEqual([true, false, true, true]);
    await cache.get([4]);
    expect([0, 1, 2, 3, 4].map((s) => cache.has(s))).toEqual([true, false, false, true, true]);
    expect(cache.stats.evictions).toBe(2);
  });

  it('never keeps more than the budget, yet returns everything asked for', async () => {
    const { cache } = setUp({ budgetBytes: 10 * SLOT });
    const got = await cache.get(Array.from({ length: 100 }, (_, i) => i));
    expect(got.size).toBe(100);
    expect(cache.bytes).toBeLessThanOrEqual(10 * SLOT);
    expect(cache.size).toBe(10);
  });

  it('keeps nothing with a zero budget, and clear() empties the cache', async () => {
    const zero = setUp({ budgetBytes: 0 });
    expect((await zero.cache.get([1, 2])).size).toBe(2);
    expect(zero.cache.size).toBe(0);
    const { cache } = setUp();
    await cache.get([1, 2]);
    cache.clear();
    expect([cache.size, cache.bytes]).toEqual([0, 0]);
  });

  it('copies each outline out of the bytes read, so a chunk buffer is not kept', async () => {
    const { cache } = setUp({ wholeChunkPer1024: 0 });
    const got = await cache.get([10]);
    expect(got.get(10)!.buffer.byteLength).toBe(SLOT);
  });

  it('refuses a negative budget and a concurrency below 1', () => {
    const { bundle, source } = setUp();
    expect(() => new OutlineCache(source, bundle.layout, { budgetBytes: -1 })).toThrow(RangeError);
    expect(() => new OutlineCache(source, bundle.layout, { concurrency: 0 })).toThrow(RangeError);
  });
});

describe('OutlineCache deduplication', () => {
  it('reads a shape once when two requests ask for it at the same time', async () => {
    const { cache, source } = setUp({ wholeChunkPer1024: Infinity });
    source.hold = true;
    const a = cache.get([1, 2]);
    const b = cache.get([2, 3]);
    await tick();
    source.release();
    const [ga, gb] = await Promise.all([a, b]);
    expect(source.count).toBe(3); // 1, 2 and 3, each once
    expect(ga.get(2)).toBe(gb.get(2));
    expect([...gb.keys()].sort()).toEqual([2, 3]);
  });

  it('a request for one shape of a whole-chunk read in flight waits for that read', async () => {
    const { cache, source } = setUp();
    source.hold = true;
    const many = cache.get([64, 65, 66, 67]); // whole chunk 1
    const one = cache.get([66]);
    await tick();
    source.release();
    await Promise.all([many, one]);
    expect(source.count).toBe(1);
    expect([...(await one).keys()]).toEqual([66]); // only what was asked for
  });
});

describe('OutlineCache cancellation', () => {
  it('rejects a cancelled request at once, and aborts its read when nobody else waits', async () => {
    const { cache, source } = setUp();
    source.hold = true;
    const controller = new AbortController();
    const job = cache.get([1], controller.signal);
    await tick();
    controller.abort();
    await expect(job).rejects.toMatchObject({ name: 'AbortError' });
    expect(source.aborted).toBe(1);
    expect(cache.has(1)).toBe(false);
  });

  it('keeps a shared read going while another request still waits on it', async () => {
    const { cache, source } = setUp();
    source.hold = true;
    const controller = new AbortController();
    const cancelled = cache.get([1], controller.signal);
    const kept = cache.get([1]);
    await tick();
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
    source.release();
    expect((await kept).has(1)).toBe(true);
    expect(source.aborted).toBe(0);
    expect(cache.has(1)).toBe(true);
  });

  it('starts a fresh read for a request that comes after every waiter of a read cancelled', async () => {
    const { cache, source } = setUp();
    source.hold = true;
    const controller = new AbortController();
    const first = cache.get([1], controller.signal);
    await tick();
    controller.abort();
    const second = cache.get([1]); // must not join the aborted read
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    source.release();
    expect((await second).has(1)).toBe(true);
    expect(source.count).toBe(2);
  });

  it('drops a queued read without starting it, and keeps at most `concurrency` reads in flight', async () => {
    const { cache, source } = setUp({ concurrency: 2, wholeChunkPer1024: Infinity });
    source.hold = true;
    const controller = new AbortController();
    const running = cache.get([1, 2]);
    const queued = cache.get([3, 4], controller.signal);
    await tick();
    expect(source.count).toBe(2); // 3 and 4 wait for a lane
    controller.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    source.release();
    await running;
    await tick();
    expect(source.reads.map((r) => r.start / SLOT).sort((a, b) => a - b)).toEqual([61, 62]); // slots of shapes 2 and 1
    expect(await cache.get([3])).toHaveProperty('size', 1); // a new request for 3 still works
  });
});

/** A two-chunk bundle with its chunk and slot tables, and a manifest that lists them. */
function bundleWithTables(chunkOf?: Uint16Array, slotOf?: Uint16Array) {
  const bundle = makeBundle(2, 8);
  bundle.files.set('points/chunk.u16', (chunkOf ?? bundle.chunkOf).buffer as ArrayBuffer);
  bundle.files.set('points/slot.u16', (slotOf ?? bundle.slotOf).buffer as ArrayBuffer);
  const manifest = {
    layers: {
      points: { files: { chunk: { path: 'points/chunk.u16' }, slot: { path: 'points/slot.u16' } } },
      shapes: {
        points_per_outline: POINTS,
        chunks: [0, 1].map((id) => ({ id, count: 8, outlines: { path: `shapes/chunk-${id}.f32` } })),
      },
    },
  };
  return { bundle, manifest };
}

describe('openOutlineCache', () => {
  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #66, points 1 and 2.
  it('refuses chunk and slot tables that do not fit the chunks, as a fault of the bundle', async () => {
    const { bundle } = bundleWithTables();
    const open = (chunkOf: Uint16Array, slotOf: Uint16Array) => {
      const { bundle: b, manifest } = bundleWithTables(chunkOf, slotOf);
      return openOutlineCache(new FakeSource(b.files), manifest);
    };
    const edited = (table: Uint16Array, at: number, value: number): Uint16Array => {
      const copy = table.slice();
      copy[at] = value;
      return copy;
    };
    // One entry short.
    await expect(open(bundle.chunkOf.slice(0, 15), bundle.slotOf)).rejects.toThrow(BundleError);
    await expect(open(bundle.chunkOf, bundle.slotOf.slice(0, 15))).rejects.toThrow(
      'The manifest\'s chunks hold 16 outlines, but points/chunk.u16 has 16 entries and points/slot.u16 has 15.',
    );
    // A chunk that does not exist, and a slot past the end of its chunk (the last shape's).
    await expect(open(edited(bundle.chunkOf, 15, 2), bundle.slotOf)).rejects.toThrow(
      'points/chunk.u16 puts shape 15 in chunk 2, but the bundle has 2 chunks.',
    );
    await expect(open(bundle.chunkOf, edited(bundle.slotOf, 15, 8))).rejects.toThrow(
      'points/slot.u16 puts shape 15 in slot 8 of chunk 1, which holds 8 outlines.',
    );
    await expect(open(bundle.chunkOf, edited(bundle.slotOf, 15, 8))).rejects.toBeInstanceOf(BundleError);
  });

  it('reads the chunk and slot tables and the chunk list from the bundle', async () => {
    const { bundle, manifest } = bundleWithTables();
    const cache = await openOutlineCache(new FakeSource(bundle.files), manifest);
    expect(Array.from((await cache.get([9])).get(9)!)).toEqual(valuesOf(9).map(Math.fround));
    await expect(openOutlineCache(new FakeSource(bundle.files), { layers: { points: manifest.layers.points } })).rejects.toThrow(
      'no shapes layer',
    );
  });
});

// The real Experiment 3 bundle through A's FsSource (E1), when the example data is on this machine;
// skipped elsewhere (CI has no data). Checks the slot table against the chunk's own index file.
const EXP3 = `${process.env.SSE_EXAMPLE_DATA ?? '/home/camdu/Documents/sse_example_data'}/bundles/exp3`;
describe.skipIf(!existsSync(`${EXP3}/manifest.json`))('OutlineCache on the Experiment 3 bundle', () => {
  it('reads a stack as slots and 2,000 shapes partly as whole chunks, each outline from the right slot', async () => {
    const source = await openFsBundle(EXP3);
    const { manifest, stack } = await readPoints(source);
    const cache = await openOutlineCache(source, manifest, { budgetBytes: 8 * 1024 * 1024 });
    const members = [...stack.keys()].filter((i) => stack[i] === 15);
    const got = await cache.get(members);
    expect(got.size).toBe(members.length);
    expect(cache.stats.chunkReads).toBe(0); // a stack is spread thin: single slots everywhere

    // Every outline really is its shape's: the chunk's index file names the shape at each slot.
    const layer = manifest.layers.shapes as { chunks: { index: { path: string } }[] };
    const chunkTable = new Uint16Array(await source.readFile(manifest.layers.points.files.chunk.path));
    const slotTable = new Uint16Array(await source.readFile(manifest.layers.points.files.slot.path));
    for (const shape of members.slice(0, 20)) {
      const index = new Uint32Array(await source.readFile(layer.chunks[chunkTable[shape]].index.path));
      expect(index[slotTable[shape]]).toBe(shape);
      expect(got.get(shape)!.length).toBe(1024);
    }

    const many = Array.from({ length: 2_000 }, (_, k) => k * 18);
    await cache.get(many);
    expect(cache.stats.chunkReads).toBeGreaterThan(0);
    expect(cache.bytes).toBeLessThanOrEqual(8 * 1024 * 1024);
  });
});
