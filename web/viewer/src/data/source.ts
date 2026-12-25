/**
 * Where a bundle's bytes come from (ticket E1): one interface for every reader of a bundle, so the
 * engine and the views never know whether the bundle is a folder on the user's disk
 * ({@link LocalDirSource}), a folder read by Node in the validation harness (`FsSource`, in
 * `fs-source.node.ts`), or, in Phase 2b, a hosted bundle (an `HttpSource` with range requests).
 *
 * Paths are relative to the bundle root, with `/` separators, as the manifest lists them
 * (BUNDLE_FORMAT §4). Every method takes an `AbortSignal`; on abort it rejects with the signal's
 * reason (a `DOMException` named `AbortError` unless the caller gave another).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E1).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (C's review of #123): a folder
 * left by a conversion that did not finish is named as such.
 */
import { BundleError } from './bundle';
import { FileNotFoundError, FolderReadError, findBundleRoot, subfolder, type LocalFolder } from './local-folder';

export { FileNotFoundError, FolderReadError };

/**
 * Read access to one bundle.
 *
 * @remarks
 * The interface needs no listing of files: the manifest says which files exist, and a hosted
 * bundle cannot be listed. Errors are the same for every source: {@link FileNotFoundError} when
 * there is no file at a path, {@link FolderReadError} when it exists but cannot be read, and
 * `RangeError` for a range outside the file.
 *
 * A source measures each file once (when the bundle is opened, or at the first call that needs
 * its size) and keeps that size: a range is checked against it, and a file that is shorter than
 * that when it is read gives {@link FolderReadError}, because the file changed under the viewer,
 * not because the caller asked for the wrong bytes. *Added 2026-12-23 by Claude (Opus 5.5,
 * `claude-opus-5-5`) as B, from finding 1 of the E1 review.*
 */
export interface DataSource {
  /** What to call the bundle in messages: the folder's name, or the URL in Phase 2b. */
  readonly name: string;
  /**
   * Which kind of source this is, for messages and tests. Phase 2b's `HttpSource` (a bundle served
   * over HTTP) adds `'http'`; check any `switch` on this when it does (B's nit on #48).
   */
  readonly kind: 'local' | 'fs';

  /**
   * The size of a file, without reading it.
   *
   * @param path - Path relative to the bundle root.
   * @param signal - Cancels the call.
   * @returns The size in bytes.
   */
  size(path: string, signal?: AbortSignal): Promise<number>;

  /**
   * Reads a whole file.
   *
   * @param path - Path relative to the bundle root.
   * @param signal - Cancels the read.
   * @returns The file's bytes.
   */
  readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer>;

  /**
   * Reads bytes `[start, end)` of a file.
   *
   * @param path - Path relative to the bundle root.
   * @param start - First byte (inclusive).
   * @param end - One past the last byte (exclusive).
   * @param signal - Cancels the read.
   * @returns Exactly `end - start` bytes.
   * @throws `RangeError` unless `0 <= start <= end <= size`, so a short read is never silent.
   */
  readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer>;
}

/**
 * A bundle in a folder the user opened in the browser, by any of L1's three ways in
 * (`showDirectoryPicker`, `<input webkitdirectory>`, drag and drop). Built with
 * {@link openLocalBundle}.
 */
export class LocalDirSource implements DataSource {
  readonly kind = 'local';

  /**
   * @param folder - The bundle's folder (already narrowed to the bundle root).
   * @param sizes - Every file's size, from the folder's listing.
   */
  constructor(
    private readonly folder: LocalFolder,
    private readonly sizes: ReadonlyMap<string, number>,
  ) {}

  get name(): string {
    return this.folder.name;
  }

  // async, so an aborted signal rejects rather than throws, as every other method does.
  async size(path: string, signal?: AbortSignal): Promise<number> {
    signal?.throwIfAborted();
    const size = this.sizes.get(path);
    if (size === undefined) throw new FileNotFoundError(path);
    // Promise.resolve rather than `return size` (B's nit on #48): oxlint's type-aware require-await
    // rejects an async method that has no await and returns a plain value.
    return Promise.resolve(size);
  }

