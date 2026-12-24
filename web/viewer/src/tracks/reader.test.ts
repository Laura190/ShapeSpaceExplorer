/**
 * Tests for the tracks reader (ticket U4).
 *
 * - **Fixture (CI):** all 18 tracks of `fixtures/exp1-subset` read and checked against §7 (closed
 *   contours traced pixel by pixel, the shape ranges, `points/track.u32` and `points/frame.u16`).
 *   Track 89 (golden entry 90) has its centres of mass, point counts and first contour checked against
 *   `golden_exp1.tracks.json.gz` (the golden file's `tracks` section, copied whole).
 * - **Real bundle:** the golden file's three tracks ("the same 3 tracks as F5"), skipped without
 *   the example data.
 * - The block cache: one read per block, the last two kept, failures not kept.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readPoints, readTrackColumns, BundleError } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import type { DataSource } from '../data/source';
import { frameContour, readTrackIndex, TrackBlocks, trackLabel, tracksLayer, viewTrack, type TrackData, type TrackRecord } from './reader';

const FIXTURES = join(import.meta.dirname, '..', '..', '..', 'fixtures');
const SUBSET = join(FIXTURES, 'exp1-subset');

interface GoldenTrack {
  entry_index: number;
  stack_number: number;
  cell_number: number | number[];
  n_frames: number;
  points_per_frame: number[];
  com_x: number[];
  com_y: number[];
  first_frame_contour: [number, number][];
}
const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURES, 'golden-exp1', 'golden_exp1.tracks.json.gz'))).toString('utf8')) as { index_base: number; tracks: { tracks: GoldenTrack[] } };

/** Opens a bundle and reads its whole tracks layer. */
async function openTracks(dir: string) {
  const source = await openFsBundle(dir);
  const points = await readPoints(source);
  const layer = tracksLayer(points.manifest)!;
  const index = await readTrackIndex(source, layer, points.n);
  return { source, points, layer, index, blocks: new TrackBlocks(source, layer) };
}

/** Checks one track against the golden file: every centre of mass (as f32), point count and the first contour. */
function expectGolden(t: TrackData, g: GoldenTrack): void {
  expect(t.record.id + golden.index_base).toBe(g.entry_index);
  expect(t.record.stack).toBe(g.stack_number);
  expect(t.record.cells).toEqual([g.cell_number].flat());
  expect(t.record.n_frames).toBe(g.n_frames);
  expect(Array.from(t.counts)).toEqual(g.points_per_frame);
  for (let f = 0; f < g.n_frames; f++) {
    expect(t.com[2 * f], `x, frame ${f}`).toBe(Math.fround(g.com_x[f]));
    expect(t.com[2 * f + 1], `y, frame ${f}`).toBe(Math.fround(g.com_y[f]));
  }
  expect(Array.from(frameContour(t, 0))).toEqual(g.first_frame_contour.flat());
}

