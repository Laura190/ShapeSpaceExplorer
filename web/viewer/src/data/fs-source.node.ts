/**
 * A bundle folder read with Node's file system (ticket E1), for the validation harness (E7) and
 * the tests. Browser code never imports this file: `tsconfig.json` leaves out `*.node.ts`, so it
 * is type-checked with Node's types (`tsconfig.test.json`) only.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E1).
 */
import { open, stat } from 'node:fs/promises';
import { basename, resolve, sep } from 'node:path';
import { BundleError } from './bundle';
import { FileNotFoundError, FolderReadError, type DataSource } from './source';

/** A bundle folder on a disk Node can read. Built with {@link openFsBundle}. */
export class FsSource implements DataSource {
  readonly kind = 'fs';
  readonly name: string;
  /** Each file's size when it was first measured; see {@link DataSource} on files that change. */
  private readonly sizes = new Map<string, number>();

  /** @param root - Absolute path of the bundle folder. */
  constructor(private readonly root: string) {
    this.name = basename(root);
  }

  async size(path: string, signal?: AbortSignal): Promise<number> {
    signal?.throwIfAborted();
    const full = this.resolve(path);
    // Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: the first size is kept, as
    // LocalDirSource keeps its listing's, so a file that got shorter gives FolderReadError when
    // read rather than RangeError (finding 1 of the E1 review).
    const known = this.sizes.get(path);
    if (known !== undefined) return known;
    try {
      const s = await stat(full);
      if (!s.isFile()) throw new FileNotFoundError(path);
      // Two calls can stat the same file at once; the first to finish sets the size, and the other
      // returns it too, so every caller sees one size per path (A's review of #66).
      const measured = this.sizes.get(path) ?? s.size;
      this.sizes.set(path, measured);
      return measured;
    } catch (error) {
      throw mapError(error, path);
    } finally {
      signal?.throwIfAborted();
    }
  }

  async readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    const size = await this.size(path, signal);
    return this.read(path, 0, size, signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    const size = await this.size(path, signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > size) {
      throw new RangeError(`Range [${start}, ${end}) is outside "${path}" (${size} bytes)`);
    }
    return this.read(path, start, end, signal);
  }

  /** Reads `[start, end)` into a fresh ArrayBuffer, in pieces of at most 16 MiB so an abort is seen between them. */
  private async read(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    signal?.throwIfAborted();
    const out = new ArrayBuffer(end - start);
    const view = new Uint8Array(out);
    let handle;
    try {
      handle = await open(this.resolve(path), 'r');
      let done = 0;
      while (done < view.length) {
        signal?.throwIfAborted();
        const length = Math.min(view.length - done, 16 * 1024 * 1024);
        const { bytesRead } = await handle.read(view, done, length, start + done);
        if (bytesRead === 0) throw new FolderReadError(path, new Error('the file is shorter than when it was measured'));
        done += bytesRead;
      }
      signal?.throwIfAborted();
      return out;
    } catch (error) {
      throw mapError(error, path);
    } finally {
      await handle?.close();
    }
  }

  /** The absolute path for a bundle path; refuses empty, `.` and `..` parts, so no path leaves the bundle. */
  private resolve(path: string): string {
    const parts = path.split('/');
    if (parts.some((p) => p === '' || p === '.' || p === '..' || p.includes(sep))) throw new FileNotFoundError(path);
    return resolve(this.root, ...parts);
  }
}

/**
 * Opens a bundle folder on disk.
 *
 * @param dir - The bundle folder (the one with `manifest.json`).
 * @param signal - Cancels the check.
 * @returns The bundle.
 * @throws {@link BundleError} if `dir` has no `manifest.json`.
 */
export async function openFsBundle(dir: string, signal?: AbortSignal): Promise<FsSource> {
  const source = new FsSource(resolve(dir));
  try {
    await source.size('manifest.json', signal);
  } catch (error) {
    if (error instanceof FileNotFoundError) {
      throw new BundleError(`The folder "${dir}" has no manifest.json. Give the bundle folder written by sse-convert.`);
    }
    throw error;
  }
  return source;
}

/** Node's "not there" errors become {@link FileNotFoundError}; other failures {@link FolderReadError}. */
function mapError(error: unknown, path: string): unknown {
  if (error instanceof FileNotFoundError || error instanceof FolderReadError || error instanceof RangeError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') return error;
  const code = (error as { code?: string } | null)?.code;
  if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR') return new FileNotFoundError(path);
  if (error === undefined || code === undefined) return error;
  return new FolderReadError(path, error);
}
