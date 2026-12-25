/**
 * Reads the points layer of a bundle (web/schema/BUNDLE_FORMAT.md, format version 1) from any
 * {@link DataSource} (ticket E1): a folder on the user's disk in the browser, or a folder read by
 * Node in the tests and the validation harness. No DOM.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): reads through
 * a DataSource, with an AbortSignal; V1's folder-input path map is gone.
 */
import type { DataSource } from './source';

/** The format version this viewer reads (BUNDLE_FORMAT §10). */
export const SUPPORTED_FORMAT_VERSION = 1;

const DTYPE_SIZE = { f64: 8, f32: 4, u32: 4, u16: 2, i16: 2, u8: 1 } as const;
type Dtype = keyof typeof DTYPE_SIZE;

export interface ArrayFile {
  path: string;
  dtype: Dtype;
  shape: number[];
  bytes: number;
  sha256: string;
}

export interface Manifest {
  format: 'sse-bundle';
  format_version: number;
  dataset: { id: string; revision: string; title: string; licence: string };
  counts: { shapes: number; stacks: number; [key: string]: number };
  layers: { points: { score_dims: number; files: Record<string, ArrayFile> }; [key: string]: unknown };
}

export interface Points {
  manifest: Manifest;
  /** Number of shapes N. */
  n: number;
  /** Score dimensions D. */
  dims: number;
  /** N × D, row-major, Float64 as stored. */
  score: Float64Array;
  /** Stack label per shape, as in the source files. */
  stack: Uint16Array;
}

/** A problem with the bundle, worded for the person who opened it (plan R3). */
export class BundleError extends Error {
  override name = 'BundleError';
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Checks what V1 relies on; the JSON schema (C3's converter, tests) checks the rest. */
export function parseManifest(text: string): Manifest {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    throw new BundleError('manifest.json is not valid JSON.');
  }
  if (!isObject(m) || m.format !== 'sse-bundle') {
    throw new BundleError('manifest.json is not a ShapeSpaceExplorer bundle manifest ("format" is not "sse-bundle").');
  }
  const version = m.format_version;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new BundleError('manifest.json has no valid "format_version".');
  }
  if (version > SUPPORTED_FORMAT_VERSION) {
    throw new BundleError(
      `This bundle uses format version ${version}, but this viewer reads version ${SUPPORTED_FORMAT_VERSION}. ` +
        'Open it with a newer version of the viewer.',
    );
  }
  // Older than any version a viewer has read: version 1 is the first (BUNDLE_FORMAT §10). Named, like
  // the newer case, with both versions (R3, 2026-12-25, A).
  if (version < 1) {
    throw new BundleError(
      `This bundle uses format version ${version}, but this viewer reads version ${SUPPORTED_FORMAT_VERSION}. ` +
        'Convert the analysis again with the current sse-convert.',
    );
  }
  const points = isObject(m.layers) && isObject(m.layers.points) ? m.layers.points : null;
  const files = points && isObject(points.files) ? points.files : null;
  if (files === null) throw new BundleError('manifest.json has no points layer.');
  for (const [name, dtype, rank] of [['score', 'f64', 2], ['stack', 'u16', 1]] as const) {
    const f = files[name];
    if (!isObject(f) || f.dtype !== dtype || !Array.isArray(f.shape) || f.shape.length !== rank) {
      throw new BundleError(`manifest.json: points.${name} must be ${dtype} with ${rank} dimension(s).`);
    }
  }
  return m as unknown as Manifest;
}

/** Bytes the manifest's shape and dtype imply (BUNDLE_FORMAT §11 check 1). */
export function expectedBytes(f: ArrayFile): number {
  return f.shape.reduce((a, b) => a * b, 1) * DTYPE_SIZE[f.dtype];
}

/**
 * Reads one array file whole, checking its size against the manifest first.
 * *Exported 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5), for the
 * feature columns.*
 *
 * @param source - The bundle.
 * @param f - The manifest's entry for the file.
 * @param signal - Cancels the read.
 * @returns The file's bytes.
 * @throws {@link BundleError} if the file is missing or its size is wrong.
 */
