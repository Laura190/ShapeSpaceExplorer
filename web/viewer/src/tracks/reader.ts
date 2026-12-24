/**
 * The Cell Track Viewer's data (ticket U4): `tracks/index.json` and the raw blocks (BUNDLE_FORMAT §7).
 *
 * @remarks
 * - **The index** is read once, when the Track Viewer first needs it, and checked: records in
 *   increasing `id`, each `raw` range inside its block and a multiple of 4, as §11 checks 6 and 7 say.
 * - **Blocks** are read whole (about 1 MB, 100 tracks), one at a time, the first time a track in them
 *   is chosen, and the last two are kept ({@link TrackBlocks}). A track's record is then a set of
 *   typed-array views on the block, with no copy (§7.2's layout is aligned for that).
 * - Coordinates are MATLAB's 1-based pixels, x = column 1, y = column 2, y up when drawn (§7.2).
 * - The typed-array views assume little-endian bytes, as §7.2 writes them: true of every browser we
 *   support (A's point 4 on #112).
 * - A read that several tracks share is not tied to any one caller's cancel signal: each caller
 *   stops waiting on its own (A's point 1 on #112).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { BundleError, type Manifest } from '../data/bundle';
import type { DataSource } from '../data/source';

/** One record of `tracks/index.json` (§7.1). */
export interface TrackRecord {
  /** Track id: the `BigCellDataStruct` entry, 0-based, with gaps. */
  id: number;
  /** The entry's stack label, as in the files. */
  stack: number;
  /** The entry's cell numbers; more than one for a merged entry ("Cell 2+5"). */
  cells: number[];
  /** The track's shapes are `first_shape` to `first_shape + n_frames − 1`, in frame order. */
  first_shape: number;
  n_frames: number;
  pieces?: number[];
  raw: { block: number; offset: number; bytes: number };
}

/** A file entry in the manifest's tracks layer. */
interface LayerFile {
  path: string;
  bytes: number;
}

/** The manifest's `layers.tracks`. */
export interface TracksLayer {
  index: LayerFile;
  blocks: LayerFile[];
}

/** One track's frames: views on its block (§7.2). */
export interface TrackData {
  record: TrackRecord;
  /** Centre of mass per frame, `[x0, y0, x1, y1, …]`; NaN where the filled contour has no pixel. */
  com: Float32Array;
  /** Contour points per frame. */
  counts: Uint16Array;
  /** Every frame's contour, `[x, y, x, y, …]`, frame after frame. */
  contours: Int16Array;
  /** Frame f's points are `contours[2·starts[f] … 2·starts[f + 1])`. */
  starts: Uint32Array;
}

/**
 * The manifest's tracks layer, or `null` if the bundle has none.
 *
 * @param manifest - The bundle's manifest.
 * @returns The layer.
 * @throws {@link BundleError} if the layer is there but malformed.
 */
export function tracksLayer(manifest: Manifest): TracksLayer | null {
  const layer = manifest.layers.tracks;
  if (layer === undefined) return null;
  const file = (f: unknown): f is LayerFile =>
    typeof f === 'object' && f !== null && typeof (f as LayerFile).path === 'string' && Number.isInteger((f as LayerFile).bytes);
  const l = layer as { index?: unknown; blocks?: unknown };
  if (!file(l.index) || !Array.isArray(l.blocks) || !l.blocks.every(file)) {
    throw new BundleError('manifest.json: the tracks layer needs an index file and a list of blocks.');
  }
  return { index: l.index, blocks: l.blocks };
}

/**
 * Reads and checks `tracks/index.json`.
 *
 * @param source - The bundle.
 * @param layer - Its tracks layer.
 * @param shapes - The bundle's shape count (`counts.shapes`): every track's shapes must be inside it.
 * @param signal - Cancels the read.
 * @returns The records, in increasing `id`.
 * @throws {@link BundleError} if the file is missing, the wrong size, or breaks §7.1 or §11 check 7,
 *   or two tracks' shape ranges overlap (finding a clicked shape's track relies on that).
 */
export async function readTrackIndex(source: DataSource, layer: TracksLayer, shapes: number, signal?: AbortSignal): Promise<TrackRecord[]> {
  const path = layer.index.path;
  let bytes: ArrayBuffer;
  try {
    bytes = await source.readFile(path, signal);
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') throw new BundleError(`The bundle has no file ${path}.`);
    throw error;
  }
  if (bytes.byteLength !== layer.index.bytes) {
    throw new BundleError(`${path} is ${bytes.byteLength} bytes but the manifest says ${layer.index.bytes}: the file is incomplete or from another bundle.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new BundleError(`${path} is not valid JSON.`);
  }
  const list = (parsed as { tracks?: unknown } | null)?.tracks;
  if (!Array.isArray(list) || list.length === 0) throw new BundleError(`${path} has no "tracks" list.`);
  const records = list as TrackRecord[];
  records.forEach((r, k) => {
    const where = `${path}, record ${k + 1}`;
    const ints: unknown[] = [r?.id, r?.stack, r?.first_shape, r?.n_frames, r?.raw?.block, r?.raw?.offset, r?.raw?.bytes];
    if (!ints.every((v) => Number.isInteger(v) && (v as number) >= 0) || !Array.isArray(r.cells) || r.cells.length === 0 || r.n_frames < 1) {
      throw new BundleError(`${where}: needs whole-number id, stack, cells, first_shape, n_frames and raw.`);
    }
    if (k > 0 && r.id <= records[k - 1].id) throw new BundleError(`${where}: ids must increase (${records[k - 1].id} then ${r.id}).`);
    const block = layer.blocks[r.raw.block];
    if (block === undefined) throw new BundleError(`${where}: block ${r.raw.block} is not in the manifest.`);
    if (r.raw.offset % 4 !== 0 || r.raw.bytes % 4 !== 0 || r.raw.offset + r.raw.bytes > block.bytes || r.raw.bytes < 10 * r.n_frames) {
      throw new BundleError(`${where}: its raw range (${r.raw.offset} + ${r.raw.bytes}) does not fit ${block.path}.`);
    }
    if (r.first_shape + r.n_frames > shapes) {
      throw new BundleError(`${where}: its shapes ${r.first_shape} to ${r.first_shape + r.n_frames - 1} go past the bundle's ${shapes}.`);
    }
  });
  const byFirst = [...records].sort((p, q) => p.first_shape - q.first_shape);
  for (let k = 1; k < byFirst.length; k++) {
    const [p, q] = [byFirst[k - 1], byFirst[k]];
    if (q.first_shape < p.first_shape + p.n_frames) {
      throw new BundleError(`${path}: tracks ${p.id} and ${q.id} share shapes from ${q.first_shape}.`);
    }
  }
  return records;
}

