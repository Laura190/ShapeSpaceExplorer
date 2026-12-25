/**
 * Lazy reading of a folder on the user's computer (ticket L1).
 *
 * Three ways in, one interface out:
 * - Chrome and Edge: `showDirectoryPicker()` gives a `FileSystemDirectoryHandle` ({@link folderFromHandle}).
 * - Firefox and Safari (and the others too): `<input type="file" webkitdirectory>` gives a list of
 *   `File` objects ({@link folderFromFileList}).
 * - Any browser: dropping a folder gives a `FileSystemDirectoryEntry` ({@link folderFromDrop}).
 *
 * In every case a `File` is only a reference to bytes on disk: nothing is read until
 * {@link LocalFolder.readFile} or {@link LocalFolder.readRange} asks for it, and then only the bytes
 * asked for (`File.slice()`). A's `LocalDirSource` (ticket E1) is built on {@link LocalFolder}.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
 */

/** One file in an opened folder. */
export interface FileEntry {
  /** Path relative to the folder root, with `/` separators and no leading `/`. */
  readonly path: string;
  /** Size in bytes. */
  readonly size: number;
}

/**
 * How a folder was opened: `directory-picker` (`showDirectoryPicker()`), `directory-input`
 * (`<input webkitdirectory>`) or `drop` (drag and drop).
 */
export type OpenMethod = 'directory-picker' | 'directory-input' | 'drop';

/**
 * A folder opened by the user, read lazily.
 *
 * @remarks
 * Every method takes an optional `AbortSignal`. On abort it rejects with the signal's reason, which is
 * a `DOMException` named `AbortError` unless the caller gave another reason.
 */
export interface LocalFolder {
  /** The folder's own name, as the browser reports it. */
  readonly name: string;
  /** How the folder was opened. */
  readonly method: OpenMethod;

  /**
   * Lists every file below the folder. Reads no file contents.
   *
   * @param signal - Cancels the listing.
   * @returns Every file with its size, sorted by path.
   */
  listFiles(signal?: AbortSignal): Promise<FileEntry[]>;

  /**
   * Reads a whole file.
   *
   * @param path - Path relative to the folder root, with `/` separators.
   * @param signal - Cancels the read.
   * @returns The file's bytes.
   * @throws {@link FileNotFoundError} if there is no file at `path`.
   * @throws {@link FolderReadError} if the browser refuses the read for another reason.
   */
  readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer>;

  /**
   * Reads part of a file, like `File.slice(start, end)`.
   *
   * @param path - Path relative to the folder root, with `/` separators.
   * @param start - First byte to read (inclusive).
   * @param end - One past the last byte to read (exclusive).
   * @param signal - Cancels the read.
   * @returns Exactly `end - start` bytes.
   * @throws {@link FileNotFoundError} if there is no file at `path`.
   * @throws {@link FolderReadError} if the browser refuses the read for another reason.
   * @throws `RangeError` unless `0 <= start <= end <= size`, so a short read is never silent.
   */
  readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer>;
}

/** No file at the path asked for. Its `name` is `NotFoundError`, like the browser's own error. */
export class FileNotFoundError extends Error {
  override readonly name = 'NotFoundError';

  /** @param path - The path that was asked for. */
  constructor(readonly path: string) {
    super(`No file "${path}" in the opened folder`);
  }
}

/**
 * The browser refused to read a file that exists, or may exist: for example Chrome's permission for
 * the folder was revoked or has lapsed (`NotAllowedError`), or the file changed on disk after the
 * folder was opened (`NotReadableError`). The browser's own error is the `cause`.
 */
export class FolderReadError extends Error {
  override readonly name = 'FolderReadError';

  /**
   * @param path - The path that was asked for.
   * @param cause - What the browser threw.
   */
  constructor(
    readonly path: string,
    override readonly cause: unknown,
  ) {
    const reason = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
    super(`Could not read "${path}" (${reason})`, { cause });
  }
}