  // Both reads go through readRange with the listed size, so a file that changed after the folder
  // was opened is reported the same way by every source (finding 1 of the E1 review).
  async readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    return this.readRange(path, 0, await this.size(path, signal), signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    const listed = await this.size(path, signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > listed) {
      throw new RangeError(`Range [${start}, ${end}) is outside "${path}" (${listed} bytes)`);
    }
    try {
      return await this.folder.readRange(path, start, end, signal);
    } catch (error) {
      // The range fits the listed size, so the file got shorter after the folder was opened. (A file
      // the browser took a snapshot of becomes unreadable instead: LocalFolder reports that as
      // FolderReadError itself.)
      if (error instanceof RangeError) throw new FolderReadError(path, new Error('the file is shorter than when the folder was opened'));
      // It was listed when the folder was opened, so it was moved or deleted since (a folder opened with
      // the directory picker or dropped looks files up again at each read). *Added 2026-12-25 by Claude
      // (Opus 5.5, claude-opus-5-5) as A (ticket R3): "can no longer be read", not "the bundle has no file".*
      if (error instanceof FileNotFoundError) throw new FolderReadError(path, new Error('the file is no longer in the folder'));
      throw error;
    }
  }
}

/**
 * The file sse-convert puts in `<out>.tmp` while it writes, and removes once the bundle is complete
 * (`writer.py`'s `MARKER`). With no `manifest.json` beside it, the run was stopped or killed.
 */
export const UNFINISHED_MARKER = '.sse-convert-incomplete';

/**
 * Whether a folder with no manifest is what a stopped or killed sse-convert run leaves (C's review of
 * #123): its marker, or the points table, in the folder or one subfolder down. The marker alone is not
 * enough: a folder input can leave hidden files out (WebKit's does), and the points are written first.
 */
function looksUnfinished(listing: readonly { path: string }[]): boolean {
  const names = [UNFINISHED_MARKER, 'points/score.f64'];
  return listing.some((f) => names.some((name) => f.path === name || (f.path.endsWith(`/${name}`) && f.path.split('/').length === name.split('/').length + 1)));
}

/**
 * Finds the bundle in a folder the user opened, and returns it as a {@link DataSource}.
 *
 * @remarks
 * The bundle is the folder itself or the one subfolder directly below it with a `manifest.json`
 * (people often pick the folder that holds their bundles). Lists the folder once; reads no file.
 *
 * @param folder - The opened folder.
 * @param signal - Cancels the listing.
 * @returns The bundle.
 * @throws {@link BundleError} if the folder holds no bundle, or more than one.
 */
export async function openLocalBundle(folder: LocalFolder, signal?: AbortSignal): Promise<LocalDirSource> {
  const listing = await folder.listFiles(signal);
  const { root, candidates } = findBundleRoot(listing);
  if (root === null && candidates.length === 0 && looksUnfinished(listing)) {
    throw new BundleError(
      `The folder "${folder.name}" is a conversion that did not finish: it has a bundle's files but no manifest.json, which sse-convert writes last. ` +
        'Run sse-convert again with the same output folder: it clears the unfinished folder and writes the bundle.',
    );
  }
  if (root === null) {
    throw new BundleError(
      candidates.length > 1
        ? `The folder "${folder.name}" holds several bundles (${candidates.join(', ')}). Open one of them.`
        : `The folder "${folder.name}" has no manifest.json. Choose the bundle folder written by sse-convert.`,
    );
  }
  const prefix = root === '' ? '' : `${root}/`;
  const sizes = new Map<string, number>();
  for (const f of listing) if (f.path.startsWith(prefix)) sizes.set(f.path.slice(prefix.length), f.size);
  return new LocalDirSource(subfolder(folder, root), sizes);
}
