/**
 * The outline cache (ticket E2): outlines for drawing, read from a bundle's chunks through a
 * {@link DataSource}, kept in a least-recently-used cache with a budget in bytes.
 *
 * @remarks
 * - **A display cache only** (plan G4). Averages stream chunks through the workers (E5) and do not use
 *   it, so its budget limits what is kept for drawing, not what can be averaged.
 * - **What is cached:** one outline per shape, a `Float32Array` of `points_per_outline` (x, y) pairs
 *   (BUNDLE_FORMAT §6; 4 KiB for 512 points). Each is copied out of the bytes read, so a whole chunk's
 *   buffer is freed as soon as its outlines are taken.
 * - **How it reads** (X0 decision 3, `briefs/week-03/B-chunk-read-times.md`): for each chunk, the
 *   outlines it needs are read as single slots when there are few, and as the whole chunk otherwise.
 *   The default switch is 32 slots per 1,024-shape chunk, scaled to the chunk's size: on the
 *   development machine a 4 MiB chunk read cost about as much as 12-45 slot reads.
 * - **Deduplication:** a shape that is being read is never read a second time; a later request for it
 *   waits on the same read.
 * - **Cancellation:** each request has its own `AbortSignal`. A request that is cancelled rejects at
 *   once; a read it started is aborted only when every request waiting on it has been cancelled, and a
 *   read still queued is dropped.
 * - At most `concurrency` reads (default 4) are in flight at once; the rest wait in order.
 * - Outlines are viewed as little-endian Float32, which is what every browser the viewer supports
 *   uses natively.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket E2).
 */
import { BundleError } from './bundle';
import type { DataSource } from './source';

/** Where one chunk's outlines are. */
export interface ChunkLocation {
  /** The outlines file, relative to the bundle root. */
  path: string;
  /** Number of shapes (slots) in the chunk. */
  count: number;
}

/** Everything the cache needs to know about the bundle's shapes layer. */
export interface OutlineLayout {
  /** Chunks by id. */
  chunks: readonly ChunkLocation[];
  /** Each shape's chunk id (`points/chunk.u16`). */
  chunkOf: ArrayLike<number>;
  /** Each shape's slot in its chunk (`points/slot.u16`). */
  slotOf: ArrayLike<number>;
  /** Points per outline (`layers.shapes.points_per_outline`, 512). */
  pointsPerOutline: number;
}

/** How to build an {@link OutlineCache}. */
export interface OutlineCacheOptions {
  /** Bytes of outlines to keep (default 64 MiB). */
  budgetBytes?: number;
  /** Reads in flight at once (default 4). */
  concurrency?: number;
  /**
   * Smallest number of a chunk's outlines, per 1,024 slots of chunk, for which the whole chunk is
   * read rather than single slots (default 32). Scaled to each chunk's size; 0 means always whole
   * chunks, `Infinity` always slots.
   */
  wholeChunkPer1024?: number;
}

/** Counters, for tests and for R1's memory figures. */
export interface OutlineCacheStats {
  /** Outlines served from the cache. */
  hits: number;
  /** Outlines that had to be read (or were already being read). */
  misses: number;
  /** Outlines dropped to stay within the budget. */
  evictions: number;
  /** Reads started: whole chunks and single slots. */
  chunkReads: number;
  slotReads: number;
  /** Bytes read from the source. */
  bytesRead: number;
}

/** One read: a whole chunk or one slot, giving the outlines of some shapes. */
interface Read {
  /** Shape indices this read supplies. */
  shapes: number[];
  /** Requests waiting on it that have not been cancelled. */
  waiting: number;
  controller: AbortController;
  /** Resolves with each supplied shape's outline. */
  done: Promise<Map<number, Float32Array>>;
}

/**
 * An LRU cache of outlines with a byte budget, reading from a {@link DataSource}. Make one per open
 * bundle.
 */
export class OutlineCache {
  readonly budgetBytes: number;
  readonly concurrency: number;
  private readonly slotBytes: number;
  private readonly wholeChunkPer1024: number;
  /** Cached outlines, least recently used first (a Map keeps insertion order). */
  private readonly cache = new Map<number, Float32Array>();
  private cachedBytes = 0;
  /** Shapes being read, and the read that will supply each. */
  private readonly pending = new Map<number, Read>();
  /** Reads waiting for a free lane. */
  private readonly queue: (() => void)[] = [];
  private active = 0;
  private readonly counters: OutlineCacheStats = { hits: 0, misses: 0, evictions: 0, chunkReads: 0, slotReads: 0, bytesRead: 0 };

