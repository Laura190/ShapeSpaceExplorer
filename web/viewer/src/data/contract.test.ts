/**
 * Contract test between the converter and the viewer (CI gap 3, ticket F6): converter output, opened
 * with the viewer's own reader.
 *
 * Bundles checked:
 * - always, the committed fixture `web/fixtures/exp1-subset/` (a subset of Experiment 1 written by
 *   `sse-convert`);
 * - every bundle in the folder named by `SSE_CONTRACT_BUNDLES`, if set. CI's `contract` job sets it
 *   after converting the converter's synthetic analysis folders (`web/converter/tests/make_contract_bundles.py`).
 *
 * Each bundle is opened the way a user's folder is: Node `File`s go through B's `folderFromFileList` (L1)
 * and are read with `LocalFolder.readFile` and `readRange`. The test checks the manifest against V1's
 * `parseManifest` and the JSON schemas, every file's size and sha256 against the manifest, and reads the
 * points with V1's `readPoints` through E1's `openLocalBundle` (a `LocalDirSource`, as the app opens a
 * folder). So a format change on either side fails CI.
 *
 * Values and layout, too (added 2026-12-23 after A's review): beside each bundle `<dir>` is
 * `<dir>.expected.json`, with a few values the converter's test code read from the source `.mat` files, not
 * from the bundle (`web/converter/tests/expected_values.py`). The test finds each one in the bundle. So a
 * transposed score table, a reversed column or a changed contour layout fails, though sizes and hashes agree.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as C, 2026-12-22 (ticket F6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (E1): `readPoints` takes a
 * `DataSource`, so the points are read through `openLocalBundle`.
 */
import { openAsBlob } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import addFormatsModule from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { expectedBytes, parseManifest, readPoints, type ArrayFile } from './bundle';
import { compareWithManifest, manifestFiles, sha256Hex } from './folder-check';
import { findBundleRoot, folderFromFileList, type LocalFolder } from './local-folder';
import { openLocalBundle } from './source';

// ajv-formats is CommonJS; under Node's ESM loader its default export is the module object.
const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;
const web = fileURLToPath(new URL('../../../', import.meta.url));
const fixture = join(web, 'fixtures', 'exp1-subset');

/** Every file below `dir`, as paths relative to it with `/` separators. */
async function walk(dir: string, root = dir): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, root)));
    else out.push(relative(root, full).split(sep).join('/'));
  }
  return out.sort();
}

/**
 * Opens a folder on disk as the browser's `<input webkitdirectory>` would give it: one `File` per file,
 * with `webkitRelativePath` starting with the folder's name. Contents stay on disk until read.
 */
async function openFolder(dir: string): Promise<{ folder: LocalFolder }> {
  const name = dir.split(sep).pop() ?? 'bundle';
  const list: File[] = [];
  for (const path of await walk(dir)) {
    const blob = await openAsBlob(join(dir, path));
    const file = new File([blob], path.split('/').pop() ?? path);
    Object.defineProperty(file, 'webkitRelativePath', { value: `${name}/${path}` });
    list.push(file);
  }
  return { folder: folderFromFileList(list) };
}

async function schemas() {
  const ajv = new Ajv({ allErrors: true });
  addFormats(ajv);
  const load = async (name: string) =>
    ajv.compile(JSON.parse(await readFile(join(web, 'schema', name), 'utf8')) as object);
  return {
    manifest: await load('manifest.schema.json'),
    tracks: await load('tracks-index.schema.json'),
    groups: await load('groups.schema.json'),
  };
}

/** Every array file reference in a manifest (one with a `dtype` and a `shape`), at any depth. */
function arrayFiles(node: unknown): ArrayFile[] {
  if (Array.isArray(node)) return node.flatMap(arrayFiles);
  if (typeof node !== 'object' || node === null) return [];
  const record = node as Record<string, unknown>;
  const own = typeof record.dtype === 'string' && Array.isArray(record.shape) ? [record as unknown as ArrayFile] : [];
  return [...own, ...Object.values(record).flatMap(arrayFiles)];
}

const decoder = new TextDecoder('utf-8', { fatal: true });