/**
 * Where the bundle is in a folder listing.
 *
 * @remarks
 * People often pick the folder that holds the bundle (`bundles/`) instead of the bundle itself
 * (`bundles/exp3/`). As V1 did, a bundle is found at the top of the folder or,
 * failing that, in the one subfolder directly below it that has a `manifest.json`.
 *
 * @param listing - The folder's files, from {@link LocalFolder.listFiles}.
 * @returns `root`: `''` for the folder itself, a subfolder's name, or `null` when there is no bundle or
 * more than one subfolder holds one. `candidates`: every subfolder directly below with a
 * `manifest.json`, sorted.
 */
export function findBundleRoot(listing: readonly FileEntry[]): { root: string | null; candidates: string[] } {
  const candidates = listing
    .map((f) => f.path.split('/'))
    .filter((parts) => parts.length === 2 && parts[1] === 'manifest.json')
    .map((parts) => parts[0] ?? '')
    .sort();
  if (listing.some((f) => f.path === 'manifest.json')) return { root: '', candidates };
  return { root: candidates.length === 1 ? (candidates[0] ?? null) : null, candidates };
}

/**
 * Treats a subfolder of an opened folder as a folder of its own: paths are relative to it, and
 * nothing outside it is listed or read.
 *
 * @param folder - The opened folder.
 * @param prefix - The subfolder's path in `folder`, such as `exp3` or `a/b`; `''` returns `folder`.
 * @returns The subfolder, with its own name and `folder`'s {@link LocalFolder.method}.
 * @throws {@link FileNotFoundError} if `prefix` has empty, `.` or `..` parts.
 */
export function subfolder(folder: LocalFolder, prefix: string): LocalFolder {
  if (prefix === '') return folder;
  const base = `${normalisePath(prefix)}/`;
  return {
    name: base.slice(0, -1).split('/').pop() ?? base,
    method: folder.method,
    async listFiles(signal) {
      const files = await folder.listFiles(signal);
      return files.filter((f) => f.path.startsWith(base)).map((f) => ({ path: f.path.slice(base.length), size: f.size }));
    },
    // async, so a bad path rejects rather than throws, as in every other LocalFolder.
    readFile: async (path, signal) => folder.readFile(base + normalisePath(path), signal),
    readRange: async (path, start, end, signal) => folder.readRange(base + normalisePath(path), start, end, signal),
  };
}

/**
 * Tells whether `showDirectoryPicker()` exists (Chrome and Edge, in a secure context).
 *
 * @param win - The window to check.
 * @returns `true` if the folder picker can be used.
 */
export function supportsDirectoryPicker(win: Window = window): boolean {
  return typeof (win as WindowWithPicker).showDirectoryPicker === 'function';
}

/**
 * Tells whether `<input webkitdirectory>` is supported (all four target browsers).
 *
 * @param doc - The document to check.
 * @returns `true` if a folder input can be used.
 */
export function supportsDirectoryInput(doc: Document = document): boolean {
  return 'webkitdirectory' in doc.createElement('input');
}

/**
 * Asks the user for a folder with `showDirectoryPicker()`, read-only.
 *
 * @remarks
 * Call it from a click handler: the browser requires a user gesture.
 *
 * @param win - The window whose picker to use.
 * @returns The chosen folder.
 * @throws `AbortError` (a `DOMException`) if the user cancels the picker.
 * @throws `Error` if the browser has no `showDirectoryPicker()`.
 */
export async function pickFolder(win: Window = window): Promise<LocalFolder> {
  return folderFromHandle(await pickDirectoryHandle(win));
}

/**
 * Asks the user to choose a folder, and returns its handle (U1 keeps it, to offer the folder again).
 *
 * *Split out of {@link pickFolder} by Claude (Opus 5.5, claude-opus-5-5) as B, 2026-12-23 (ticket U1).*
 *
 * @param win - The window (tests pass a fake).
 * @returns The chosen folder's handle.
 * @throws `AbortError` (a `DOMException`) if the user cancels the picker.
 * @throws `Error` if the browser has no `showDirectoryPicker()`.
 */
