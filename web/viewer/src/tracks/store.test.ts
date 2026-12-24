/**
 * Tests for finding a shape's track (ticket U4), on the fixture's 18 tracks: every shape against
 * `points/track.u32` and `points/frame.u16`.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPoints, readTrackColumns } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { readTrackIndex, tracksLayer } from './reader';
import { trackOfShape } from './store';

describe('trackOfShape', () => {
  it("finds every fixture shape's track and frame, and nothing outside the tracks", async () => {
    const source = await openFsBundle(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset'));
    const points = await readPoints(source);
    const records = await readTrackIndex(source, tracksLayer(points.manifest)!);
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