export async function readArray(source: DataSource, f: ArrayFile, signal?: AbortSignal): Promise<ArrayBuffer> {
  const expected = expectedBytes(f);
  if (f.bytes !== expected) {
    throw new BundleError(`manifest.json: ${f.path} should be ${expected} bytes by its shape, but lists ${f.bytes}.`);
  }
  const size = await source.size(f.path, signal).catch((error: unknown) => {
    throw isNotFound(error) ? new BundleError(`The bundle has no file ${f.path}.`) : error;
  });
  if (size !== f.bytes) {
    throw new BundleError(
      `${f.path} is ${size} bytes but the manifest says ${f.bytes}: the file is incomplete or from another bundle.`,
    );
  }
  return source.readFile(f.path, signal);
}

/**
 * Reads each shape's track id and frame (`points/track.u32`, `points/frame.u16`), checked against the
 * manifest like the other point files. *Added 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5),
 * working as A (ticket U2), for the selection CSV.*
 *
 * @param source - The bundle.
 * @param manifest - Its manifest.
 * @param signal - Cancels the reads.
 * @returns The two columns (0-based), or `null` if the bundle has no tracks layer.
 * @throws {@link BundleError} if a file is missing or its size is wrong.
 */
export async function readTrackColumns(source: DataSource, manifest: Manifest, signal?: AbortSignal): Promise<{ track: Uint32Array; frame: Uint16Array } | null> {
  const { track, frame } = manifest.layers.points.files as Partial<Record<string, ArrayFile>>;
  if (track === undefined || frame === undefined) return null;
  const [t, f] = await Promise.all([readArray(source, track, signal), readArray(source, frame, signal)]);
  return { track: new Uint32Array(t), frame: new Uint16Array(f) };
}

/** Every source's "no such file" error has the name `NotFoundError` (see `local-folder.ts`). */
function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === 'NotFoundError';
}

/**
 * Reads manifest, score and stack, checking every size against the manifest.
 *
 * @param source - The bundle.
 * @param signal - Cancels the reads.
 * @returns The points layer.
 * @throws {@link BundleError} for anything wrong with the bundle, worded for the person who opened it.
 */
export async function readPoints(source: DataSource, signal?: AbortSignal): Promise<Points> {
  const manifestBytes = await source.readFile('manifest.json', signal).catch((error: unknown) => {
    throw isNotFound(error)
      ? new BundleError('This folder has no manifest.json. Choose the bundle folder written by sse-convert.')
      : error;
  });
  const manifest = parseManifest(new TextDecoder().decode(manifestBytes));
  const { score: scoreFile, stack: stackFile } = manifest.layers.points.files;
  const [n, dims] = scoreFile.shape;
  if (stackFile.shape[0] !== n) {
    throw new BundleError(`points.stack has ${stackFile.shape[0]} rows but points.score has ${n}.`);
  }
  if (manifest.counts.shapes !== n) {
    throw new BundleError(`counts.shapes is ${manifest.counts.shapes} but points.score has ${n} rows.`);
  }
  const [scoreBuf, stackBuf] = await Promise.all([
    readArray(source, scoreFile, signal),
    readArray(source, stackFile, signal),
  ]);
  return { manifest, n, dims, score: new Float64Array(scoreBuf), stack: new Uint16Array(stackBuf) };
}

/**
 * Score dimensions `ax` and `ay` to Float32 positions in [-1, 1] (what regl-scatterplot needs),
 * computed in Float64 with one scale for both axes, so shape space keeps its aspect ratio.
 * The Float64 scores stay the source of truth for every computation (plan §3).
 */
export function normalisePositions(score: Float64Array, n: number, dims: number, ax = 0, ay = 1) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = score[i * dims + ax], b = score[i * dims + ay];
    if (a < x0) x0 = a;
    if (a > x1) x1 = a;
    if (b < y0) y0 = b;
    if (b > y1) y1 = b;
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2 || 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const x = new Float32Array(n), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (score[i * dims + ax] - cx) / half;
    y[i] = (score[i * dims + ay] - cy) / half;
  }
  return { x, y };
}

/** One colour per stack label (hex; regl-scatterplot does not accept hsl()) and each point's colour index. */
export function stackColours(stack: Uint16Array): { category: Float32Array; colours: string[]; labels: number[] } {
  const labels = [...new Set(stack)].sort((a, b) => a - b);
  const index = new Map(labels.map((l, i) => [l, i]));
  const colours = labels.map((_, i) => hslHex((i * 137.508) % 360, 0.65, 0.5));
  const category = Float32Array.from(stack, (s) => index.get(s)!);
  return { category, colours, labels };
}

function hslHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (k: number) => {
    const t = (k + h / 30) % 12;
    const v = Math.round(255 * (l - a * Math.max(-1, Math.min(t - 3, 9 - t, 1))));
    return v.toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
