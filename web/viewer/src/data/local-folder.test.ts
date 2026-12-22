/**
 * Unit tests for the local-folder module (ticket L1). The three ways in are tested with fakes of the
 * browser objects, since Vitest runs in Node and Playwright cannot drive the system folder picker or
 * a drag from the desktop. The folder input path is also tested in real browsers in
 * `e2e/check-folder.spec.ts`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  FileNotFoundError,
  abortable,
  folderFromEntry,
  folderFromFileList,
  folderFromHandle,
  type LocalFolder,
} from './local-folder';

/** A folder tree: a string is a file's contents, an object a sub-folder. */
interface Tree {
  [name: string]: string | Tree;
}

const TREE: Tree = {
  'manifest.json': '{"format":"sse-bundle"}',
  points: { 'score.f64': '0123456789abcdef', 'stack.u16': 'ab' },
  shapes: { deeper: { 'chunk-0000.f32': 'xyz' } },
};

const EXPECTED_LIST = [
  { path: 'manifest.json', size: 23 },
  { path: 'points/score.f64', size: 16 },
  { path: 'points/stack.u16', size: 2 },
  { path: 'shapes/deeper/chunk-0000.f32', size: 3 },
];

/** Names of the files whose contents were read (`arrayBuffer`, `slice`, `stream` or `text`). */
const contentReads = new WeakMap<File, string[]>();

/** A File that records every read of its contents, to check that listing reads none. */
function trackedFile(contents: string, name: string, relativePath = ''): File {
  const file = new File([contents], name);
  Object.defineProperty(file, 'webkitRelativePath', { value: relativePath });
  const reads: string[] = [];
  contentReads.set(file, reads);
  for (const method of ['arrayBuffer', 'slice', 'stream', 'text'] as const) {
    vi.spyOn(file, method).mockImplementation((...args: unknown[]) => {
      reads.push(method);
      return (File.prototype[method] as (...a: unknown[]) => never).apply(file, args);
    });
  }
  return file;
}

const readsOf = (file: File): string[] => contentReads.get(file) ?? [];

const notFound = (): DOMException => new DOMException('not found', 'NotFoundError');

/** A fake FileSystemDirectoryHandle over `tree`. */
function fakeHandle(name: string, tree: Tree, made: File[]): FileSystemDirectoryHandle {
  const child = (key: string): FileSystemHandle => {
    const value = tree[key];
    if (value === undefined) throw notFound();
    if (typeof value === 'string') {
      return {
        kind: 'file',
        name: key,
        getFile: () => {
          const file = trackedFile(value, key);
          made.push(file);
          return Promise.resolve(file);
        },
      } as unknown as FileSystemFileHandle;
    }
    return fakeHandle(key, value, made);
  };
  return {
    kind: 'directory',
    name,
    async *values() {
      for (const key of Object.keys(tree)) yield await Promise.resolve(child(key));
    },
    getDirectoryHandle: (key: string) => {
      const value = tree[key];
      return typeof value === 'object' ? Promise.resolve(child(key)) : Promise.reject(notFound());
    },
    getFileHandle: (key: string) => {
      const value = tree[key];
      return typeof value === 'string' ? Promise.resolve(child(key)) : Promise.reject(notFound());
    },
  } as unknown as FileSystemDirectoryHandle;
}

/** A fake FileSystemDirectoryEntry over `tree`; readEntries returns `batch` entries at a time. */
function fakeEntry(name: string, tree: Tree, made: File[], batch = 2): FileSystemDirectoryEntry {
  const child = (key: string, value: string | Tree): FileSystemEntry =>
    typeof value === 'string'
      ? ({
          isFile: true,
          isDirectory: false,
          name: key,
          file: (ok: (f: File) => void) => {
            const file = trackedFile(value, key);
            made.push(file);
            ok(file);
          },
        } as unknown as FileSystemFileEntry)
      : fakeEntry(key, value, made, batch);
  const lookup = (path: string): string | Tree | undefined => {
    let node: string | Tree | undefined = tree;
    for (const part of path.split('/')) node = typeof node === 'object' ? node[part] : undefined;
    return node;
  };
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      const keys = Object.keys(tree);
      let at = 0;
      return {
        readEntries: (ok: (entries: FileSystemEntry[]) => void) => {
          const slice = keys.slice(at, at + batch);
          at += batch;
          setTimeout(() => ok(slice.map((k) => child(k, tree[k]))), 0);
        },
      };
    },
    getFile: (path: string, _opts: unknown, ok: (e: FileSystemEntry) => void, fail: (e: Error) => void) => {
      const value = lookup(path);
      if (typeof value === 'string') ok(child(path.split('/').pop()!, value));
      else fail(notFound());
    },
  } as unknown as FileSystemDirectoryEntry;
}