export async function pickDirectoryHandle(win: Window = window): Promise<FileSystemDirectoryHandle> {
  const picker = (win as WindowWithPicker).showDirectoryPicker;
  if (picker === undefined) {
    throw new Error('This browser has no showDirectoryPicker(); use the folder input or drag and drop');
  }
  return picker.call(win, { mode: 'read' });
}

/**
 * Wraps a directory handle, as `showDirectoryPicker()` returns.
 *
 * @param root - The folder's handle.
 * @returns The folder, with {@link LocalFolder.method} `directory-picker`.
 */
export function folderFromHandle(root: FileSystemDirectoryHandle): LocalFolder {
  return new FolderReader(root.name, 'directory-picker', {
    async list(signal) {
      const files: FileEntry[] = [];
      await walkHandle(root, '', files, signal);
      return files;
    },
    async file(path, signal) {
      const parts = path.split('/');
      let dir = root;
      try {
        for (const part of parts.slice(0, -1)) {
          dir = await abortable(dir.getDirectoryHandle(part), signal);
        }
        const handle = await abortable(dir.getFileHandle(parts[parts.length - 1] ?? ''), signal);
        return await abortable(handle.getFile(), signal);
      } catch (error) {
        throw asNotFound(error, path, signal);
      }
    },
  });
}

/**
 * Wraps the files of an `<input type="file" webkitdirectory>`.
 *
 * @remarks
 * Each `File`'s `webkitRelativePath` starts with the chosen folder's name, which is removed from the
 * paths.
 *
 * @param fileList - The input's `files`, or the same files as an array.
 * @returns The folder, with {@link LocalFolder.method} `directory-input`.
 * @throws `Error` if the list is empty: browsers give an empty list for an empty folder, and there is
 * then no folder name.
 */
export function folderFromFileList(fileList: FileList | readonly File[]): LocalFolder {
  const files = Array.from(fileList);
  const first = files[0];
  if (first === undefined) throw new Error('The chosen folder has no files');
  const rootName = relativePathOf(first).split('/')[0] ?? '';
  const byPath = new Map<string, File>();
  for (const file of files) {
    const full = relativePathOf(file);
    const path = full.startsWith(`${rootName}/`) ? full.slice(rootName.length + 1) : full;
    byPath.set(path, file);
  }
  return new FolderReader(rootName, 'directory-input', {
    list(signal) {
      signal?.throwIfAborted();
      return Promise.resolve([...byPath].map(([path, file]) => ({ path, size: file.size })));
    },
    file(path, signal) {
      signal?.throwIfAborted();
      const file = byPath.get(path);
      return file === undefined ? Promise.reject(new FileNotFoundError(path)) : Promise.resolve(file);
    },
  });
}

/**
 * Finds the folder dropped in a `drop` event.
 *
 * @remarks
 * Call it inside the event handler itself: a `DataTransfer`'s items are emptied once the handler
 * returns. The entry it keeps stays usable afterwards.
 *
 * @param dataTransfer - The drop event's `dataTransfer`.
 * @returns The first dropped folder, or `null` if the drop holds none.
 */
export function folderFromDrop(dataTransfer: DataTransfer): LocalFolder | null {
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry();
    if (entry?.isDirectory) return folderFromEntry(entry as FileSystemDirectoryEntry);
  }
  return null;
}

/**
 * Wraps a directory entry, as drag and drop gives. Exported for tests; the app uses
 * {@link folderFromDrop}.
 *
 * @param root - The dropped folder's entry.
 * @returns The folder, with {@link LocalFolder.method} `drop`.
 */
