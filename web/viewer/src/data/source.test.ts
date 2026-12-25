/**
 * E1's "done when": the same test suite passes on every DataSource. It runs on FsSource (Node)
 * and on LocalDirSource opened each of L1's three ways (folder input, directory handle, dropped
 * entry). Vitest runs in Node, so the browser objects are small fakes built from a bundle written to
 * disk by the shared generator; B's `local-folder.test.ts` tests those ways in on their own, and
 * `e2e/` opens real folders in real browsers.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E1).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (C's review of #123): an
 * unfinished conversion's folder.
 */
import { readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeTestBundle } from '../../scripts/make-test-bundle.mjs';
import { BundleError, readPoints } from './bundle';
import { openFsBundle } from './fs-source.node';
import { folderFromEntry, folderFromFileList, folderFromHandle, type LocalFolder } from './local-folder';
import { FileNotFoundError, FolderReadError, openLocalBundle, UNFINISHED_MARKER, type DataSource } from './source';

let tmp: string;
/** Bundles the shorter-file test changes; apart from `tmp`, whose bundles openLocalBundle counts. */
let shrinkTmp: string;
/** Bundles with symbolic links: apart from `tmp` too, whose folders openLocalBundle's tests walk. */
let linkTmp: string;
/** The bundle every source reads: 300 shapes with outline chunks of 128 (each chunk 512 KiB). */
let bundleDir: string;

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'sse-e1-'));
  shrinkTmp = await mkdtemp(join(tmpdir(), 'sse-e1-shrink-'));
  linkTmp = await mkdtemp(join(tmpdir(), 'sse-e1-links-'));
  bundleDir = join(tmp, 'exp-test');
  await makeTestBundle(bundleDir, { points: 300, stacks: 6, shapes: true, chunkSize: 128 });
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
  await rm(shrinkTmp, { recursive: true, force: true });
  await rm(linkTmp, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------
// The browser's three ways in, faked from a folder on disk.

/**
 * A File that reads the disk each time it is asked, as a directory handle's `getFile()` gives the
 * file as it is now; so a test can change a file after the folder was opened. *Added 2026-12-23 by
 * Claude (Opus 5.5, `claude-opus-5-5`) as B, for the shorter-file test.*
 */
class DiskFile extends File {
  constructor(
    private readonly full: string,
    name: string,
  ) {
    super([], name);
  }
  override get size(): number {
    return statSync(this.full).size;
  }
  override slice(start?: number, end?: number, type?: string): Blob {
    return new Blob([readFileSync(this.full)]).slice(start, end, type);
  }
  override arrayBuffer(): Promise<ArrayBuffer> {
    return new Blob([readFileSync(this.full)]).arrayBuffer();
  }
}

/** Every file below `dir`: its path relative to `dir`, and the file as a {@link DiskFile}. */
async function filesBelow(dir: string): Promise<Map<string, File>> {
  const out = new Map<string, File>();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    out.set(relative(dir, full).split('\\').join('/'), new DiskFile(full, entry.name));
  }
  return out;
}

/** As `<input webkitdirectory>` gives: every File with `webkitRelativePath` = "<folder>/<path>". */
async function viaInput(dir: string): Promise<LocalFolder> {
  const root = basename(dir);
  const files = [...(await filesBelow(dir))].map(([path, file]) => {
    Object.defineProperty(file, 'webkitRelativePath', { value: `${root}/${path}` });
    return file;
  });
  return folderFromFileList(files);
}

type Node = Map<string, Node | File>;

/** The files below `dir` as a tree of names. */
async function treeOf(dir: string): Promise<Node> {
  const root: Node = new Map();
  for (const [path, file] of await filesBelow(dir)) {
    const parts = path.split('/');
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!node.has(part)) node.set(part, new Map());
      node = node.get(part) as Node;
    }
    node.set(parts[parts.length - 1] ?? '', file);
  }
  return root;
}

const notFound = () => new DOMException('not found', 'NotFoundError');
const mismatch = () => new DOMException('wrong kind', 'TypeMismatchError');