/** The bundles to check: the fixture, plus each folder in `SSE_CONTRACT_BUNDLES`. */
async function bundles(): Promise<[string, string][]> {
  const found: [string, string][] = [['fixture exp1-subset', fixture]];
  const extra = process.env.SSE_CONTRACT_BUNDLES;
  if (extra) {
    for (const entry of (await readdir(extra, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory()) found.push([`converted ${entry.name}`, join(extra, entry.name)]);
    }
    if (found.length === 1) throw new Error(`SSE_CONTRACT_BUNDLES=${extra} holds no bundle folder`);
  }
  return found;
}

/** What `<dir>.expected.json` holds (`expected_values.py`); NaN is `null`. */
interface Expected {
  shapes: number;
  score: Record<string, number[]>;
  stack: Record<string, number>;
  track: Record<string, number>;
  frame: Record<string, number>;
  feature: { name: string; shape: number; value: number | null }[];
  outline0: [number, number];
  first_track: { id: number; n_frames: number; first_contour_points: number };
}

describe.each(await bundles())('converter output read by the viewer: %s', (_label, dir) => {
  it('opens as a bundle, and its manifest passes parseManifest and the schema', async () => {
    const { folder } = await openFolder(dir);
    expect(findBundleRoot(await folder.listFiles()).root).toBe('');
    const manifest = parseManifest(decoder.decode(await folder.readFile('manifest.json')));
    const { manifest: valid } = await schemas();
    expect(valid(manifest), JSON.stringify(valid.errors)).toBe(true);
    expect(manifest.format_version).toBe(1);
  });

  it('holds exactly the files the manifest lists, each with its size and sha256', async () => {
    const { folder } = await openFolder(dir);
    const listing = await folder.listFiles();
    const manifest: unknown = JSON.parse(decoder.decode(await folder.readFile('manifest.json')));
    const expected = manifestFiles(manifest);
    expect(compareWithManifest(listing, expected)).toEqual({ listed: expected.length, missing: [], wrongSize: [] });
    expect(listing.map((f) => f.path).sort()).toEqual(['manifest.json', ...expected.map((f) => f.path)].sort());
    for (const f of expected) {
      expect(await sha256Hex(await folder.readFile(f.path)), f.path).toBe(f.sha256);
    }
    const arrays = arrayFiles(manifest);
    expect(arrays.length).toBeGreaterThan(0);
    for (const f of arrays) expect(expectedBytes(f), f.path).toBe(f.bytes);
  });

  it('reads the points, and finds each outline through points.chunk and points.slot', async () => {
    const { folder } = await openFolder(dir);
    const pts = await readPoints(await openLocalBundle(folder));
    expect(pts.n).toBe(pts.manifest.counts.shapes);
    expect(pts.score.length).toBe(pts.n * pts.dims);
    expect(pts.score.every(Number.isFinite)).toBe(true);
    const { points, shapes } = pts.manifest.layers as unknown as {
      points: { files: Record<string, ArrayFile> };
      shapes: { points_per_outline: number; chunks: { id: number; count: number; outlines: ArrayFile; index: ArrayFile }[] };
    };
    const chunkOf = new Uint16Array(await folder.readFile(points.files.chunk.path));
    const slotOf = new Uint16Array(await folder.readFile(points.files.slot.path));
    const outline = shapes.points_per_outline * 2 * 4;
    for (const chunk of shapes.chunks) {
      expect((await stat(join(dir, chunk.outlines.path))).size).toBe(chunk.count * outline);
      const index = new Uint32Array(await folder.readFile(chunk.index.path));
      index.forEach((shape, slot) => {
        expect([chunkOf[shape], slotOf[shape]]).toEqual([chunk.id, slot]);
      });
    }
    // The last shape's outline, read alone with readRange, as a sparse selection would be.
    const last = pts.n - 1;
    const chunk = shapes.chunks[chunkOf[last]];
    const xy = new Float32Array(await folder.readRange(chunk.outlines.path, slotOf[last] * outline, (slotOf[last] + 1) * outline));
    expect(xy.length).toBe(shapes.points_per_outline * 2);
    expect(xy.every(Number.isFinite)).toBe(true);
  });

  it('holds the values read from the source files, in the right places', async () => {
    const expected = JSON.parse(await readFile(`${dir}.expected.json`, 'utf8')) as Expected;
    const { folder } = await openFolder(dir);
    const pts = await readPoints(await openLocalBundle(folder));
    expect(pts.n).toBe(expected.shapes);
    for (const [row, values] of Object.entries(expected.score)) {
      expect(Array.from(pts.score.subarray(Number(row) * pts.dims, (Number(row) + 1) * pts.dims)), `score row ${row}`).toEqual(values);
    }
    for (const [shape, value] of Object.entries(expected.stack)) expect(pts.stack[Number(shape)], `stack ${shape}`).toBe(value);

    const layers = pts.manifest.layers as unknown as {
      points: { files: Record<string, ArrayFile> };
      features: { items: { name: string; file: ArrayFile }[] };
      shapes: { points_per_outline: number; chunks: { outlines: ArrayFile }[] };
      tracks: { index: { path: string }; blocks: { path: string }[] };
    };
    const column = async <T>(name: string, Ctor: new (b: ArrayBuffer) => T) =>
      new Ctor(await folder.readFile(layers.points.files[name].path));
    const track = await column('track', Uint32Array);
    const frame = await column('frame', Uint16Array);
    for (const [shape, value] of Object.entries(expected.track)) expect(track[Number(shape)], `track ${shape}`).toBe(value);
    for (const [shape, value] of Object.entries(expected.frame)) expect(frame[Number(shape)], `frame ${shape}`).toBe(value);

    for (const f of expected.feature) {
      const item = layers.features.items.find((i) => i.name === f.name);
      expect(item, f.name).toBeDefined();
      const values = new Float32Array(await folder.readFile(item!.file.path));
      if (f.value === null) expect(values[f.shape], `${f.name} ${f.shape}`).toBeNaN();
      else expect(values[f.shape], `${f.name} ${f.shape}`).toBe(f.value);
    }

    const chunk = (await column('chunk', Uint16Array))[0];
    const slot = (await column('slot', Uint16Array))[0];
    const outline = layers.shapes.points_per_outline * 2 * 4;
    const xy = new Float32Array(await folder.readRange(layers.shapes.chunks[chunk].outlines.path, slot * outline, slot * outline + 8));
    expect(Array.from(xy), 'outline point 0 of shape 0').toEqual(expected.outline0);

    const records = (JSON.parse(decoder.decode(await folder.readFile(layers.tracks.index.path))) as {
      tracks: { id: number; n_frames: number; raw: { block: number; offset: number } }[];
    }).tracks;
    const first = records[0];
    expect([first.id, first.n_frames]).toEqual([expected.first_track.id, expected.first_track.n_frames]);
    const block = await folder.readFile(layers.tracks.blocks[first.raw.block].path);
    const counts = new Uint16Array(block, first.raw.offset + 8 * first.n_frames, first.n_frames);
    expect(counts[0], 'points in the first contour').toBe(expected.first_track.first_contour_points);
  });

  it('has track and group files that pass their schemas', async () => {
    const { folder } = await openFolder(dir);
    const manifest = JSON.parse(decoder.decode(await folder.readFile('manifest.json'))) as {
      counts: { tracks?: number };
      layers: { tracks?: { index: { path: string } }; groups?: { file: { path: string } } };
    };
    const valid = await schemas();
    const { tracks, groups } = manifest.layers;
    expect(tracks).toBeDefined();
    const index: unknown = JSON.parse(decoder.decode(await folder.readFile(tracks!.index.path)));
    expect(valid.tracks(index), JSON.stringify(valid.tracks.errors)).toBe(true);
    expect((index as { tracks: unknown[] }).tracks.length).toBe(manifest.counts.tracks);
    if (groups) {
      const g: unknown = JSON.parse(decoder.decode(await folder.readFile(groups.file.path)));
      expect(valid.groups(g), JSON.stringify(valid.groups.errors)).toBe(true);
    }
  });
});