  /**
   * @param source - The bundle.
   * @param layout - Where each shape's outline is.
   * @param options - Budget, concurrency and the slot-or-chunk switch.
   * @throws `RangeError` for a negative budget or a concurrency below 1.
   */
  constructor(
    private readonly source: DataSource,
    private readonly layout: OutlineLayout,
    options: OutlineCacheOptions = {},
  ) {
    this.budgetBytes = options.budgetBytes ?? 64 * 1024 * 1024;
    this.concurrency = options.concurrency ?? 4;
    this.wholeChunkPer1024 = options.wholeChunkPer1024 ?? 32;
    if (!(this.budgetBytes >= 0)) throw new RangeError(`The budget must be 0 or more bytes, not ${this.budgetBytes}`);
    if (!Number.isInteger(this.concurrency) || this.concurrency < 1) {
      throw new RangeError(`Concurrency must be at least 1, not ${this.concurrency}`);
    }
    this.slotBytes = layout.pointsPerOutline * 2 * 4;
  }

  /** Bytes of outlines kept now. */
  get bytes(): number {
    return this.cachedBytes;
  }

  /** Number of outlines kept now. */
  get size(): number {
    return this.cache.size;
  }

  /** A copy of the counters. */
  get stats(): OutlineCacheStats {
    return { ...this.counters };
  }

  /**
   * True if the shape's outline is kept now. Does not count as a use.
   *
   * @param shape - Shape index.
   */
  has(shape: number): boolean {
    return this.cache.has(shape);
  }