/** As `showDirectoryPicker()` gives: a FileSystemDirectoryHandle (only what local-folder.ts uses). */
function fakeHandle(name: string, node: Node): FileSystemDirectoryHandle {
  const child = (n: string, v: Node | File) =>
    v instanceof File ? { kind: 'file', name: n, getFile: () => Promise.resolve(v) } : fakeHandle(n, v);
  return {
    kind: 'directory',
    name,
    async *values() {
      for (const [n, v] of node) yield await Promise.resolve(child(n, v));
    },
    getDirectoryHandle(n: string) {
      const v = node.get(n);
      if (v === undefined) return Promise.reject(notFound());
      return v instanceof File ? Promise.reject(mismatch()) : Promise.resolve(fakeHandle(n, v));
    },
    getFileHandle(n: string) {
      const v = node.get(n);
      if (v === undefined) return Promise.reject(notFound());
      return v instanceof File ? Promise.resolve(child(n, v)) : Promise.reject(mismatch());
    },
  } as unknown as FileSystemDirectoryHandle;
}

/** As drag and drop gives: a FileSystemDirectoryEntry, its reader returning batches of 2. */
function fakeEntry(name: string, node: Node): FileSystemDirectoryEntry {
  const child = (n: string, v: Node | File): FileSystemEntry =>
    v instanceof File
      ? ({ isFile: true, isDirectory: false, name: n, file: (ok: (f: File) => void) => ok(v) } as unknown as FileSystemEntry)
      : fakeEntry(n, v);
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader() {
      const entries = [...node].map(([n, v]) => child(n, v));
      return { readEntries: (ok: (batch: FileSystemEntry[]) => void) => ok(entries.splice(0, 2)) };
    },
    getDirectory(n: string, _o: unknown, ok: (e: FileSystemEntry) => void, fail: (e: unknown) => void) {
      const v = node.get(n);
      if (v === undefined || v instanceof File) fail(v === undefined ? notFound() : mismatch());
      else ok(fakeEntry(n, v));
    },
    getFile(n: string, _o: unknown, ok: (e: FileSystemEntry) => void, fail: (e: unknown) => void) {
      const v = node.get(n);
      if (v === undefined || !(v instanceof File)) fail(v === undefined ? notFound() : mismatch());
      else ok(child(n, v));
    },
  } as unknown as FileSystemDirectoryEntry;
}

// ---------------------------------------------------------------------------------------------
// The shared suite.

const SOURCES: [string, (dir: string) => Promise<DataSource>][] = [
  ['FsSource', (dir) => openFsBundle(dir)],
  ['LocalDirSource, folder input', async (dir) => openLocalBundle(await viaInput(dir))],
  ['LocalDirSource, folder picker', async (dir) => openLocalBundle(folderFromHandle(fakeHandle(basename(dir), await treeOf(dir))))],
  ['LocalDirSource, drop', async (dir) => openLocalBundle(folderFromEntry(fakeEntry(basename(dir), await treeOf(dir))))],
];

const SCORE = 'points/score.f64';
const CHUNK = 'shapes/chunk-0001.f32';