export function folderFromEntry(root: FileSystemDirectoryEntry): LocalFolder {
  return new FolderReader(root.name, 'drop', {
    async list(signal) {
      const files: FileEntry[] = [];
      await walkEntry(root, '', files, signal);
      return files;
    },
    async file(path, signal) {
      // One part at a time, as for handles: a nested path in one getFile() call is less widely tested.
      const parts = path.split('/');
      let dir = root;
      try {
        for (const part of parts.slice(0, -1)) {
          dir = (await abortable(
            new Promise<FileSystemEntry>((resolve, reject) => dir.getDirectory(part, {}, resolve, reject)),
            signal,
          )) as FileSystemDirectoryEntry;
        }
        const last = parts[parts.length - 1] ?? '';
        const entry = await abortable(
          new Promise<FileSystemEntry>((resolve, reject) => dir.getFile(last, {}, resolve, reject)),
          signal,
        );
        return await abortable(fileOfEntry(entry as FileSystemFileEntry), signal);
      } catch (error) {
        throw asNotFound(error, path, signal);
      }
    },
  });
}

/**
 * Settles like `promise`, unless `signal` aborts first.
 *
 * @remarks
 * The underlying work is not stopped (a `File.arrayBuffer()` read cannot be); its result is ignored.
 *
 * @param promise - The work to wait for.
 * @param signal - Rejects the returned promise with its reason when it aborts.
 * @returns `promise`'s value.
 */
export function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal === undefined) return promise;
  if (signal.aborted) return Promise.reject(signal.reason as Error);
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(signal.reason as Error);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.finally(() => signal.removeEventListener('abort', onAbort)).then(resolve, reject);
  });
}

// ---------------------------------------------------------------------------------------------------
// Internals

/** What each way of opening a folder must provide; {@link FolderReader} does the rest. */
interface Backend {
  /** Every file with its size, in any order. */
  list(signal?: AbortSignal): Promise<FileEntry[]>;
  /** The `File` at a normalised path; rejects with {@link FileNotFoundError} if there is none. */
  file(path: string, signal?: AbortSignal): Promise<File>;
}

/** The one implementation of {@link LocalFolder}, on top of a {@link Backend}. */
class FolderReader implements LocalFolder {
  constructor(
    readonly name: string,
    readonly method: OpenMethod,
    private readonly backend: Backend,
  ) {}

