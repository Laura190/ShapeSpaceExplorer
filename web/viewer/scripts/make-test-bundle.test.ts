// Tests for the test-bundle generator: its output passes the manifest schema and the cross-file
// checks of BUNDLE_FORMAT §11 (1-5), its Hilbert order follows §6, and the broken variants fail.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (brief A week 2).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Ajv } from 'ajv';
import addFormatsModule from 'ajv-formats';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  hilbertIndex,
  hilbertOrder,
  makeTestBundle,
  type FileEntry,
  type TestManifest,
} from './make-test-bundle.mjs';

// ajv-formats is CommonJS; under Node's ESM loader its default export is the module object.
const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;
const schemaPath = new URL('../../schema/manifest.schema.json', import.meta.url);
const scriptPath = new URL('./make-test-bundle.mjs', import.meta.url);
const dtypeSize: Record<string, number> = { f64: 8, f32: 4, u32: 4, u16: 2 };

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sse-test-bundle-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function validator() {
  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);
  return ajv.compile(JSON.parse(await readFile(schemaPath, 'utf8')) as object);
}

async function readManifest(root: string): Promise<TestManifest> {
  return JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8')) as TestManifest;
}

/** Reads a file and checks §11 check 1 and its sha256; returns the bytes. */
async function readChecked(root: string, f: FileEntry): Promise<Buffer> {
  const bytes = await readFile(join(root, f.path));
  const expected = f.shape.reduce((a, b) => a * b, 1) * dtypeSize[f.dtype];
  if (bytes.byteLength !== f.bytes || f.bytes !== expected) {
    throw new Error(`${f.path}: ${bytes.byteLength} bytes on disk, manifest ${f.bytes}, shape gives ${expected}`);
  }
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== f.sha256) throw new Error(`${f.path}: sha256 differs from the manifest`);
  return bytes;
}

const view = <T>(b: Buffer, Ctor: new (buf: ArrayBuffer, off: number, len: number) => T, size: number) =>
  new Ctor(b.buffer as ArrayBuffer, b.byteOffset, b.byteLength / size);

/** BUNDLE_FORMAT §11 checks 1-5, for the layers the generator writes. Throws on the first failure. */
async function checkBundle(root: string): Promise<void> {
  const m = await readManifest(root);
  const n = m.counts.shapes;
  const files = m.layers.points.files;
  // 1 and 2: sizes, and every point column has N rows.
  for (const f of Object.values(files)) {
    await readChecked(root, f);
    if (f.shape[0] !== n) throw new Error(`${f.path} has ${f.shape[0]} rows, not ${n}`);
  }
  if (m.layers.points.score_dims !== files.score.shape[1]) throw new Error('score_dims mismatch');
  // 3: distinct stacks.
  const stack = view(await readChecked(root, files.stack), Uint16Array, 2);
  if (new Set(stack).size !== m.counts.stacks) throw new Error('counts.stacks mismatch');
  const shapes = m.layers.shapes;
  if (shapes === undefined) return;
  // 4 and 5: chunks.
  if (m.counts.chunks !== shapes.chunks.length) throw new Error('counts.chunks mismatch');
  const chunkOf = view(await readChecked(root, files.chunk), Uint16Array, 2);
  const slotOf = view(await readChecked(root, files.slot), Uint16Array, 2);
  const seen = new Uint8Array(n);
  let total = 0;
  for (const [position, c] of shapes.chunks.entries()) {
    if (c.id !== position) throw new Error(`chunk ${position} has id ${c.id}`);
    const [k, p, two] = c.outlines.shape;
    if (k !== c.count || p !== shapes.points_per_outline || two !== 2 || c.index.shape[0] !== c.count) {
      throw new Error(`chunk ${c.id}: shapes disagree with count`);
    }
    await readChecked(root, c.outlines);
    const index = view(await readChecked(root, c.index), Uint32Array, 4);
    index.forEach((shape, slot) => {
      if (seen[shape]++) throw new Error(`shape ${shape} is in two chunks`);
      if (chunkOf[shape] !== c.id || slotOf[shape] !== slot) throw new Error(`shape ${shape}: chunk/slot disagree`);
    });
    total += c.count;
  }
  if (total !== n || seen.some((s) => s !== 1)) throw new Error('chunks do not cover every shape once');
}