describe('the fixture: all 18 tracks', () => {
  it('reads every track, each one as §7 lays it out', async () => {
    const { points, index, blocks, source } = await openTracks(SUBSET);
    expect(index).toHaveLength(points.manifest.counts.tracks);
    expect(index).toHaveLength(18);
    const columns = (await readTrackColumns(source, points.manifest))!;
    let shapes = 0;
    for (const r of index) {
      const t = await blocks.track(r);
      expect(t.counts).toHaveLength(r.n_frames);
      for (let f = 0; f < r.n_frames; f++) {
        // The track's shapes, in frame order, with its stack.
        const shape = r.first_shape + f;
        expect([columns.track[shape], columns.frame[shape], points.stack[shape]]).toEqual([r.id, f, r.stack]);
        // Closed, traced pixel by pixel, in the image's range.
        const c = frameContour(t, f);
        expect(c.length).toBe(2 * t.counts[f]);
        expect([c[0], c[1]], `track ${r.id} frame ${f} is closed`).toEqual([c[c.length - 2], c[c.length - 1]]);
        for (let k = 2; k < c.length; k += 2) {
          expect(Math.abs(c[k] - c[k - 2]) <= 1 && Math.abs(c[k + 1] - c[k - 1]) <= 1).toBe(true);
        }
        expect(Math.min(...c)).toBeGreaterThanOrEqual(1);
        // A centre of mass inside the contour's box.
        const xs = c.filter((_, k) => k % 2 === 0);
        const ys = c.filter((_, k) => k % 2 === 1);
        expect(t.com[2 * f]).toBeGreaterThanOrEqual(Math.min(...xs));
        expect(t.com[2 * f]).toBeLessThanOrEqual(Math.max(...xs));
        expect(t.com[2 * f + 1]).toBeGreaterThanOrEqual(Math.min(...ys));
        expect(t.com[2 * f + 1]).toBeLessThanOrEqual(Math.max(...ys));
      }
      shapes += r.n_frames;
    }
    expect(shapes).toBe(points.n);
  });

  it('track 89 (golden entry 90) has the golden centres of mass, point counts and first contour', async () => {
    const { index, blocks } = await openTracks(SUBSET);
    const g = golden.tracks.tracks.find((t) => t.entry_index === 90)!;
    expectGolden(await blocks.track(index.find((r) => r.id === 89)!), g);
  });

  it('labels a track by its stack as in the files, its cells, and its entry', async () => {
    const { index } = await openTracks(SUBSET);
    expect(trackLabel(index.find((r) => r.id === 49)!)).toBe('Stack 28, cell 6+7 (entry 50)');
  });
});

const DATA = process.env.SSE_EXAMPLE_DATA ?? '/home/camdu/Documents/sse_example_data';
const EXP1 = join(DATA, 'bundles', 'exp1');

describe.skipIf(!existsSync(join(EXP1, 'manifest.json')))('Experiment 1: the golden file\'s three tracks (real bundle)', () => {
  it('reads tracks 0, 89 and 185 with the golden centres of mass', async () => {
    const { index, blocks, layer } = await openTracks(EXP1);
    expect(index).toHaveLength(169);
    for (const g of golden.tracks.tracks) {
      const r = index.find((t) => t.id === g.entry_index - golden.index_base);
      expect(r, `entry ${g.entry_index}`).toBeDefined();
      expectGolden(await blocks.track(r!), g);
    }
    expect(blocks.held.length).toBeLessThanOrEqual(Math.min(2, layer.blocks.length));
  });
});

// ---------------------------------------------------------------------------------------------
// The block cache and bad data

/** A source with one-track blocks, counting reads. */
function fakeSource(blocks: ArrayBuffer[], fail: Set<number> = new Set()): DataSource & { reads: string[] } {
  const reads: string[] = [];
  return {
    name: 'fake',
    kind: 'fs',
    reads,
    size: (path) => Promise.resolve(blocks[Number(/\d+/.exec(path)![0])].byteLength),
    readFile: (path) => {
      reads.push(path);
      const k = Number(/\d+/.exec(path)![0]);
      if (fail.has(k)) {
        fail.delete(k);
        return Promise.reject(new Error('read failed'));
      }
      return Promise.resolve(blocks[k]);
    },
    readRange: () => Promise.reject(new Error('not used')),
  };
}

/** A one-frame track of a closed 3-point contour, as §7.2 lays it out (24 bytes). */
function oneFrame(x: number): ArrayBuffer {
  const b = new ArrayBuffer(24);
  new Float32Array(b, 0, 2).set([x, 2]);
  new Uint16Array(b, 8, 1).set([3]);
  new Int16Array(b, 10, 6).set([x, 1, x + 1, 2, x, 1]);
  return b;
}
const recordFor = (k: number): TrackRecord => ({ id: k, stack: 1, cells: [k], first_shape: k, n_frames: 1, raw: { block: k, offset: 0, bytes: 24 } });

