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
  const picker = (win as WindowWithPicker).showDirectoryPicker;
  if (picker === undefined) {
    throw new Error('This browser has no showDirectoryPicker(); use the folder input or drag and drop');
  }
  const handle = await picker.call(win, { mode: 'read' });
  return folderFromHandle(handle);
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
        throw asNotFound(error, path);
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
      try {
        const entry = await abortable(
          new Promise<FileSystemEntry>((resolve, reject) => root.getFile(path, {}, resolve, reject)),
          signal,
        );
        return await abortable(fileOfEntry(entry as FileSystemFileEntry), signal);
      } catch (error) {
        throw asNotFound(error, path);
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
    return abortable(file.arrayBuffer(), signal);
  }

  async readRange(path: string, start: number, end: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    signal?.throwIfAborted();
    const file = await this.backend.file(normalisePath(path), signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > file.size) {
      throw new RangeError(`Range [${start}, ${end}) is outside "${path}" (${file.size} bytes)`);
    }
    return abortable(file.slice(start, end).arrayBuffer(), signal);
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
 * Turns the browsers' "not there" errors into {@link FileNotFoundError}.
 *
 * @remarks
 * `NotFoundError`, `TypeMismatchError` (a folder where a file was asked for) and the names Firefox
 * and Safari use for the same thing are all `DOMException`s. Abort reasons pass through unchanged.
 *
 * @param error - What the browser threw.
 * @param path - The path that was asked for.
 * @returns The error to throw instead.
 */
function asNotFound(error: unknown, path: string): unknown {
  if (error instanceof DOMException && error.name === 'AbortError') return error;
  if (error instanceof DOMException || error instanceof TypeError) return new FileNotFoundError(path);
  return error;
}

/** A file's path as the folder input gives it, or its bare name if it has none. */
function relativePathOf(file: File): string {
  return file.webkitRelativePath === '' ? file.name : file.webkitRelativePath;
}

/** Appends every file below `dir` to `out`. `getFile()` gives the size without reading contents. */
async function walkHandle(
  dir: FileSystemDirectoryHandle,
  prefix: string,
  out: FileEntry[],
  signal?: AbortSignal,
): Promise<void> {
  for await (const handle of dir.values()) {
    signal?.throwIfAborted();
    const path = prefix + handle.name;
    if (handle.kind === 'directory') {
      await walkHandle(handle, `${path}/`, out, signal);
    } else {
      const file = await abortable((handle).getFile(), signal);
      out.push({ path, size: file.size });
    }
  }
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
