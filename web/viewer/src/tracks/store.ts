/**
 * The Track Viewer's share of the store (ticket U4): the open bundle's track index, read once and
 * only when needed, and opening a track from another view.
 *
 * - {@link ensureTrackIndex} reads `tracks/index.json` the first time the Track Viewer is shown, or
 *   the Explorer has one shape selected. A new bundle starts again.
 * - {@link trackOfShape} finds a shape's track and frame from the index (each track's shapes are a
 *   contiguous range, BUNDLE_FORMAT §7.1), so no extra file is read.
 * - {@link openTrack} shows a track at a frame in the Track Viewer: the view settings (hash `trk`).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { signal } from '@preact/signals';
import { describeError, ready, updateSettings, type LoadState } from '../store/store';
import { readTrackIndex, TrackBlocks, tracksLayer, type TrackRecord } from './reader';

/** An opened bundle. */
type Opened = Extract<LoadState, { kind: 'ready' }>;

/**
 * The open bundle's tracks: loading, ready (with the block reader), or failed. `of` is the opened
 * bundle itself, not its dataset key: reopening the same dataset (a re-picked folder, a re-run
 * converter) gives a new source, so the index and blocks are read again (A's point 2 on #112).
 */
export type TrackIndexState =
  | { kind: 'loading'; of: Opened }
  | { kind: 'ready'; of: Opened; records: TrackRecord[]; byFirstShape: TrackRecord[]; blocks: TrackBlocks }
  | { kind: 'error'; of: Opened; message: string };

/** The track index of the open bundle, or `null` before it is asked for. */
export const trackIndex = signal<TrackIndexState | null>(null);

/**
 * Starts reading the open bundle's track index, unless it is read or being read.
 * Does nothing without a bundle or a tracks layer.
 */
export function ensureTrackIndex(): void {
  const b = ready.value;
  if (b === null) return;
  const current = trackIndex.value;
  if (current !== null && current.of === b && current.kind !== 'error') return;
  let layer;
  try {
    layer = tracksLayer(b.points.manifest);
  } catch (error) {
    trackIndex.value = { kind: 'error', of: b, message: describeError(error) };
    return;
  }
  if (layer === null) return;
  trackIndex.value = { kind: 'loading', of: b };
  readTrackIndex(b.source, layer, b.points.n).then(
    (records) => {
      if (ready.peek() !== b) return; // another bundle was opened meanwhile
      const byFirstShape = [...records].sort((p, q) => p.first_shape - q.first_shape);
      trackIndex.value = { kind: 'ready', of: b, records, byFirstShape, blocks: new TrackBlocks(b.source, layer) };
    },
    (error: unknown) => {
      if (ready.peek() === b) trackIndex.value = { kind: 'error', of: b, message: describeError(error) };
    },
  );
}

/**
 * A shape's track and its frame in it.
 *
 * @param byFirstShape - The records, sorted by `first_shape`.
 * @param shape - The shape, 0-based.
 * @returns The track and frame (0-based), or `null` if no track holds the shape.
 */
export function trackOfShape(byFirstShape: readonly TrackRecord[], shape: number): { record: TrackRecord; frame: number } | null {
  let lo = 0;
  let hi = byFirstShape.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = byFirstShape[mid];
    if (shape < r.first_shape) hi = mid - 1;
    else if (shape >= r.first_shape + r.n_frames) lo = mid + 1;
    else return { record: r, frame: shape - r.first_shape };
  }
  return null;
}

/**
 * Shows a track in the Track Viewer.
 *
 * @param track - The track id.
 * @param frame - The frame, 0-based.
 * @param switchTab - Also switch to the Track Viewer tab (from the Explorer).
 */
export function openTrack(track: number, frame: number, switchTab = false): void {
  updateSettings((s) => ({ ...s, ...(switchTab ? { tab: 'tracks' as const } : {}), tracks: { track, frame } }));
}