describe.each(SOURCES)('%s', (_label, open) => {
  let source: DataSource;
  beforeAll(async () => {
    source = await open(bundleDir);
  });

  const disk = async (path: string) => new Uint8Array(await readFile(join(bundleDir, path)));

  it('is named after the bundle folder', () => {
    expect(source.name).toBe('exp-test');
  });

  it('gives sizes without reading, equal to the files on disk', async () => {
    for (const path of ['manifest.json', SCORE, CHUNK]) {
      expect(await source.size(path)).toBe((await stat(join(bundleDir, path))).size);
    }
  });

  it('reads whole files byte for byte', async () => {
    for (const path of ['manifest.json', SCORE, CHUNK]) {
      expect(new Uint8Array(await source.readFile(path))).toEqual(await disk(path));
    }
  });

  it('reads ranges byte for byte, including empty and end-of-file ranges', async () => {
    const bytes = await disk(CHUNK);
    for (const [start, end] of [[0, 4096], [4096 * 7, 4096 * 9 + 13], [bytes.length - 5, bytes.length], [100, 100]]) {
      const got = new Uint8Array(await source.readRange(CHUNK, start, end));
      expect(got).toEqual(bytes.subarray(start, end));
    }
  });

  it('refuses a range outside the file, rather than reading short', async () => {
    const size = await source.size(SCORE);
    await expect(source.readRange(SCORE, 0, size + 1)).rejects.toBeInstanceOf(RangeError);
    await expect(source.readRange(SCORE, 10, 5)).rejects.toBeInstanceOf(RangeError);
    await expect(source.readRange(SCORE, -1, 5)).rejects.toBeInstanceOf(RangeError);
    await expect(source.readRange(SCORE, 0.5, 5)).rejects.toBeInstanceOf(RangeError);
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: finding 1 of the E1 review.
  it('says FolderReadError for a file that got shorter after it was measured', async () => {
    const dir = await mkdtemp(join(shrinkTmp, 'shrink-'));
    await makeTestBundle(dir, { points: 20, stacks: 2 });
    const changing = await open(dir);
    const size = await changing.size(SCORE);
    await truncate(join(dir, SCORE), size - 8);
    for (const call of [
      () => changing.readFile(SCORE),
      () => changing.readRange(SCORE, 0, size),
      () => changing.readRange(SCORE, size - 8, size),
    ]) {
      await expect(call()).rejects.toBeInstanceOf(FolderReadError);
    }
    // Still the caller's mistake: a range outside the size the source gave.
    await expect(changing.readRange(SCORE, 0, size + 1)).rejects.toBeInstanceOf(RangeError);
    // What the shorter file still holds reads as before.
    const now = new Uint8Array(await readFile(join(dir, SCORE)));
    expect(new Uint8Array(await changing.readRange(SCORE, 0, size - 8))).toEqual(now);
  });

  it('says NotFoundError for a missing file, from every method', async () => {
    for (const call of [
      () => source.size('points/nothing.f64'),
      () => source.readFile('points/nothing.f64'),
      () => source.readRange('points/nothing.f64', 0, 1),
      () => source.readFile('nothing/at/all'),
    ]) {
      const error: unknown = await call().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FileNotFoundError);
      expect((error as Error).name).toBe('NotFoundError');
    }
  });

  it('never reads outside the bundle', async () => {
    for (const path of ['../exp-test/manifest.json', './manifest.json', '', 'points//score.f64', '/manifest.json']) {
      await expect(source.readFile(path)).rejects.toBeInstanceOf(FileNotFoundError);
    }
  });

  it('rejects with AbortError when the signal is already aborted', async () => {
    const signal = AbortSignal.abort();
    for (const call of [
      () => source.size(SCORE, signal),
      () => source.readFile(SCORE, signal),
      () => source.readRange(SCORE, 0, 8, signal),
    ]) {
      await expect(call()).rejects.toMatchObject({ name: 'AbortError' });
    }
  });

  it('rejects with the abort reason when aborted during a read', async () => {
    const controller = new AbortController();
    const reason = new Error('the user opened another bundle');
    const reading = source.readFile(CHUNK, controller.signal);
    controller.abort(reason);
    await expect(reading).rejects.toBe(reason);
  });

  it('reads the points layer the same as the files on disk', async () => {
    const points = await readPoints(source);
    expect([points.n, points.dims]).toEqual([300, 5]);
    const raw = await disk(SCORE);
    expect(points.score).toEqual(new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8));
    expect(new Set(points.stack)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });

  it('passes an abort through readPoints', async () => {
    await expect(readPoints(source, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  });
});

// ---------------------------------------------------------------------------------------------
// Finding the bundle in what was opened.

describe('LocalDirSource, a file gone after the folder was opened (R3)', () => {
  it('says FolderReadError, not NotFoundError: the file was listed when the folder was opened', async () => {
    // A directory handle or a dropped entry looks each file up again when it is read.
    const folder: LocalFolder = {
      name: 'exp',
      method: 'directory-picker',
      listFiles: () => Promise.resolve([{ path: 'manifest.json', size: 2 }, { path: 'a.f32', size: 8 }]),
      readFile: (path) => Promise.reject(new FileNotFoundError(path)),
      readRange: (path) => Promise.reject(new FileNotFoundError(path)),
    };
    const source = await openLocalBundle(folder);
    for (const call of [() => source.readFile('a.f32'), () => source.readRange('a.f32', 0, 4)]) {
      const error: unknown = await call().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FolderReadError);
      expect((error as FolderReadError).path).toBe('a.f32');
    }
    // A file that was never listed is still "no such file".
    await expect(source.readFile('b.f32')).rejects.toBeInstanceOf(FileNotFoundError);
  });
});

describe('openLocalBundle', () => {
  it('finds the bundle when its parent folder was opened', async () => {
    const source = await openLocalBundle(await viaInput(tmp));
    expect(source.name).toBe('exp-test');
    expect(await source.size(SCORE)).toBe((await stat(join(bundleDir, SCORE))).size);
    await expect(source.size('exp-test/manifest.json')).rejects.toBeInstanceOf(FileNotFoundError);
  });

  it('says so when a folder holds no bundle, or several', async () => {
    const empty = join(tmp, 'parent-none', 'notes');
    await mkdir(empty, { recursive: true });
    await makeTestBundle(join(tmp, 'parent-two', 'a'), { points: 10 });
    await makeTestBundle(join(tmp, 'parent-two', 'b'), { points: 10 });
    await writeFile(join(empty, 'readme.txt'), 'not a bundle');
    await expect(openLocalBundle(await viaInput(join(tmp, 'parent-none')))).rejects.toThrow(/has no manifest\.json/);
    await expect(openLocalBundle(await viaInput(join(tmp, 'parent-two')))).rejects.toThrow(/several bundles \(a, b\)/);
    await expect(openLocalBundle(await viaInput(join(tmp, 'parent-two')))).rejects.toBeInstanceOf(BundleError);
  });

  // C's review of #123: a run killed while writing leaves <out>.tmp with the marker and no manifest.
  it('names a folder left by a conversion that did not finish, opened itself or as its parent', async () => {
    const unfinished = join(tmp, 'parent-unfinished', 'exp.tmp');
    await makeTestBundle(unfinished, { points: 10 });
    await rm(join(unfinished, 'manifest.json'));
    await writeFile(join(unfinished, UNFINISHED_MARKER), 'sse-convert is writing this folder\n');
    for (const opened of [unfinished, join(tmp, 'parent-unfinished')]) {
      await expect(openLocalBundle(await viaInput(opened))).rejects.toThrow(
        /is a conversion that did not finish: it has a bundle's files but no manifest\.json, which sse-convert writes last\. Run sse-convert again with the same output folder/,
      );
    }
    // Without the marker (a folder input that leaves hidden files out), the points table says the same.
    await rm(join(unfinished, UNFINISHED_MARKER));
    await expect(openLocalBundle(await viaInput(unfinished))).rejects.toThrow(/is a conversion that did not finish/);
    // Just the marker (stopped before any file was written) too.
    const early = join(tmp, 'parent-early', 'exp.tmp');
    await mkdir(early, { recursive: true });
    await writeFile(join(early, UNFINISHED_MARKER), 'sse-convert is writing this folder\n');
    await expect(openLocalBundle(await viaInput(early))).rejects.toThrow(/is a conversion that did not finish/);
    // A folder of other things is still just "no manifest.json".
    await expect(openLocalBundle(await viaInput(join(tmp, 'parent-none')))).rejects.toThrow(/has no manifest\.json\. Choose/);
  });
});

describe('openFsBundle', () => {
  it('says so when the folder has no manifest.json', async () => {
    await expect(openFsBundle(tmp)).rejects.toThrow(/has no manifest\.json/);
  });

  // B's finding 2 on #48 (added 2026-12-24 by Claude, Opus 5.5, claude-opus-5-5, as A). Windows
  // makes symbolic links only with developer mode or as administrator, so there the test is skipped.
  it('refuses a symbolic link that leads outside the bundle, and follows one that stays inside', async (context) => {
    const links = linkTmp;
    const dir = join(links, 'linked');
    await makeTestBundle(dir, { points: 10 });
    await writeFile(join(links, 'outside.bin'), 'not the bundle');
    try {
      await symlink(join(links, 'outside.bin'), join(dir, 'points', 'outside.bin'));
      await symlink(links, join(dir, 'up'), 'dir');
      await symlink(join(dir, 'points', 'score.f64'), join(dir, 'points', 'inside.f64'));
    } catch (error) {
      if (process.platform === 'win32') context.skip();
      throw error;
    }
    const source = await openFsBundle(dir);
    await expect(source.size('points/outside.bin')).rejects.toBeInstanceOf(FileNotFoundError);
    await expect(source.readFile('points/outside.bin')).rejects.toBeInstanceOf(FileNotFoundError);
    await expect(source.readFile('up/outside.bin')).rejects.toBeInstanceOf(FileNotFoundError);
    expect(new Uint8Array(await source.readFile('points/inside.f64'))).toEqual(new Uint8Array(await readFile(join(dir, 'points', 'score.f64'))));
  });

  it('opens a bundle reached through a symbolic link', async (context) => {
    const link = join(linkTmp, 'bundle-link');
    try {
      await symlink(bundleDir, link, 'dir');
    } catch (error) {
      if (process.platform === 'win32') context.skip();
      throw error;
    }
    const source = await openFsBundle(link);
    expect(await source.size(SCORE)).toBe((await stat(join(bundleDir, SCORE))).size);
  });
});
