/**
 * Recently opened folders (ticket U1, store design note §5), in Chrome and Edge.
 *
 * - A folder opened with the folder picker gives a `FileSystemDirectoryHandle`, which can be stored in
 *   IndexedDB and opened again in a later session. The browser asks the user's permission again each
 *   session (`requestPermission`, which must run inside a click).
 * - Kept: at most {@link MAX_RECENT}, newest first, keyed by the {@link datasetKey}. Two copies of one
 *   bundle in different folders therefore share one entry, and the newest wins (A's review, point f).
 * - Stored with each: the title, the shape count and the time, to show in the list. They stay on the
 *   user's machine and are never put in a URL.
 * - Firefox and Safari open folders through the folder input or a drop, which give no handle, so they
 *   have no list.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */

/** Most folders kept. */
export const MAX_RECENT = 5;

/** One recently opened folder. */
export interface RecentFolder {
  /** The dataset key: one entry per dataset. */
  key: string;
  handle: FileSystemDirectoryHandle;
  /** `manifest.dataset.title`. */
  title: string;
  shapes: number;
  /** When it was opened, in ms since the epoch. */
  openedAt: number;
}

/** Where the list is kept: IndexedDB in the app, memory in tests. */
export interface RecentStore {
  /** Every entry, in no particular order. */
  all(): Promise<RecentFolder[]>;
  put(entry: RecentFolder): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * The list, newest first.
 *
 * @param store - Where it is kept.
 * @returns At most {@link MAX_RECENT} entries.
 */
export async function listRecent(store: RecentStore): Promise<RecentFolder[]> {
  return (await store.all()).sort((a, b) => b.openedAt - a.openedAt).slice(0, MAX_RECENT);
}

/**
 * Records an opened folder, and forgets the oldest beyond {@link MAX_RECENT}.
 *
 * @param store - Where it is kept.
 * @param entry - The folder (replaces an entry with the same key).
 */
export async function rememberFolder(store: RecentStore, entry: RecentFolder): Promise<void> {
  await store.put(entry);
  const all = (await store.all()).sort((a, b) => b.openedAt - a.openedAt);
  for (const old of all.slice(MAX_RECENT)) await store.remove(old.key);
}

/** Why a recent folder could not be opened. */
export type ReopenProblem = 'denied' | 'gone';

/**
 * Asks for permission to read a stored folder again. Call it inside the click.
 *
 * @param handle - The stored handle.
 * @returns `null` when it can be read, else why not.
 */
export async function requestRead(handle: FileSystemDirectoryHandle): Promise<ReopenProblem | null> {
  const withPermission = handle as FileSystemDirectoryHandle & {
    queryPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
    requestPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
  };
  try {
    let state = (await withPermission.queryPermission?.({ mode: 'read' })) ?? 'granted';
    if (state !== 'granted') state = (await withPermission.requestPermission?.({ mode: 'read' })) ?? 'denied';
    if (state !== 'granted') return 'denied';
    // A folder that was moved or deleted still has a handle; listing it fails.
    await handle.values().next();
    return null;
  } catch (error) {
    return error instanceof DOMException && error.name === 'NotFoundError' ? 'gone' : 'denied';
  }
}

/** A {@link RecentStore} in memory, for tests. */
export class MemoryRecentStore implements RecentStore {
  private readonly entries = new Map<string, RecentFolder>();

  all(): Promise<RecentFolder[]> {
    return Promise.resolve([...this.entries.values()]);
  }

  put(entry: RecentFolder): Promise<void> {
    this.entries.set(entry.key, entry);
    return Promise.resolve();
  }

  remove(key: string): Promise<void> {
    this.entries.delete(key);
    return Promise.resolve();
  }
}

/** The IndexedDB database and object store. */
const DB = { name: 'sse-viewer', version: 1, store: 'recent' };

/**
 * The {@link RecentStore} in IndexedDB, or `null` where IndexedDB cannot be opened (no secure context,
 * private browsing that refuses it).
 *
 * @param factory - `indexedDB`; tests pass another.
 * @returns The store, or `null`.
 */
export async function openRecentStore(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<RecentStore | null> {
  if (factory === undefined) return null;
  let db: IDBDatabase;
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB.name, DB.version);
      request.onupgradeneeded = () => request.result.createObjectStore(DB.store, { keyPath: 'key' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    });
  } catch {
    return null;
  }
  const run = <T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const request = act(db.transaction(DB.store, mode).objectStore(DB.store));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    });
  return {
    all: () => run<RecentFolder[]>('readonly', (s) => s.getAll() as IDBRequest<RecentFolder[]>),
    put: async (entry) => void (await run('readwrite', (s) => s.put(entry))),
    remove: async (key) => void (await run('readwrite', (s) => s.delete(key))),
  };
}
