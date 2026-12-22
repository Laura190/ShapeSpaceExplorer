// Unit tests for the V1 bundle reader, on bundles from the shared generator.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
import { openAsBlob } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestBundle, type TestBundleOptions } from '../../scripts/make-test-bundle.mjs';
import {
  BundleError, filesFromDirectoryInput, normalisePositions, readPoints, stackColours, type BundleFiles,
} from './bundle';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sse-v1-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Writes a test bundle and returns it as the path map the folder picker gives. */
async function bundle(options: TestBundleOptions = {}): Promise<BundleFiles> {
  const manifest = await makeTestBundle(dir, { force: true, ...options });
  const paths = ['manifest.json', ...Object.values(manifest.layers.points.files).map((f) => f.path)];
  const map = new Map<string, Blob>();
  for (const p of paths) map.set(p, await openAsBlob(join(dir, p)));
  return map;
}

describe('readPoints', () => {
  it('reads score and stack as stored', async () => {
    const pts = await readPoints(await bundle({ points: 60, stacks: 4 }));
    expect([pts.n, pts.dims]).toEqual([60, 5]);
    const raw = await readFile(join(dir, 'points/score.f64'));
    expect(Array.from(pts.score)).toEqual(Array.from(new Float64Array(raw.buffer, raw.byteOffset, 300)));
    expect(new Set(pts.stack)).toEqual(new Set([1, 2, 3, 4]));
    expect(pts.manifest.dataset.id).toBe('synthetic-test-60');
  });

  it('refuses a newer format version with a message saying what to do', async () => {
    await expect(readPoints(await bundle({ broken: 'version' }))).rejects.toThrow(
      /format version 2, but this viewer reads version 1\. Open it with a newer version/,
    );
  });

  it('refuses a file whose size does not match the manifest', async () => {
    await expect(readPoints(await bundle({ broken: 'bytes' }))).rejects.toThrow(/points\/score\.f64 should be 2000 bytes/);
    const files = new Map(await bundle());
    files.set('points/stack.u16', new Blob([new Uint8Array(10)]));
    await expect(readPoints(files)).rejects.toThrow(/stack\.u16 is 10 bytes but the manifest says 100/);
  });

  it('explains a missing manifest, a missing file and a foreign manifest', async () => {
    const files = new Map(await bundle());
    files.delete('points/stack.u16');
    await expect(readPoints(files)).rejects.toThrow(/no file points\/stack\.u16/);
    await expect(readPoints(new Map())).rejects.toThrow(/no manifest\.json/);
    const foreign = new Map([['manifest.json', new Blob(['{"format": "other"}'])]]);
    await expect(readPoints(foreign)).rejects.toBeInstanceOf(BundleError);
  });

  it('ignores manifest keys and layers it does not know (BUNDLE_FORMAT §10)', async () => {
    await makeTestBundle(dir, { shapes: true, points: 40, chunkSize: 16 });
    const m = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as Record<string, unknown>;
    m.future_key = { anything: true };
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(m));
    const map = new Map<string, Blob>();
    for (const p of ['manifest.json', 'points/score.f64', 'points/stack.u16']) map.set(p, await openAsBlob(join(dir, p)));
    await expect(readPoints(map)).resolves.toMatchObject({ n: 40 });
  });
});

describe('filesFromDirectoryInput', () => {
  const file = (rel: string) => Object.assign(new File(['x'], rel.split('/').pop()!), { webkitRelativePath: rel });

  it('drops the chosen folder name', () => {
    const map = filesFromDirectoryInput([file('exp3/manifest.json'), file('exp3/points/score.f64')]);
    expect([...map.keys()].sort()).toEqual(['manifest.json', 'points/score.f64']);
  });

  it('finds the bundle when its parent folder was chosen', () => {
    const map = filesFromDirectoryInput([
      file('bundles/exp3/manifest.json'), file('bundles/exp3/points/score.f64'), file('bundles/notes.txt'),
    ]);
    expect([...map.keys()].sort()).toEqual(['manifest.json', 'points/score.f64']);
  });
});

describe('normalisePositions and stackColours', () => {
  it('maps the longer axis to [-1, 1] and keeps the aspect ratio', () => {
    // Two dims: x spans 0..4e-6, y spans 0..1e-6 (tiny values, as in real scores).
    const score = Float64Array.from([0, 0, 4e-6, 1e-6, 2e-6, 0.5e-6]);
    const { x, y } = normalisePositions(score, 3, 2);
    expect(Array.from(x)).toEqual([-1, 1, 0]);
    expect(Array.from(y).map((v) => +v.toFixed(6))).toEqual([-0.25, 0.25, 0]);
  });

  it('gives each stack a hex colour and each point its stack index', () => {
    const { category, colours, labels } = stackColours(Uint16Array.from([7, 3, 7, 114]));
    expect(labels).toEqual([3, 7, 114]);
    expect(Array.from(category)).toEqual([1, 0, 1, 2]);
    expect(colours.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    expect(new Set(colours).size).toBe(3);
  });
});
