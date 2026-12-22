#!/usr/bin/env node
// @ts-check
/**
 * Writes a small, valid, synthetic bundle (web/schema/BUNDLE_FORMAT.md, format version 1) for
 * tests and measurements. No real data: scores are seeded Gaussian blobs, one per stack, and
 * outlines are noisy circles.
 *
 * Usage (from web/viewer):
 *   node scripts/make-test-bundle.mjs <out-dir> [--points N] [--stacks S] [--dims D] [--seed K]
 *        [--shapes] [--chunk-size C] [--broken bytes|version] [--force]
 *
 *   node scripts/make-test-bundle.mjs bundles/test-50
 *   node scripts/make-test-bundle.mjs bundles/test-40k --points 40960 --shapes   (40 chunks of 4 MiB)
 *
 * Put the output under a `bundles/` folder: git ignores it. `--force` replaces an existing output
 * folder, but only one that holds a manifest.json (so it cannot delete an unrelated folder).
 *
 * From code (Vitest, Playwright): `import { makeTestBundle } from '../scripts/make-test-bundle.mjs'`.
 *
 * What it writes:
 *   - points layer: score.f64 (N x D, row-major, little-endian) and stack.u16;
 *   - with --shapes: the shapes layer, ordered along the Hilbert curve exactly as BUNDLE_FORMAT §6
 *     (bits 16, axes [0, 1]), with per-chunk bbox, plus points/chunk.u16 and points/slot.u16;
 *   - manifest.json with bytes and sha256 for every file, so BUNDLE_FORMAT §11 checks 1-5 hold.
 *   - --broken bytes: the manifest gives score.f64 one byte too many (§11 check 1 fails);
 *     --broken version: format_version 2 (a reader must refuse it, §10).
 *
 * Owned by A (brief A, week 2); B uses it for L1. The real-data fixture is C's F6, a different thing.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (brief A week 2, ticket V1).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { argv, exit, stderr, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

export const GENERATOR_VERSION = '1.0.0';
export const POINTS_PER_OUTLINE = 512;
export const HILBERT_BITS = 16;

/** @typedef {import('./make-test-bundle.d.mts').TestBundleOptions} TestBundleOptions */

/** mulberry32: a small seeded PRNG, so the same options always give the same bytes. */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal from two uniforms (Box-Muller). */
function gaussian(rand) {
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Hilbert index of (x, y) on an n x n grid, n = 2^bits: the iterative xy2d of BUNDLE_FORMAT §6.
 * Returns a non-negative number below 2^(2 bits) (exact in a double for bits <= 26).
 */
export function hilbertIndex(x, y, bits) {
  const n = 2 ** bits;
  let d = 0;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = n - 1 - x;
        y = n - 1 - y;
      }
      const t = x;
      x = y;
      y = t;
    }
  }
  return d;
}

/** Quantises one score axis as BUNDLE_FORMAT §6 step 1. */
function quantise(values, bits) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const top = 2 ** bits - 1;
  const q = new Uint32Array(values.length);
  if (max === min) return q;
  for (let i = 0; i < values.length; i++) q[i] = Math.floor(((values[i] - min) / (max - min)) * top);
  return q;
}

/** Shape order for the shapes layer: sorted by (Hilbert index, shape index). */
export function hilbertOrder(score, n, dims, bits = HILBERT_BITS) {
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = score[i * dims];
    ys[i] = score[i * dims + 1];
  }
  const qx = quantise(xs, bits);
  const qy = quantise(ys, bits);
  const d = new Float64Array(n);
  for (let i = 0; i < n; i++) d[i] = hilbertIndex(qx[i], qy[i], bits);
  const order = Array.from({ length: n }, (_, i) => i);
  order.sort((a, b) => d[a] - d[b] || a - b);
  return order;
}

