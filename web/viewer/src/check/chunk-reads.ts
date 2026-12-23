/**
 * Chunk read times for the X0 chunk-size decision (week 3, brief B task 2): how long a browser takes
 * to read outline chunks, or single outline slots, from a bundle opened as a local folder.
 *
 * @remarks
 * Runs on the folder check page (`check-folder.html`) after a folder has been opened there, through
 * `window.chunkReads`. Playwright drives it (`e2e/chunk-reads.spec.ts`) with C's chunk lists
 * (`web/converter/docs/size-report-chunks.json`, C4). Every read goes through
 * {@link LocalFolder.readRange}, as the engine's reads will; the bytes are dropped at once.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (week 3, X0).
 */
import type { LocalFolder } from '../data/local-folder';

/** One selection to time: the chunks it touches, and optionally the shapes whose slots to read. */
export interface SelectionPlan {
  /** As in C's report, for example `stack 15 (median size)`. */
  name: string;
  /** Chunk ids the selection touches. */
  chunks: number[];
  /** Shape indices whose single slots to time (C asked for the stack and the random set). */
  shapes?: number[];
  /** Or: every shape of this stack number (from `points/stack.u16`). */
  stack?: number;
}

/** What to measure on one bundle. */
export interface ChunkReadPlan {
  selections: SelectionPlan[];
  /** Repeats of each selection's timing; the median is reported (default 3). */
  repeats?: number;
  /** Reads of one whole chunk (default 20). */
  singleReads?: number;
  /** Reads in flight at once in the parallel runs (default 4). */
  concurrency?: number;
}

/** Times for one way of reading a selection, in milliseconds: the median and every repeat. */
export interface Timing {
  medianMs: number;
  runsMs: number[];
  /** Bytes read per repeat. */
  bytes: number;
}

/** Result for one selection. */
export interface SelectionResult {
  name: string;
  chunks: number;
  /** Whole chunks, one after another. */
  chunksSequential: Timing;
  /** Whole chunks, `concurrency` at a time. */
  chunksParallel: Timing;
  /** Single slots of the selection's shapes, if asked for. */
  slots?: { shapes: number; sequential: Timing; parallel: Timing };
}

/** Result of {@link measureChunkReads}. */
export interface ChunkReadResult {
  chunkSize: number;
  chunkCount: number;
  chunkBytes: number;
  slotBytes: number;
  /** One whole chunk: median of `singleReads`, each from a different chunk file when there are enough. */
  singleChunk: Timing & { mbPerS: number };
  selections: SelectionResult[];
  concurrency: number;
  userAgent: string;
}

interface ChunkEntry {
  id: number;
  count: number;
  outlines: { path: string; bytes: number };
}
interface Manifest {
  layers: {
    points: { files: Record<string, { path: string }> };
    shapes: { chunk_size: number; points_per_outline: number; chunks: ChunkEntry[] };
  };
}

/** The median of a list of numbers. */
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Runs `task` on every item, at most `limit` at once.
 *
 * @param items - The inputs.
 * @param limit - Tasks in flight at once.
 * @param task - What to do with each item.
 */
async function eachLimited<T>(items: readonly T[], limit: number, task: (item: T) => Promise<unknown>): Promise<void> {
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) await task(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
}

/**
 * Times `run` `repeats` times.
 *
 * @param repeats - How many times.
 * @param bytes - Bytes one run reads (for the report).
 * @param run - One run.
 */
async function time(repeats: number, bytes: number, run: () => Promise<void>): Promise<Timing> {
  const runsMs: number[] = [];
  for (let r = 0; r < repeats; r++) {
    const t0 = performance.now();
    await run();
    runsMs.push(performance.now() - t0);
  }
  return { medianMs: median(runsMs), runsMs, bytes };
}

/**
 * Measures chunk and slot read times on a bundle.
 *
 * @param bundle - The bundle's folder (its root holds `manifest.json`).
 * @param plan - The selections and how often to repeat.
 * @returns The times.
 * @throws What {@link LocalFolder.readRange} throws, for example if a chunk file is missing.
 */
export async function measureChunkReads(bundle: LocalFolder, plan: ChunkReadPlan): Promise<ChunkReadResult> {
  const { repeats = 3, singleReads = 20, concurrency = 4 } = plan;
  const manifest = JSON.parse(new TextDecoder().decode(await bundle.readFile('manifest.json'))) as Manifest;
  const { chunks, chunk_size: chunkSize, points_per_outline: pointsPerOutline } = manifest.layers.shapes;
  const slotBytes = pointsPerOutline * 2 * 4; // f32 (x, y) pairs
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const chunkOf = (id: number): ChunkEntry => {
    const c = byId.get(id);
    if (c === undefined) throw new RangeError(`The bundle has no chunk ${id}`);
    return c;
  };
  const readChunk = async (id: number): Promise<void> => {
    const c = chunkOf(id);
    await bundle.readRange(c.outlines.path, 0, c.outlines.bytes);
  };

  // Where each shape's outline is: points/chunk.u16 and points/slot.u16 (read once, not timed).
  const readU16 = async (name: string): Promise<Uint16Array> =>
    new Uint16Array(await bundle.readFile(manifest.layers.points.files[name].path));
  const [chunkOfShape, slotOfShape] = await Promise.all([readU16('chunk'), readU16('slot')]);
  const stackOfShape = plan.selections.some((s) => s.stack !== undefined) ? await readU16('stack') : null;

  const fullBytes = chunks[0].outlines.bytes;
  const singleIds = Array.from({ length: singleReads }, (_, k) => chunks[k % chunks.length].id);
  const singleRuns: number[] = [];
  for (const id of singleIds) {
    const t0 = performance.now();
    await readChunk(id);
    singleRuns.push(performance.now() - t0);
  }
  const singleMedian = median(singleRuns);

  const selections: SelectionResult[] = [];
  for (const sel of plan.selections) {
    const bytes = sel.chunks.reduce((sum, id) => sum + chunkOf(id).outlines.bytes, 0);
    const result: SelectionResult = {
      name: sel.name,
      chunks: sel.chunks.length,
      chunksSequential: await time(repeats, bytes, async () => {
        for (const id of sel.chunks) await readChunk(id);
      }),
      chunksParallel: await time(repeats, bytes, () => eachLimited(sel.chunks, concurrency, readChunk)),
    };

    let shapes = sel.shapes;
    if (shapes === undefined && sel.stack !== undefined && stackOfShape !== null) {
      shapes = [];
      stackOfShape.forEach((s, i) => {
        if (s === sel.stack) shapes!.push(i);
      });
    }
    if (shapes !== undefined) {
      const slots = shapes.map((i) => ({ path: chunkOf(chunkOfShape[i]).outlines.path, start: slotOfShape[i] * slotBytes }));
      const readSlot = async (s: { path: string; start: number }): Promise<void> => {
        await bundle.readRange(s.path, s.start, s.start + slotBytes);
      };
      result.slots = {
        shapes: shapes.length,
        sequential: await time(repeats, shapes.length * slotBytes, async () => {
          for (const s of slots) await readSlot(s);
        }),
        parallel: await time(repeats, shapes.length * slotBytes, () => eachLimited(slots, concurrency, readSlot)),
      };
    }
    selections.push(result);
  }

  return {
    chunkSize,
    chunkCount: chunks.length,
    chunkBytes: fullBytes,
    slotBytes,
    singleChunk: { medianMs: singleMedian, runsMs: singleRuns, bytes: fullBytes, mbPerS: fullBytes / 1024 / 1024 / (singleMedian / 1000) },
    selections,
    concurrency,
    userAgent: navigator.userAgent,
  };
}
