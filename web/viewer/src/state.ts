/**
 * The viewer's shared state, as Preact signals (plan §3). V1 has one bundle and its points; the
 * linked views (U2-U6) add the selection here.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 */
import { signal } from '@preact/signals';
import { BundleError, filesFromDirectoryInput, readPoints, type Points } from './data/bundle';

export type LoadState =
  | { kind: 'empty' }
  | { kind: 'loading'; folder: string }
  | { kind: 'ready'; folder: string; points: Points; readMs: number }
  | { kind: 'error'; folder: string; message: string };

export const load = signal<LoadState>({ kind: 'empty' });

/** Opens the files chosen with the folder input. */
export async function openFolder(files: FileList | null): Promise<void> {
  if (files === null || files.length === 0) return;
  const folder = files[0].webkitRelativePath.split('/')[0] || 'the chosen folder';
  load.value = { kind: 'loading', folder };
  const started = performance.now();
  try {
    const points = await readPoints(filesFromDirectoryInput(files));
    load.value = { kind: 'ready', folder, points, readMs: performance.now() - started };
  } catch (error) {
    const message = error instanceof BundleError ? error.message : `Could not read the bundle: ${String(error)}`;
    load.value = { kind: 'error', folder, message };
  }
}