  async listFiles(signal?: AbortSignal): Promise<FileEntry[]> {
    signal?.throwIfAborted();
    const files = await this.backend.list(signal);
    signal?.throwIfAborted();
    return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  async readFile(path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    signal?.throwIfAborted();
    const file = await this.backend.file(normalisePath(path), signal);
    return readBytes(file, path, signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    signal?.throwIfAborted();
    const file = await this.backend.file(normalisePath(path), signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > file.size) {
      throw new RangeError(`Range [${start}, ${end}) is outside "${path}" (${file.size} bytes)`);
    }
    return readBytes(file.slice(start, end), path, signal);
  }
}

/**
 * Reads a file's (or a slice's) bytes, reporting a refusal as {@link asNotFound} does: a file that
 * changed after a folder input or a drop took its snapshot gives `NotReadableError`, which becomes
 * {@link FolderReadError}. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B (A's
 * review of #66, point 4).*
 *
 * @param blob - The file, or a slice of it.
 * @param path - The path that was asked for, for messages.
 * @param signal - Cancels the read.
 * @returns The bytes.
 */
async function readBytes(blob: Blob, path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  try {
    return await abortable(blob.arrayBuffer(), signal);
  } catch (error) {
    throw asNotFound(error, path, signal);
  }
}

/**
 * Checks a path and returns it in the one form used as a key.
 *
 * @param path - A path relative to the folder root.
 * @returns `a/b/c`, with no empty, `.` or `..` parts.
 * @throws {@link FileNotFoundError} for any other form, so a path can never leave the folder.
 */
function normalisePath(path: string): string {
  const parts = path.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) throw new FileNotFoundError(path);
  return parts.join('/');
}

/**
 * Turns the browsers' "not there" errors into {@link FileNotFoundError}, and any other refusal into
 * {@link FolderReadError}.
 *
 * @remarks
 * "Not there" is a `DOMException` named `NotFoundError`, or `TypeMismatchError` (a folder where a file
 * was asked for, or the reverse), or the `TypeError` thrown for a name the file system cannot hold.
 * Abort reasons and this module's own errors pass through unchanged; an `AbortError` while the call's
 * signal is not aborted is a refused read ({@link FolderReadError}), as Firefox gives for a file gone
 * since the folder was opened.
 *
 * @param error - What the browser threw.
 * @param path - The path that was asked for.
 * @param signal - The call's signal: its abort reason, whatever it is, passes through unchanged.
 * @returns The error to throw instead.
 */
function asNotFound(error: unknown, path: string, signal?: AbortSignal): unknown {
  // Fixed 2026-12-23 by A (E1): a caller's own abort reason (not a DOMException) was wrapped in a
  // FolderReadError for handles and dropped entries; source.test.ts found it.
  if (signal?.aborted && error === signal.reason) return error;
  if (error instanceof FileNotFoundError || error instanceof FolderReadError) return error;
  if (error instanceof DOMException) {
    // Firefox rejects the read of a file deleted or made unreadable since the folder was opened with an
    // AbortError ("The operation was aborted."), though nothing was cancelled. Only an abort of the
    // caller's own signal is a cancel. *Fixed 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5) as A
    // (R3), found by e2e/r3-errors.spec.ts in CI's Firefox.*
    if (error.name === 'AbortError') return signal?.aborted ? error : new FolderReadError(path, error);
    if (error.name === 'NotFoundError' || error.name === 'TypeMismatchError') return new FileNotFoundError(path);
  }
  if (error instanceof TypeError) return new FileNotFoundError(path);
  return new FolderReadError(path, error);
}

/** A file's path as the folder input gives it, or its bare name if it has none. */
function relativePathOf(file: File): string {
  return file.webkitRelativePath === '' ? file.name : file.webkitRelativePath;
}

/**
 * Appends every file below `dir` to `out`. `getFile()` gives the size without reading contents; the
 * calls for one folder's files, and its subfolders' walks, run together rather than one after another.
 */
async function walkHandle(
  dir: FileSystemDirectoryHandle,
  prefix: string,
  out: FileEntry[],
  signal?: AbortSignal,
): Promise<void> {
  const work: Promise<void>[] = [];
  for await (const handle of dir.values()) {
    signal?.throwIfAborted();
    const path = prefix + handle.name;
    if (handle.kind === 'directory') {
      work.push(walkHandle(handle, `${path}/`, out, signal));
    } else {
      work.push(abortable(handle.getFile(), signal).then((file) => void out.push({ path, size: file.size })));
    }
  }
  await Promise.all(work);
}

/**
 * Appends every file below `dir` to `out`. `readEntries()` returns entries in batches (100 at a time
 * in Chrome) and an empty batch when done, so it is called until then.
 */
async function walkEntry(
  dir: FileSystemDirectoryEntry,
  prefix: string,
  out: FileEntry[],
  signal?: AbortSignal,
): Promise<void> {
  const reader = dir.createReader();
  for (;;) {
    const batch = await abortable(
      new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject)),
      signal,
    );
    if (batch.length === 0) return;
    for (const entry of batch) {
      signal?.throwIfAborted();
      const path = prefix + entry.name;
      if (entry.isDirectory) {
        await walkEntry(entry as FileSystemDirectoryEntry, `${path}/`, out, signal);
      } else {
        const file = await abortable(fileOfEntry(entry as FileSystemFileEntry), signal);
        out.push({ path, size: file.size });
      }
    }
  }
}

/** The `File` behind a file entry (a reference; nothing is read). */
function fileOfEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise<File>((resolve, reject) => entry.file(resolve, reject));
}

/** `Window` with Chrome and Edge's `showDirectoryPicker()`, which TypeScript's DOM types lack. */
interface WindowWithPicker extends Window {
  showDirectoryPicker?: (options: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}
