// Unit tests for the V1 bundle reader, on bundles from the shared generator.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
// Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): reads
// through FsSource; the same reads on every source are in source.test.ts.
// Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as B: a rewritten manifest is
// read through a newly opened source, since a source keeps the sizes it measured.
import { mkdtemp, readFile, rm, truncate, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestBundle, type TestBundleOptions } from '../../scripts/make-test-bundle.mjs';
import { BundleError, normalisePositions, parseManifest, readPoints, stackColours } from './bundle';
import { FsSource, openFsBundle } from './fs-source.node';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sse-v1-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Writes a test bundle and opens it. */
async function bundle(options: TestBundleOptions = {}): Promise<FsSource> {
  await makeTestBundle(dir, { force: true, ...options });
  return openFsBundle(dir);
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

  it('refuses an older format version, naming both (R3)', () => {
    const text = JSON.stringify({ format: 'sse-bundle', format_version: 0, layers: {} });
    expect(() => parseManifest(text)).toThrow(/format version 0, but this viewer reads version 1\. Convert the analysis again/);
  });

  it('refuses a file whose size does not match the manifest', async () => {
    await expect(readPoints(await bundle({ broken: 'bytes' }))).rejects.toThrow(/points\/score\.f64 should be 2000 bytes/);
    const source = await bundle();
    await truncate(join(dir, 'points/stack.u16'), 10);
    await expect(readPoints(source)).rejects.toThrow(/stack\.u16 is 10 bytes but the manifest says 100/);
  });

  it('explains a missing manifest, a missing file and a foreign manifest', async () => {
    const source = await bundle();
    await unlink(join(dir, 'points/stack.u16'));
    await expect(readPoints(source)).rejects.toThrow(/no file points\/stack\.u16/);
    await writeFile(join(dir, 'manifest.json'), '{"format": "other"}');
    // A source keeps the sizes it measured (E1 review, finding 1), so a changed bundle is reopened.
    await expect(readPoints(await openFsBundle(dir))).rejects.toBeInstanceOf(BundleError);
    await unlink(join(dir, 'manifest.json'));
    await expect(readPoints(source)).rejects.toThrow(/no manifest\.json/);
  });

  it('ignores manifest keys and layers it does not know (BUNDLE_FORMAT §10)', async () => {
    await bundle({ shapes: true, points: 40, chunkSize: 16 });
    const m = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as Record<string, unknown>;
    m.future_key = { anything: true };
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(m));
    await expect(readPoints(await openFsBundle(dir))).resolves.toMatchObject({ n: 40 });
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
