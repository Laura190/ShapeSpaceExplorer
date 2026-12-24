/**
 * The Explorer's "Open its track" (ticket U4): when exactly one shape is selected (a click on a point),
 * a button that shows its track in the Track Viewer, at that shape's frame. The track index is read the
 * first time one shape is selected; nothing is shown for bundles without tracks.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { useEffect } from 'preact/hooks';
import { ready, selectedVisible } from '../store/store';
import { ensureTrackIndex, openTrack, trackIndex, trackOfShape } from '../tracks/store';

export function OpenTrackButton() {
  const b = ready.value;
  const selected = selectedVisible.value;
  const one = selected.length === 1 ? selected[0] : null;
  const hasTracks = b !== null && b.points.manifest.layers.tracks !== undefined;
  useEffect(() => {
    if (one !== null && hasTracks) ensureTrackIndex();
  }, [one, hasTracks]);
  if (one === null || !hasTracks) return null;
  const index = trackIndex.value;
  const found = index?.kind === 'ready' && index.key === b.key ? trackOfShape(index.byFirstShape, one) : null;
  if (found === null) return null;
  const { record, frame } = found;
  return (
    <button type="button" onClick={() => openTrack(record.id, frame, true)} title={`Shape ${one + 1}: frame ${frame + 1} of ${record.n_frames}`}>
      Open its track (stack {record.stack}, cell {record.cells.join('+')}, frame {frame + 1})
    </button>
  );
}