/**
 * Views one track's record in a block (§7.2), checking its length against the point counts.
 *
 * @param block - The whole block.
 * @param record - The track's index record.
 * @returns Views on `block` (no copy).
 * @throws {@link BundleError} if the record's length doesn't match its layout.
 */
export function viewTrack(block: ArrayBuffer, record: TrackRecord): TrackData {
  const n = record.n_frames;
  const { offset, bytes } = record.raw;
  const com = new Float32Array(block, offset, 2 * n);
  const counts = new Uint16Array(block, offset + 8 * n, n);
  const starts = new Uint32Array(n + 1);
  for (let f = 0; f < n; f++) starts[f + 1] = starts[f] + counts[f];
  const total = starts[n];
  const used = 10 * n + 4 * total;
  if (used > bytes || bytes - used >= 4) {
    throw new BundleError(`Track ${record.id}: its raw record is ${bytes} bytes, but its ${n} frames and ${total} points need ${used} plus up to 3 of padding.`);
  }
  return { record, com, counts, contours: new Int16Array(block, offset + 10 * n, 2 * total), starts };
}

/** Frame f's contour points of a track, as `[x, y, …]` (a view). */
export const frameContour = (t: TrackData, f: number): Int16Array => t.contours.subarray(2 * t.starts[f], 2 * t.starts[f + 1]);

/**
 * Reads tracks' raw blocks on demand: a block is read whole the first time a track in it is asked
 * for, and the two most recently used blocks are kept.
 */
export class TrackBlocks {
  private readonly cache = new Map<number, Promise<ArrayBuffer>>();

  /**
   * @param source - The bundle.
   * @param layer - Its tracks layer.
   * @param keep - Blocks to keep (default 2).
   */
  constructor(
    private readonly source: DataSource,
    private readonly layer: TracksLayer,
    private readonly keep = 2,
  ) {}

  /** Block numbers held now, least recently used first (for tests). */
  get held(): number[] {
    return [...this.cache.keys()];
  }

  /**
   * One track's data.
   *
   * @param record - Its index record.
   * @param signal - Stops this caller waiting. The block's read goes on, because other tracks may be
   *   waiting for the same block, and is kept.
   * @returns Views on its block.
   * @throws {@link BundleError} for a missing or wrong-sized block, or a bad record; the signal's
   *   reason if it is aborted first.
   */
  async track(record: TrackRecord, signal?: AbortSignal): Promise<TrackData> {
    return viewTrack(await untilAborted(this.block(record.raw.block), signal), record);
  }

  private block(k: number): Promise<ArrayBuffer> {
    const held = this.cache.get(k);
    if (held !== undefined) {
      this.cache.delete(k);
      this.cache.set(k, held);
      return held;
    }
    const file = this.layer.blocks[k];
    const read = this.source.readFile(file.path).then(
      (bytes) => {
        if (bytes.byteLength !== file.bytes) {
          throw new BundleError(`${file.path} is ${bytes.byteLength} bytes but the manifest says ${file.bytes}: the file is incomplete or from another bundle.`);
        }
        // Only now drop the least recently used blocks: a failed read costs no good block.
        while (this.cache.size > this.keep) this.cache.delete(this.cache.keys().next().value!);
        return bytes;
      },
      (error: unknown) => {
        if (error instanceof Error && error.name === 'NotFoundError') throw new BundleError(`The bundle has no file ${file.path}.`);
        throw error;
      },
    );
    this.cache.set(k, read);
    // A failed read is not kept, so the next request tries again.
    read.catch(() => {
      if (this.cache.get(k) === read) this.cache.delete(k);
    });
    return read;
  }
}

/**
 * How a track is named in the picker: the stack label as in the files, the cell (or cells, "2+5")
 * and, because two entries can share a stack and cell (§7.1), the 1-based entry number.
 *
 * @param r - The record.
 * @returns For example "Stack 28, cell 6+7 (entry 50)".
 */
export const trackLabel = (r: TrackRecord): string => `Stack ${r.stack}, cell ${r.cells.join('+')} (entry ${r.id + 1})`;

/** `promise`, or a rejection with the signal's reason as soon as it is aborted. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return promise;
  const reason = (): Error => (signal.reason instanceof Error ? signal.reason : new DOMException('This operation was aborted', 'AbortError'));
  if (signal.aborted) return Promise.reject(reason());
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(reason());
    signal.addEventListener('abort', stop, { once: true });
    promise.finally(() => signal.removeEventListener('abort', stop)).then(resolve, reject);
  });
}