  /**
   * Gets the outlines of some shapes: from the cache, from reads already under way, or by reading.
   *
   * @remarks
   * Every outline asked for is returned, even when they do not all fit in the budget; the cache then
   * keeps the most recently read. The arrays are shared with the cache: do not change them.
   *
   * @param shapes - Shape indices (0-based). Repeats are allowed.
   * @param signal - Cancels this request.
   * @returns Each shape's outline: `points_per_outline` (x, y) pairs, interleaved.
   * @throws The signal's reason if cancelled; `RangeError` for a shape index outside the bundle; and
   * whatever the source throws (for example `FileNotFoundError`).
   */
  async get(shapes: Iterable<number>, signal?: AbortSignal): Promise<Map<number, Float32Array>> {
    signal?.throwIfAborted();
    const wanted = new Set(shapes);
    const result = new Map<number, Float32Array>();
    const reads = new Set<Read>();
    const missingByChunk = new Map<number, number[]>();

    for (const shape of wanted) {
      const cached = this.cache.get(shape);
      if (cached !== undefined) {
        this.touch(shape, cached);
        result.set(shape, cached);
        this.counters.hits++;
        continue;
      }
      if (!Number.isInteger(shape) || shape < 0 || shape >= this.layout.chunkOf.length) {
        throw new RangeError(`No shape ${shape} in this bundle`);
      }
      this.counters.misses++;
      const pending = this.pending.get(shape);
      if (pending !== undefined) {
        reads.add(pending);
        continue;
      }
      const chunk = this.layout.chunkOf[shape];
      const list = missingByChunk.get(chunk);
      if (list === undefined) missingByChunk.set(chunk, [shape]);
      else list.push(shape);
    }

    for (const [chunk, missing] of missingByChunk) for (const read of this.planReads(chunk, missing)) reads.add(read);
    if (reads.size === 0) return result;

    // Join every read this request needs; leave them all if it is cancelled or fails.
    for (const read of reads) read.waiting++;
    let joined = true;
    const leave = (reason: unknown): void => {
      if (!joined) return;
      joined = false;
      for (const read of reads) {
        read.waiting--;
        if (read.waiting === 0) {
          this.finish(read); // so no later request joins a read that is being aborted
          read.controller.abort(reason);
        }
      }
    };
    let onAbort: (() => void) | undefined;
    const cancelled = new Promise<never>((_, reject) => {
      onAbort = () => {
        leave(signal?.reason);
        reject(signal?.reason as Error);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    try {
      const outcomes = await Promise.race([Promise.all([...reads].map((r) => r.done)), cancelled]);
      joined = false; // every read has finished: nothing to leave
      for (const outlines of outcomes) {
        for (const [shape, outline] of outlines) if (wanted.has(shape)) result.set(shape, outline);
      }
      return result;
    } catch (error) {
      leave(error);
      throw error;
    } finally {
      if (onAbort !== undefined) signal?.removeEventListener('abort', onAbort);
    }
  }

  /** Empties the cache. Reads under way still finish and are kept. */
  clear(): void {
    this.cache.clear();
    this.cachedBytes = 0;
  }

  /** Splits one chunk's missing shapes into reads: the whole chunk, or one read per slot. */
  private planReads(chunkId: number, shapes: number[]): Read[] {
    const chunk = this.layout.chunks[chunkId];
    if (chunk === undefined) throw new RangeError(`The bundle has no chunk ${chunkId}`);
    const threshold = (this.wholeChunkPer1024 * chunk.count) / 1024;
    if (shapes.length >= threshold) {
      return [
        this.startRead(shapes, async (signal) => {
          const bytes = await this.source.readRange(chunk.path, 0, chunk.count * this.slotBytes, signal);
          this.counters.chunkReads++;
          this.counters.bytesRead += bytes.byteLength;
          return new Map(shapes.map((s) => [s, this.outlineAt(bytes, this.layout.slotOf[s] * this.slotBytes)]));
        }),
      ];
    }
    return shapes.map((shape) =>
      this.startRead([shape], async (signal) => {
        const start = this.layout.slotOf[shape] * this.slotBytes;
        const bytes = await this.source.readRange(chunk.path, start, start + this.slotBytes, signal);
        this.counters.slotReads++;
        this.counters.bytesRead += bytes.byteLength;
        return new Map([[shape, this.outlineAt(bytes, 0)]]);
      }),
    );
  }

  /** A copy of one outline from a buffer, so the buffer itself can be freed. */
  private outlineAt(bytes: ArrayBuffer, offset: number): Float32Array {
    return new Float32Array(bytes.slice(offset, offset + this.slotBytes));
  }

  /**
   * Registers a read for `shapes` and starts it when a lane is free. On success its outlines go into
   * the cache; either way the shapes stop being pending.
   */
  private startRead(shapes: number[], perform: (signal: AbortSignal) => Promise<Map<number, Float32Array>>): Read {
    const controller = new AbortController();
    const read: Read = {
      shapes,
      waiting: 0,
      controller,
      done: this.inLane(controller.signal, () => perform(controller.signal)).then(
        (outlines) => {
          this.finish(read);
          for (const [shape, outline] of outlines) this.store(shape, outline);
          return outlines;
        },
        (error: unknown) => {
          this.finish(read);
          throw error;
        },
      ),
    };
    // Nobody may be waiting when a read fails after every request left; don't report it as unhandled.
    read.done.catch(() => undefined);
    for (const shape of shapes) this.pending.set(shape, read);
    return read;
  }

  private finish(read: Read): void {
    for (const shape of read.shapes) if (this.pending.get(shape) === read) this.pending.delete(shape);
  }

  /** Runs `task` once fewer than `concurrency` reads are in flight; drops it if `signal` aborts first. */
  private inLane<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = (): void => {
        signal.removeEventListener('abort', drop);
        this.active++;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.active--;
            this.queue.shift()?.();
          });
      };
      const drop = (): void => {
        const at = this.queue.indexOf(run);
        if (at >= 0) this.queue.splice(at, 1);
        reject(signal.reason as Error);
      };
      if (signal.aborted) {
        reject(signal.reason as Error);
        return;
      }
      if (this.active < this.concurrency) run();
      else {
        signal.addEventListener('abort', drop, { once: true });
        this.queue.push(run);
      }
    });
  }

  /** Marks a cached outline as just used. */
  private touch(shape: number, outline: Float32Array): void {
    this.cache.delete(shape);
    this.cache.set(shape, outline);
  }

  /** Keeps an outline, then drops the least recently used until the budget is met. */
  private store(shape: number, outline: Float32Array): void {
    const old = this.cache.get(shape);
    if (old !== undefined) {
      this.cache.delete(shape);
      this.cachedBytes -= old.byteLength;
    }
    if (outline.byteLength > this.budgetBytes) return;
    this.cache.set(shape, outline);
    this.cachedBytes += outline.byteLength;
    for (const [oldest, value] of this.cache) {
      if (this.cachedBytes <= this.budgetBytes) break;
      this.cache.delete(oldest);
      this.cachedBytes -= value.byteLength;
      this.counters.evictions++;
    }
  }
}

