/**
 * Tests for finding a shape's track (ticket U4), on the fixture's 18 tracks: every shape against
 * `points/track.u32` and `points/frame.u16`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readPoints, readTrackColumns } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readTrackIndex, tracksLayer } from './reader';
import { bundle } from '../store/store';
import { ensureTrackIndex, trackIndex, trackOfShape } from './store';

describe('trackOfShape', () => {
  it("finds every fixture shape's track and frame, and nothing outside the tracks", async () => {
    const source = await openFsBundle(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset'));
    const points = await readPoints(source);
    const records = await readTrackIndex(source, tracksLayer(points.manifest)!, points.n);
    const byFirstShape = [...records].sort((p, q) => p.first_shape - q.first_shape);
    const columns = (await readTrackColumns(source, points.manifest))!;
    for (let shape = 0; shape < points.n; shape++) {
      const found = trackOfShape(byFirstShape, shape)!;
      expect([found.record.id, found.frame], `shape ${shape}`).toEqual([columns.track[shape], columns.frame[shape]]);
    }
    expect(trackOfShape(byFirstShape, points.n)).toBeNull();
    expect(trackOfShape([], 0)).toBeNull();
  });
});

describe('ensureTrackIndex', () => {
  it("reads the index again when the same dataset is opened again (A's point 2 on #112)", async () => {
    const dir = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset');
    const open = async () => {
      const source = await openFsBundle(dir);
      const points = await readPoints(source);
      return { kind: 'ready' as const, folder: 'exp1-subset', source, points, readMs: 0, key: 'same', features: [], featureItems: [], columns: new Map(), bundleGroups: null };
    };
    const first = await open();
    bundle.value = first;
    ensureTrackIndex();
    await vi.waitFor(() => expect(trackIndex.value?.kind).toBe('ready'), { timeout: 10_000 });
    const firstIndex = trackIndex.value;
    ensureTrackIndex(); // read already: nothing to do
    expect(trackIndex.value).toBe(firstIndex);

    const second = await open(); // same key, new source
    bundle.value = second;
    ensureTrackIndex();
    expect(trackIndex.value).toMatchObject({ kind: 'loading', of: second });
    await vi.waitFor(() => expect(trackIndex.value?.kind).toBe('ready'), { timeout: 10_000 });
    const index = trackIndex.value!;
    expect(index.of).toBe(second);
    expect(index.kind === 'ready' && firstIndex?.kind === 'ready' && index.blocks !== firstIndex.blocks).toBe(true);
    bundle.value = { kind: 'empty' };
  });
});
