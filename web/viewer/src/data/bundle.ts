/**
 * Reads the points layer of a bundle (web/schema/BUNDLE_FORMAT.md, format version 1) from a set of
 * files, for ticket V1. No DOM: the files come in as Blobs keyed by their path inside the bundle,
 * so the same code serves the folder picker and the unit tests. E1 replaces the folder handling
 * with B's L1 module (`LocalDirSource`); this file's checks carry over.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 */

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

/** The files of an opened folder, by path relative to the bundle root ("points/score.f64"). */
export type BundleFiles = ReadonlyMap<string, Blob>;

/**
 * Turns the files from `<input webkitdirectory>` into a path map. Their `webkitRelativePath` starts
 * with the chosen folder's name, which is dropped. If the person picked the folder that contains
 * the bundle rather than the bundle itself, the bundle is the one subfolder with a manifest.json.
 */
export function filesFromDirectoryInput(files: Iterable<File>): BundleFiles {
  const all = [...files].map((f) => {
    const parts = (f.webkitRelativePath || f.name).split('/');
    return { parts: parts.slice(1).length > 0 ? parts.slice(1) : parts, file: f };
  });
  const atRoot = all.some((e) => e.parts.join('/') === 'manifest.json');
  let prefix: string[] = [];
  if (!atRoot) {
    const roots = all.filter((e) => e.parts.length === 2 && e.parts[1] === 'manifest.json');
    if (roots.length === 1) prefix = [roots[0].parts[0]];
  }
  const map = new Map<string, Blob>();
  for (const { parts, file } of all) {
    if (prefix.length > 0 && parts[0] !== prefix[0]) continue;
    map.set(parts.slice(prefix.length).join('/'), file);
  }
  return map;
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
  if (version < 1) throw new BundleError(`Unknown format version ${version}.`);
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

async function readArray(files: BundleFiles, f: ArrayFile): Promise<ArrayBuffer> {
  const blob = files.get(f.path);
  if (blob === undefined) throw new BundleError(`The bundle has no file ${f.path}.`);
  const expected = expectedBytes(f);
  if (f.bytes !== expected) {
    throw new BundleError(`manifest.json: ${f.path} should be ${expected} bytes by its shape, but lists ${f.bytes}.`);
  }
  if (blob.size !== f.bytes) {
    throw new BundleError(
      `${f.path} is ${blob.size} bytes but the manifest says ${f.bytes}: the file is incomplete or from another bundle.`,
    );
  }
  return blob.arrayBuffer();
}

/** Reads manifest, score and stack, checking every size against the manifest. */
export async function readPoints(files: BundleFiles): Promise<Points> {
  const manifestBlob = files.get('manifest.json');
  if (manifestBlob === undefined) {
    throw new BundleError('This folder has no manifest.json. Choose the bundle folder written by sse-convert.');
  }
  const manifest = parseManifest(await manifestBlob.text());
  const { score: scoreFile, stack: stackFile } = manifest.layers.points.files;
  const [n, dims] = scoreFile.shape;
  if (stackFile.shape[0] !== n) {
    throw new BundleError(`points.stack has ${stackFile.shape[0]} rows but points.score has ${n}.`);
  }
  if (manifest.counts.shapes !== n) {
    throw new BundleError(`counts.shapes is ${manifest.counts.shapes} but points.score has ${n} rows.`);
  }
  const [scoreBuf, stackBuf] = await Promise.all([readArray(files, scoreFile), readArray(files, stackFile)]);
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