/** The files an `<input webkitdirectory>` would give for `tree` in a folder called `root`. */
function fakeFileList(root: string, tree: Tree, prefix = `${root}/`): File[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [trackedFile(value, key, prefix + key)]
      : fakeFileList(root, value, `${prefix}${key}/`),
  );
}

const text = (buffer: ArrayBuffer): string => new TextDecoder().decode(buffer);

interface Way {
  label: string;
  open: () => { folder: LocalFolder; made: File[] };
}

const WAYS: Way[] = [
  {
    label: 'directory handle (showDirectoryPicker)',
    open: () => {
      const made: File[] = [];
      return { folder: folderFromHandle(fakeHandle('bundle', TREE, made)), made };
    },
  },
  {
    label: 'folder input (webkitdirectory)',
    open: () => {
      const made = fakeFileList('bundle', TREE);
      return { folder: folderFromFileList(made), made };
    },
  },
  {
    label: 'dropped directory entry',
    open: () => {
      const made: File[] = [];
      return { folder: folderFromEntry(fakeEntry('bundle', TREE, made)), made };
    },
  },
];

describe.each(WAYS)('LocalFolder from a $label', ({ open }) => {
  it('lists every file with its size, sorted, without reading any', async () => {
    const { folder, made } = open();
    expect(folder.name).toBe('bundle');
    expect(await folder.listFiles()).toEqual(EXPECTED_LIST);
    for (const file of made) expect(readsOf(file), file.name).toEqual([]);
  });

  it('reads a whole file, including one in a nested folder', async () => {
    const { folder } = open();
    expect(text(await folder.readFile('manifest.json'))).toBe('{"format":"sse-bundle"}');
    expect(text(await folder.readFile('shapes/deeper/chunk-0000.f32'))).toBe('xyz');
  });

  it('reads a range with an exclusive end, and only that file', async () => {
    const { folder, made } = open();
    expect(text(await folder.readRange('points/score.f64', 4, 8))).toBe('4567');
    expect((await folder.readRange('points/score.f64', 16, 16)).byteLength).toBe(0);
    const others = made.filter((f) => f.name !== 'score.f64');
    for (const file of others) expect(readsOf(file), file.name).toEqual([]);
  });

  it('rejects ranges outside the file', async () => {
    const { folder } = open();
    await expect(folder.readRange('points/score.f64', 0, 17)).rejects.toThrow(RangeError);
    await expect(folder.readRange('points/score.f64', 5, 4)).rejects.toThrow(RangeError);
    await expect(folder.readRange('points/score.f64', -1, 4)).rejects.toThrow(RangeError);
    await expect(folder.readRange('points/score.f64', 0.5, 4)).rejects.toThrow(RangeError);
  });

  it('rejects a missing path, a folder, and paths that try to leave the folder', async () => {
    const { folder } = open();
    for (const path of ['nope.json', 'points', 'points/nope', '../x', '/manifest.json', 'points//score.f64']) {
      const error: unknown = await folder.readFile(path).catch((e: unknown) => e);
      expect(error, path).toBeInstanceOf(FileNotFoundError);
      expect((error as FileNotFoundError).path).toBe(path);
    }
  });

  it('rejects with the signal reason when aborted before or during a call', async () => {
    const { folder } = open();
    const before = new AbortController();
    before.abort();
    await expect(folder.listFiles(before.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(folder.readFile('manifest.json', before.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(folder.readRange('manifest.json', 0, 1, before.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    const during = new AbortController();
    const listing = folder.listFiles(during.signal);
    during.abort(new Error('custom reason'));
    await expect(listing).rejects.toThrow('custom reason');
  });
});

describe('folderFromFileList', () => {
  it('throws on an empty folder', () => {
    expect(() => folderFromFileList([])).toThrow('no files');
  });
});

describe('folderFromEntry', () => {
  it('keeps calling readEntries until it returns an empty batch', async () => {
    const many: Tree = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`f${String(i).padStart(3, '0')}`, 'x']));
    const folder = folderFromEntry(fakeEntry('big', many, [], 100));
    expect(await folder.listFiles()).toHaveLength(250);
  });
});

describe('abortable', () => {
  it('rejects as soon as the signal aborts, without waiting for the work', async () => {
    const controller = new AbortController();
    const never = new Promise<number>(() => undefined);
    const result = abortable(never, controller.signal);
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('passes the value and the error through when not aborted', async () => {
    const { signal } = new AbortController();
    await expect(abortable(Promise.resolve(3), signal)).resolves.toBe(3);
    await expect(abortable(Promise.reject(new Error('boom')), signal)).rejects.toThrow('boom');
  });
});