/** The parts of the manifest's shapes layer the cache reads (BUNDLE_FORMAT §6). */
interface ShapesLayer {
  points_per_outline: number;
  chunks: { id: number; count: number; outlines: { path: string } }[];
}

/** The parts of a parsed manifest that {@link readOutlineLayout} needs. */
export interface OutlineManifest {
  layers: { points: { files: Record<string, { path: string }> }; [key: string]: unknown };
}

/**
 * Builds an {@link OutlineCache} for a bundle: reads `points/chunk.u16` and `points/slot.u16` (a few
 * hundred KB at most) and the chunk list from the manifest.
 *
 * @param source - The bundle.
 * @param manifest - Its parsed manifest; must have a shapes layer.
 * @param options - Cache options.
 * @param signal - Cancels the two reads.
 * @returns The cache, empty.
 * @throws What {@link readOutlineLayout} throws.
 */
export async function openOutlineCache(
  source: DataSource,
  manifest: OutlineManifest,
  options?: OutlineCacheOptions,
  signal?: AbortSignal,
): Promise<OutlineCache> {
  return new OutlineCache(source, await readOutlineLayout(source, manifest, signal), options);
}

/**
 * Where every shape's outline is: reads `points/chunk.u16` and `points/slot.u16` and the chunk list
 * from the manifest, and checks them. The outline cache and E5's streaming reducer both use it.
 *
 * @param source - The bundle.
 * @param manifest - Its parsed manifest; must have a shapes layer.
 * @param signal - Cancels the two reads.
 * @returns The layout.
 * @throws `Error` if the bundle has no shapes layer, or its chunk ids are not 0 … n − 1.
 * @throws {@link BundleError} if the chunk and slot tables do not have one entry per outline, or
 * put a shape in a chunk or slot that does not exist.
 *
 * Split out of `openOutlineCache` by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23
 * (ticket E5); unchanged otherwise.
 */
export async function readOutlineLayout(source: DataSource, manifest: OutlineManifest, signal?: AbortSignal): Promise<OutlineLayout> {
  const shapes = manifest.layers.shapes as ShapesLayer | undefined;
  if (shapes === undefined) throw new Error('This bundle has no outlines (no shapes layer)');
  const chunks = shapes.chunks.map((c, k) => {
    if (c.id !== k) throw new Error(`Chunk ${k} of the manifest has id ${c.id}`);
    return { path: c.outlines.path, count: c.count };
  });
  const files = manifest.layers.points.files;
  const [chunkOf, slotOf] = await Promise.all(
    ['chunk', 'slot'].map(async (name) => new Uint16Array(await source.readFile(files[name].path, signal))),
  );
  // Checked once here, over every shape, so get() never meets a bad table half-way through its
  // reads, and a bad table is reported as the bundle's fault (A's review of #66, point 2).
  const shapeCount = chunks.reduce((total, chunk) => total + chunk.count, 0);
  const [chunkPath, slotPath] = [files.chunk.path, files.slot.path];
  if (chunkOf.length !== shapeCount || slotOf.length !== shapeCount) {
    throw new BundleError(
      `The manifest's chunks hold ${shapeCount} outlines, but ${chunkPath} has ${chunkOf.length} entries and ${slotPath} has ${slotOf.length}.`,
    );
  }
  for (let i = 0; i < shapeCount; i++) {
    const chunk = chunks[chunkOf[i]] as { count: number } | undefined;
    if (chunk === undefined) {
      throw new BundleError(`${chunkPath} puts shape ${i} in chunk ${chunkOf[i]}, but the bundle has ${chunks.length} chunks.`);
    }
    if (slotOf[i] >= chunk.count) {
      throw new BundleError(`${slotPath} puts shape ${i} in slot ${slotOf[i]} of chunk ${chunkOf[i]}, which holds ${chunk.count} outlines.`);
    }
  }
  return { chunks, chunkOf, slotOf, pointsPerOutline: shapes.points_per_outline };
}
