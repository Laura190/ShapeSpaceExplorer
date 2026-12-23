/**
 * The E5 averaging check page (`check-average.html`): an exact average over a bundle's shapes, streamed
 * through real Web Workers, for E5's "done when" (Experiment 3, flat memory).
 *
 * @remarks
 * The page's button averages all shapes and shows the result. Playwright (`e2e/e5-heap-profile.spec.ts`)
 * calls the same functions through `window.averageCheck` while it samples the browser's memory.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
 */
import { folderFromFileList } from '../data/local-folder';
import { readOutlineLayout, type OutlineLayout, type OutlineManifest } from '../data/outline-cache';
import { openLocalBundle } from '../data/source';
import type { DataSource } from '../data/source';
import { createEngineWorker } from '../engine/medoid-job';
import { readOutline, streamShapeMeans } from '../engine/stream-mean';
import { defaultPoolSize, WorkerPool } from '../workers/pool';

/** What {@link open} returns. */
export interface OpenedBundle {
  /** Shapes in the bundle. */
  shapes: number;
  /** Outline chunks. */
  chunks: number;
  /** Bytes of the shapes layer's chunk files. */
  shapesBytes: number;
}

/** What {@link average} returns. */
export interface AverageRun {
  /** Shapes averaged. */
  count: number;
  /** Workers in the pool. */
  poolSize: number;
  /** From the call to the result, in ms. */
  ms: number;
  /** Bytes of outlines read, over all passes. */
  bytesRead: number;
  /** Chunks read. */
  chunks: number;
  /** The reference shape (0-based): the middle of the selection. */
  reference: number;
  /** The average's parts. */
  re: number[];
  im: number[];
}

let opened: { source: DataSource; layout: OutlineLayout } | null = null;

/**
 * Opens the bundle in the page's folder input.
 *
 * @returns Its size.
 * @throws `Error` if no folder is chosen, or it is not a bundle with a shapes layer.
 */
export async function open(): Promise<OpenedBundle> {
  const input = document.querySelector<HTMLInputElement>('#folder')!;
  if (input.files === null || input.files.length === 0) throw new Error('Choose a bundle folder first');
  const source = await openLocalBundle(folderFromFileList(input.files));
  const manifest = JSON.parse(new TextDecoder().decode(await source.readFile('manifest.json'))) as OutlineManifest;
  const layout = await readOutlineLayout(source, manifest);
  opened = { source, layout };
  let shapesBytes = 0;
  for (const chunk of layout.chunks) shapesBytes += await source.size(chunk.path);
  return { shapes: layout.chunkOf.length, chunks: layout.chunks.length, shapesBytes };
}

/**
 * Averages `count` of the bundle's shapes, spread evenly over its indices (all of them by default),
 * exactly, through a new pool of engine workers that is closed afterwards.
 *
 * @param count - Shapes to average.
 * @param poolSize - Workers; the viewer's default ({@link defaultPoolSize}) if omitted.
 * @param passes - Times to repeat the whole average on the same pool (default 1), to read more bytes
 * than the bundle holds: memory that is only freed late shows as a bounded plateau, a leak as growth.
 * @returns What it took (all passes), and the last pass's average.
 * @throws `Error` if no bundle is open.
 */
export async function average(count?: number, poolSize: number = defaultPoolSize(), passes = 1): Promise<AverageRun> {
  if (opened === null) throw new Error('Open a bundle first');
  const { source, layout } = opened;
  const shapes = layout.chunkOf.length;
  const n = Math.min(count ?? shapes, shapes);
  const indices = Uint32Array.from({ length: n }, (_, k) => Math.floor((k * shapes) / n));
  const reference = indices[Math.floor(n / 2)];
  const pool = new WorkerPool({ createWorker: createEngineWorker, size: poolSize, spares: 0 });
  try {
    const started = performance.now();
    const referenceOutline = await readOutline(source, layout, reference);
    let result = (await streamShapeMeans(pool, source, layout, [{ reference: referenceOutline, indices }]))[0];
    let bytesRead = result.bytesRead;
    for (let pass = 1; pass < passes; pass++) {
      result = (await streamShapeMeans(pool, source, layout, [{ reference: referenceOutline, indices }]))[0];
      bytesRead += result.bytesRead;
    }
    const ms = performance.now() - started;
    return {
      count: result.count,
      poolSize,
      ms,
      bytesRead,
      chunks: result.chunks,
      reference,
      re: Array.from(result.mean.re),
      im: Array.from(result.mean.im),
    };
  } finally {
    pool.terminate();
  }
}

declare global {
  interface Window {
    averageCheck: { open: typeof open; average: typeof average };
  }
}
window.averageCheck = { open, average };

const input = document.querySelector<HTMLInputElement>('#folder')!;
const button = document.querySelector<HTMLButtonElement>('#run')!;
const output = document.querySelector<HTMLPreElement>('#output')!;
input.addEventListener('change', () => {
  button.disabled = !(input.files !== null && input.files.length > 0);
});
button.addEventListener('click', () => {
  button.disabled = true;
  output.textContent = 'Opening…';
  void (async () => {
    try {
      const bundle = await open();
      output.textContent = `${bundle.shapes.toLocaleString()} shapes in ${bundle.chunks} chunks. Averaging…`;
      const run = await average();
      output.textContent =
        `Averaged ${run.count.toLocaleString()} shapes exactly in ${(run.ms / 1000).toFixed(1)} s ` +
        `with ${run.poolSize} workers; read ${(run.bytesRead / 2 ** 20).toFixed(1)} MiB of ` +
        `${(bundle.shapesBytes / 2 ** 20).toFixed(1)} MiB.`;
    } catch (e) {
      output.textContent = `Failed: ${String(e)}`;
    } finally {
      button.disabled = false;
    }
  })();
});