describe('make-test-bundle', () => {
  it('writes a points-only bundle that passes the schema and the §11 checks', async () => {
    const validate = await validator();
    const manifest = await makeTestBundle(dir);
    expect(validate(manifest), JSON.stringify(validate.errors)).toBe(true);
    expect(await readManifest(dir)).toEqual(manifest);
    await expect(checkBundle(dir)).resolves.toBeUndefined();
    expect(manifest.counts).toEqual({ shapes: 50, stacks: 5 });
    expect(manifest.layers.points.files.score).toMatchObject({ dtype: 'f64', shape: [50, 5], bytes: 2000 });
    expect(manifest.layers.shapes).toBeUndefined();
  });

  it('is repeatable: the same options give the same bytes, another seed different ones', async () => {
    const a = await makeTestBundle(join(dir, 'a'), { points: 200, shapes: true, chunkSize: 64 });
    const b = await makeTestBundle(join(dir, 'b'), { points: 200, shapes: true, chunkSize: 64 });
    const c = await makeTestBundle(join(dir, 'c'), { points: 200, shapes: true, chunkSize: 64, seed: 2 });
    expect(b.layers).toEqual(a.layers);
    expect(c.layers.points.files.score.sha256).not.toBe(a.layers.points.files.score.sha256);
  });

  it('writes a shapes layer in Hilbert order with correct chunks, bbox and a short last chunk', async () => {
    const validate = await validator();
    const m = await makeTestBundle(dir, { points: 100, stacks: 3, shapes: true, chunkSize: 16 });
    expect(validate(m), JSON.stringify(validate.errors)).toBe(true);
    await checkBundle(dir);
    const shapes = m.layers.shapes!;
    expect(shapes.chunks.map((c) => c.count)).toEqual([16, 16, 16, 16, 16, 16, 4]);
    expect(shapes.ordering).toEqual({ curve: 'hilbert', bits: 16, axes: [0, 1] });

    const scoreBytes = await readFile(join(dir, 'points/score.f64'));
    const score = view(scoreBytes, Float64Array, 8);
    const order = hilbertOrder(score, 100, 5);
    const concatenated: number[] = [];
    for (const c of shapes.chunks) {
      const index = [...view(await readFile(join(dir, c.index.path)), Uint32Array, 4)];
      concatenated.push(...index);
      const xs = index.map((i) => score[i * 5]);
      const ys = index.map((i) => score[i * 5 + 1]);
      expect(c.bbox).toEqual([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    }
    expect(concatenated).toEqual(order);
  });

  it('makes one full chunk exactly 4 MiB (B uses 40 of them for read timings)', async () => {
    const m = await makeTestBundle(dir, { points: 1024, shapes: true });
    expect(m.layers.shapes!.chunks).toHaveLength(1);
    expect(m.layers.shapes!.chunks[0].outlines.bytes).toBe(4 * 2 ** 20);
    expect((await stat(join(dir, 'shapes/chunk-0000.f32'))).size).toBe(4 * 2 ** 20);
  });

  it('follows the §6 Hilbert test vector for bits = 2', () => {
    const expected = [
      [0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [0, 3], [1, 3], [1, 2],
      [2, 2], [2, 3], [3, 3], [3, 2], [3, 1], [2, 1], [2, 0], [3, 0],
    ];
    expected.forEach(([x, y], d) => expect(hilbertIndex(x, y, 2)).toBe(d));
    expect(hilbertIndex(2 ** 16 - 1, 0, 16)).toBe(2 ** 32 - 1);
  });

  it('writes the broken variants so that readers can test their error paths', async () => {
    const validate = await validator();
    const bytes = await makeTestBundle(join(dir, 'bytes'), { broken: 'bytes' });
    expect(validate(bytes)).toBe(true);
    await expect(checkBundle(join(dir, 'bytes'))).rejects.toThrow(/points\/score\.f64/);

    const version = await makeTestBundle(join(dir, 'version'), { broken: 'version' });
    expect(version.format_version).toBe(2);
    expect(validate(version)).toBe(false);
  });

  it('replaces only an earlier test bundle, never another folder', async () => {
    const other = join(dir, 'other');
    await mkdir(other);
    await writeFile(join(other, 'keep.txt'), 'not a bundle');
    await expect(makeTestBundle(other, { force: true })).rejects.toThrow(/no manifest\.json/);
    expect(await readFile(join(other, 'keep.txt'), 'utf8')).toBe('not a bundle');

    await makeTestBundle(join(dir, 'b'));
    await expect(makeTestBundle(join(dir, 'b'))).rejects.toThrow(/not empty/);
    await expect(makeTestBundle(join(dir, 'b'), { force: true, points: 7 })).resolves.toMatchObject({
      counts: { shapes: 7 },
    });
  });

  it('runs from the command line', async () => {
    const out = join(dir, 'cli');
    const { stdout } = await promisify(execFile)(process.execPath, [
      scriptPath.pathname, out, '--points', '300', '--shapes', '--chunk-size', '100',
    ]);
    expect(stdout).toMatch(/300 shapes, 3 chunks/);
    await checkBundle(out);
    await expect(
      promisify(execFile)(process.execPath, [scriptPath.pathname, out, '--bogus']),
    ).rejects.toThrow(/unknown option --bogus/);
  });
});
