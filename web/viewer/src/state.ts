/**
 * The viewer's shared state, as Preact signals (plan §3). V1 has one bundle and its points; the
 * linked views (U2-U6) add the selection here.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 * Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): opens any
 * of L1's folders through a DataSource; opening another bundle cancels the read in progress.
 */
import { signal } from '@preact/signals';
import { BundleError, readPoints, type Points } from './data/bundle';
import type { LocalFolder } from './data/local-folder';
import { openLocalBundle, type DataSource } from './data/source';

export type LoadState =
  | { kind: 'empty' }
  | { kind: 'loading'; folder: string }
  | { kind: 'ready'; folder: string; source: DataSource; points: Points; readMs: number }
  | { kind: 'error'; folder: string; message: string };

export const load = signal<LoadState>({ kind: 'empty' });

let current: AbortController | null = null;

/**
 * Opens the bundle in a folder the user chose (folder picker, folder input or drop), and reads its
 * points. A read still running for a folder opened earlier is cancelled.
 *
 * @param folder - The opened folder.
 */
export async function openFolder(folder: LocalFolder): Promise<void> {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  const { signal } = controller;
  load.value = { kind: 'loading', folder: folder.name };
  const started = performance.now();
  try {
    const source = await openLocalBundle(folder, signal);
    const points = await readPoints(source, signal);
    if (signal.aborted) return;
    load.value = { kind: 'ready', folder: folder.name, source, points, readMs: performance.now() - started };
  } catch (error) {
    if (signal.aborted) return;
    load.value = { kind: 'error', folder: folder.name, message: describeError(error) };
  }
}

/** Shows a problem to the person who opened the folder: bundle problems as worded, others with their cause. */
export function describeError(error: unknown): string {
  if (error instanceof BundleError) return error.message;
  if (error instanceof Error) {
    if (error.name === 'NotFoundError') return `The bundle is missing a file: ${error.message}.`;
    if (error.name === 'FolderReadError') {
      return `${error.message}. If the folder was moved or changed, open it again.`;
    }
    return `Could not read the bundle: ${error.message}`;
  }
  return `Could not read the bundle: ${String(error)}`;
}