describe('TrackBlocks', () => {
  it('reads a block once, keeps the last two, and retries a failed read', async () => {
    const data = [oneFrame(10), oneFrame(20), oneFrame(30)];
    const source = fakeSource(data, new Set([2]));
    const blocks = new TrackBlocks(source, { index: { path: 'tracks/index.json', bytes: 0 }, blocks: data.map((d, k) => ({ path: `tracks/raw-000${k}.bin`, bytes: d.byteLength })) });
    expect((await blocks.track(recordFor(0))).com[0]).toBe(10);
    await blocks.track(recordFor(0));
    expect(source.reads).toEqual(['tracks/raw-0000.bin']);
    await blocks.track(recordFor(1));
    await expect(blocks.track(recordFor(2))).rejects.toThrow('read failed');
    expect(blocks.held).toEqual([0, 1]);
    expect(Array.from(frameContour(await blocks.track(recordFor(2)), 0))).toEqual([30, 1, 31, 2, 30, 1]);
    expect(blocks.held).toEqual([1, 2]);
    await blocks.track(recordFor(0));
    expect(source.reads.filter((p) => p.endsWith('0.bin'))).toHaveLength(2); // dropped, read again
  });

  it("doesn't fail one track when another track's wait on the same block is cancelled (A's point 1 on #112)", async () => {
    // A source that honours its signal and answers after 20 ms, as a slow disk would.
    const data = [oneFrame(10)];
    const reads: (AbortSignal | undefined)[] = [];
    const source: DataSource = {
      ...fakeSource(data),
      readFile: (_path, signal) => {
        reads.push(signal);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve(data[0]), 20);
          signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('This operation was aborted', 'AbortError'));
          });
        });
      },
    };
    const blocks = new TrackBlocks(source, { index: { path: 'tracks/index.json', bytes: 0 }, blocks: [{ path: 'tracks/raw-0000.bin', bytes: 24 }] });
    const a = new AbortController();
    const b = new AbortController();
    const first = blocks.track(recordFor(0), a.signal);
    const second = blocks.track({ ...recordFor(0), id: 1 }, b.signal);
    a.abort();
    await expect(first).rejects.toThrow('aborted');
    expect((await second).com[0]).toBe(10);
    expect(reads).toEqual([undefined]); // one read, tied to no caller
    expect(blocks.held).toEqual([0]); // and kept
    await expect(blocks.track(recordFor(0), AbortSignal.abort())).rejects.toThrow();
  });

  it('refuses a record whose length does not match its point counts', () => {
    expect(() => viewTrack(oneFrame(1), { ...recordFor(0), raw: { block: 0, offset: 0, bytes: 20 } })).toThrow(BundleError);
    const longer = new ArrayBuffer(32);
    new Uint8Array(longer).set(new Uint8Array(oneFrame(1)));
    expect(() => viewTrack(longer, { ...recordFor(0), raw: { block: 0, offset: 0, bytes: 32 } })).toThrow(/padding/);
  });
});

describe('readTrackIndex', () => {
  /** Reads an index of the given records over one 64-byte block. */
  function readIndex(records: TrackRecord[], shapes: number) {
    const bytes = new TextEncoder().encode(JSON.stringify({ tracks: records })).buffer;
    const source: DataSource = { ...fakeSource([]), readFile: () => Promise.resolve(bytes) };
    return readTrackIndex(source, { index: { path: 'tracks/index.json', bytes: bytes.byteLength }, blocks: [{ path: 'tracks/raw-0000.bin', bytes: 64 }] }, shapes);
  }
  const at = (id: number, first_shape: number, n_frames: number): TrackRecord => ({ id, stack: 1, cells: [id], first_shape, n_frames, raw: { block: 0, offset: 0, bytes: 12 * n_frames } });

  it("checks each track's shapes are in the bundle and no two tracks share one (A's point 3 on #112)", async () => {
    expect(await readIndex([at(0, 3, 2), at(1, 0, 3)], 5)).toHaveLength(2); // 3-4 and 0-2: fine, in any order
    await expect(readIndex([at(0, 3, 2), at(1, 0, 3)], 4)).rejects.toThrow(/go past the bundle's 4/);
    await expect(readIndex([at(0, 2, 2), at(1, 0, 3)], 5)).rejects.toThrow(/tracks 1 and 0 share shapes from 2/);
    await expect(readIndex([at(0, 2, 2), at(1, 0, 3)], 5)).rejects.toBeInstanceOf(BundleError);
  });
});