function bytesOf(typed) {
  return new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Writes one array file and returns its manifest entry. All machines we target are little-endian. */
async function writeArray(root, path, dtype, shape, typed) {
  const bytes = bytesOf(typed);
  await writeFile(join(root, path), bytes);
  return { path, dtype, shape, bytes: bytes.byteLength, sha256: sha256(bytes) };
}

async function prepareOutDir(outDir, force) {
  let entries;
  try {
    entries = await readdir(outDir);
  } catch {
    entries = null;
  }
  if (entries !== null && entries.length > 0) {
    if (!force) throw new Error(`${outDir} is not empty (use --force to replace an earlier test bundle)`);
    if (!entries.includes('manifest.json')) {
      throw new Error(`${outDir} has no manifest.json, so it is not a test bundle; not deleting it`);
    }
    await rm(outDir, { recursive: true });
  }
  await mkdir(join(outDir, 'points'), { recursive: true });
}

/**
 * Writes a test bundle into `outDir` and returns its manifest.
 * @param {string} outDir
 * @param {TestBundleOptions} [options]
 */
export async function makeTestBundle(outDir, options = {}) {
  const n = options.points ?? 50;
  const stacks = options.stacks ?? Math.min(5, n);
  const dims = options.dims ?? 5;
  const seed = options.seed ?? 1;
  const withShapes = options.shapes ?? false;
  const chunkSize = options.chunkSize ?? 1024;
  const broken = options.broken ?? null;
  if (!Number.isInteger(n) || n < 1) throw new Error('points must be a positive integer');
  if (!Number.isInteger(stacks) || stacks < 1 || stacks > n || stacks > 65535) {
    throw new Error('stacks must be an integer from 1 to min(points, 65535)');
  }
  if (!Number.isInteger(dims) || dims < 2) throw new Error('dims must be an integer, at least 2');
  if (!Number.isInteger(chunkSize) || chunkSize < 1 || chunkSize > 65535) {
    throw new Error('chunkSize must be an integer from 1 to 65535');
  }
  if (withShapes && Math.ceil(n / chunkSize) > 65536) throw new Error('too many chunks for chunk.u16');
  if (broken !== null && broken !== 'bytes' && broken !== 'version') {
    throw new Error("broken must be 'bytes' or 'version'");
  }

  const root = resolve(outDir);
  await prepareOutDir(root, options.force ?? false);
  const rand = prng(seed);

  // Stacks get contiguous runs of shapes (as in the real data), labels 1..S, each a Gaussian blob
  // with a spread of about 1e-3 (real Experiment 1 scores are small numbers too).
  const stack = new Uint16Array(n);
  const score = new Float64Array(n * dims);
  const centres = Array.from({ length: stacks }, () =>
    Array.from({ length: dims }, () => gaussian(rand) * 4e-3),
  );
  for (let i = 0; i < n; i++) {
    const s = Math.min(stacks - 1, Math.floor((i * stacks) / n));
    stack[i] = s + 1;
    for (let k = 0; k < dims; k++) score[i * dims + k] = centres[s][k] + gaussian(rand) * 1e-3;
  }

  const files = {
    score: await writeArray(root, 'points/score.f64', 'f64', [n, dims], score),
    stack: await writeArray(root, 'points/stack.u16', 'u16', [n], stack),
  };
  /** @type {Record<string, unknown>} */
  const layers = { points: { score_dims: dims, files } };
  /** @type {Record<string, number>} */
  const counts = { shapes: n, stacks };

  if (withShapes) {
    await mkdir(join(root, 'shapes'), { recursive: true });
    const order = hilbertOrder(score, n, dims);
    const chunkOf = new Uint16Array(n);
    const slotOf = new Uint16Array(n);
    const chunks = [];
    for (let id = 0, start = 0; start < n; id++, start += chunkSize) {
      const members = order.slice(start, start + chunkSize);
      const count = members.length;
      const outlines = new Float32Array(count * POINTS_PER_OUTLINE * 2);
      const index = new Uint32Array(count);
      const bbox = [Infinity, Infinity, -Infinity, -Infinity];
      members.forEach((shape, slot) => {
        index[slot] = shape;
        chunkOf[shape] = id;
        slotOf[shape] = slot;
        const x = score[shape * dims];
        const y = score[shape * dims + 1];
        bbox[0] = Math.min(bbox[0], x);
        bbox[1] = Math.min(bbox[1], y);
        bbox[2] = Math.max(bbox[2], x);
        bbox[3] = Math.max(bbox[3], y);
        // A noisy circle: radius 1 with a few low-frequency bumps, x and y interleaved.
        const bumps = [gaussian(rand) * 0.1, gaussian(rand) * 0.05, rand() * 2 * Math.PI];
        for (let p = 0; p < POINTS_PER_OUTLINE; p++) {
          const t = (2 * Math.PI * p) / POINTS_PER_OUTLINE;
          const r = 1 + bumps[0] * Math.cos(2 * t + bumps[2]) + bumps[1] * Math.cos(3 * t);
          const o = (slot * POINTS_PER_OUTLINE + p) * 2;
          outlines[o] = r * Math.cos(t);
          outlines[o + 1] = r * Math.sin(t);
        }
      });
      const name = `shapes/chunk-${String(id).padStart(4, '0')}`;
      chunks.push({
        id,
        count,
        bbox,
        outlines: await writeArray(root, `${name}.f32`, 'f32', [count, POINTS_PER_OUTLINE, 2], outlines),
        index: await writeArray(root, `${name}.idx.u32`, 'u32', [count], index),
      });
    }
    Object.assign(files, {
      chunk: await writeArray(root, 'points/chunk.u16', 'u16', [n], chunkOf),
      slot: await writeArray(root, 'points/slot.u16', 'u16', [n], slotOf),
    });
    layers.shapes = {
      points_per_outline: POINTS_PER_OUTLINE,
      chunk_size: chunkSize,
      ordering: { curve: 'hilbert', bits: HILBERT_BITS, axes: [0, 1] },
      chunks,
    };
    counts.chunks = chunks.length;
  }

  if (broken === 'bytes') files.score.bytes += 1;

  const manifest = {
    format: 'sse-bundle',
    format_version: broken === 'version' ? 2 : 1,
    dataset: {
      id: `synthetic-test-${n}`,
      revision: '1',
      title: `Synthetic test bundle (${n} shapes, seed ${seed})`,
      licence: 'CC0-1.0',
      description: 'Made by web/viewer/scripts/make-test-bundle.mjs. Not real data.',
    },
    // Fixed, so that the same options give byte-identical bundles.
    created: '2026-01-01T00:00:00Z',
    converter: {
      name: 'make-test-bundle',
      version: GENERATOR_VERSION,
      options: { points: n, stacks, dims, seed, shapes: withShapes, chunk_size: chunkSize, broken },
      source_files: [],
    },
    counts,
    layers,
  };
  await writeFile(join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function parseArgs(args) {
  /** @type {TestBundleOptions} */
  const options = {};
  let outDir = null;
  const integer = (name, value) => {
    const v = Number(value);
    if (value === undefined || !Number.isInteger(v)) throw new Error(`${name} needs an integer`);
    return v;
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--points') options.points = integer(a, args[++i]);
    else if (a === '--stacks') options.stacks = integer(a, args[++i]);
    else if (a === '--dims') options.dims = integer(a, args[++i]);
    else if (a === '--seed') options.seed = integer(a, args[++i]);
    else if (a === '--chunk-size') options.chunkSize = integer(a, args[++i]);
    else if (a === '--shapes') options.shapes = true;
    else if (a === '--force') options.force = true;
    else if (a === '--broken') {
      const v = args[++i];
      if (v !== 'bytes' && v !== 'version') throw new Error('--broken takes bytes or version');
      options.broken = v;
    } else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else if (outDir === null) outDir = a;
    else throw new Error(`unexpected argument ${a}`);
  }
  if (outDir === null) throw new Error('give the output folder, for example bundles/test-50');
  return { outDir, options };
}

if (import.meta.url === pathToFileURL(argv[1] ?? '').href) {
  try {
    const { outDir, options } = parseArgs(argv.slice(2));
    const started = performance.now();
    const manifest = await makeTestBundle(outDir, options);
    const size = (await stat(join(outDir, 'manifest.json'))).size;
    const files = Object.values(manifest.layers.points.files);
    let total = size + files.reduce((sum, f) => sum + f.bytes, 0);
    const shapes = /** @type {{chunks: {outlines: {bytes: number}, index: {bytes: number}}[]} | undefined} */ (
      manifest.layers.shapes
    );
    for (const c of shapes?.chunks ?? []) total += c.outlines.bytes + c.index.bytes;
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    stdout.write(
      `Wrote ${outDir}: ${manifest.counts.shapes} shapes, ${manifest.counts.chunks ?? 0} chunks, ` +
        `${(total / 2 ** 20).toFixed(1)} MiB in ${seconds} s\n`,
    );
  } catch (error) {
    stderr.write(`make-test-bundle: ${error instanceof Error ? error.message : String(error)}\n`);
    exit(1);
  }
}
