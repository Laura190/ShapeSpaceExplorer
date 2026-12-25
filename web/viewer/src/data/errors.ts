/**
 * One wording for every problem reading a bundle (ticket R3), shared by the store and every view, so
 * a file that can no longer be read says the same thing in the Explorer, the Space Slicer, the Track
 * Viewer and the feature legend: which file, and what to do.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (ticket R3).
 */
import { BundleError } from './bundle';

/** What to do when a file of an open bundle can no longer be read. */
export const OPEN_AGAIN = 'Open the bundle folder again (with "Open bundle folder" or by dropping it on the page).';

/**
 * Words a bundle-reading problem for the person who opened the folder, or returns `null` if the error
 * is not one (a worker crash, a bug), so the caller can word it in its own way.
 *
 * @param error - What was thrown.
 * @returns The message, or `null`.
 */
export function describeReadError(error: unknown): string | null {
  // Damaged files (ChecksumError) and wrong manifests are BundleErrors, worded where they are thrown.
  if (error instanceof BundleError) return error.message;
  if (!(error instanceof Error)) return null;
  const path = 'path' in error && typeof error.path === 'string' ? error.path : null;
  if (error.name === 'FolderReadError') {
    return (
      `${path ?? 'A file'} can no longer be read: it was moved, deleted or changed after the folder was opened, ` +
      `or the browser no longer has permission to read it. ${OPEN_AGAIN}`
    );
  }
  if (error.name === 'NotFoundError') return `The bundle has no file ${path ?? error.message}.`;
  return null;
}

/**
 * {@link describeReadError}, or the error's own message for anything else.
 *
 * @param error - What was thrown.
 * @returns The message.
 */
export function errorMessage(error: unknown): string {
  return describeReadError(error) ?? (error instanceof Error ? error.message : String(error));
}
