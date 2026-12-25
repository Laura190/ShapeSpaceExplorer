/**
 * R3: each bundle file is checked against its manifest's sha256 once, at its first read
 * (`checked-source.ts`). Runs on copies of the committed fixture, damaged in the test.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (ticket R3).
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (C's review of #123): a bundle
 * converted again while open is "changed", not "damaged".
 */
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readPoints } from './bundle';
import { BundleChangedError, CheckedSource, ChecksumError, checkedSource } from './checked-source';
import { describeReadError } from './errors';
import { openFsBundle } from './fs-source.node';
import type { DataSource } from './source';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'exp1-subset');
const CHUNK = 'shapes/chunk-0001.f32';

let dir: string;
beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), 'sse-r3-')), 'exp1-subset');
  await cp(FIXTURE, dir, { recursive: true });
});
afterEach(async () => {
  await rm(join(dir, '..'), { recursive: true, force: true });
});

/** Flips one byte of a file in place, keeping its size. */
async function damage(path: string, at = 100): Promise<void> {
  const bytes = await readFile(join(dir, path));
  bytes[at] ^= 0xff;
  await writeFile(join(dir, path), bytes);
}

/** A source that counts the bytes each read returns, by path. */
function counting(inner: DataSource): { source: DataSource; reads: Map<string, number> } {
  const reads = new Map<string, number>();
  const add = (path: string, b: ArrayBuffer) => {
    reads.set(path, (reads.get(path) ?? 0) + b.byteLength);
    return b;
  };
  return {
    reads,
    source: {
      name: inner.name,
      kind: inner.kind,
      size: (p, s) => inner.size(p, s),
      readFile: async (p, s) => add(p, await inner.readFile(p, s)),
      readRange: async (p, a, b, s) => add(p, await inner.readRange(p, a, b, s)),
    },
  };
}

describe('checkedSource', () => {
  it('reads an undamaged bundle as before, hashing each file once', async () => {
    const { source, reads } = counting(await openFsBundle(dir));
    const checked = (await checkedSource(source)) as CheckedSource;
    expect(checked).toBeInstanceOf(CheckedSource);
    const points = await readPoints(checked);
    expect(points.n).toBe(132);
    const first = await checked.readRange(CHUNK, 4096, 8192);
    const again = await checked.readRange(CHUNK, 4096, 8192);
    expect(new Uint8Array(first)).toEqual(new Uint8Array(again));
    expect(new Uint8Array(first)).toEqual(new Uint8Array(await source.readRange(CHUNK, 4096, 8192)));
    // The first range read the whole chunk (262,144 bytes); the second only its 4 KiB; then the check above.
    expect(reads.get(CHUNK)).toBe(262_144 + 4096 + 4096);
    // manifest twice (hashes, then points), score, stack, the chunk.
    expect(checked.stats.files).toBe(3);
  });

  it('names a damaged points file at open', async () => {
    await damage('points/score.f64');
    const checked = await checkedSource(await openFsBundle(dir));
    const error = await readPoints(checked).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChecksumError);
    expect(describeReadError(error)).toMatch(/^points\/score\.f64 is damaged: its contents do not match the checksum in manifest\.json/);
  });

  it('names a damaged outline chunk at the first range read, and at every read after', async () => {
    await damage(CHUNK, 200_000);
    const checked = await checkedSource(await openFsBundle(dir));
    await readPoints(checked);
    // A slot far from the damaged byte: the whole file is checked, not the range.
    await expect(checked.readRange(CHUNK, 0, 4096)).rejects.toThrow(`${CHUNK} is damaged`);
    await expect(checked.readFile(CHUNK)).rejects.toBeInstanceOf(ChecksumError);
    // Other chunks still read.
    await expect(checked.readRange('shapes/chunk-0000.f32', 0, 4096)).resolves.toHaveProperty('byteLength', 4096);
  });

  it('concurrent first reads share one whole read', async () => {
    const { source, reads } = counting(await openFsBundle(dir));
    const checked = await checkedSource(source);
    await Promise.all([0, 1, 2, 3].map((k) => checked.readRange(CHUNK, k * 4096, (k + 1) * 4096)));
    expect(reads.get(CHUNK)).toBe(262_144);
  });

  it('a bad range is a RangeError, without reading the file', async () => {
    const { source, reads } = counting(await openFsBundle(dir));
    const checked = await checkedSource(source);
    await expect(checked.readRange(CHUNK, 0, 262_145)).rejects.toBeInstanceOf(RangeError);
    expect(reads.has(CHUNK)).toBe(false);
  });

  it('an aborted caller stops waiting; the others get their bytes', async () => {
    const checked = await checkedSource(await openFsBundle(dir));
    const controller = new AbortController();
    const a = checked.readRange(CHUNK, 0, 4096, controller.signal);
    const b = checked.readRange(CHUNK, 4096, 8192);
    controller.abort();
    await expect(a).rejects.toHaveProperty('name', 'AbortError');
    await expect(b).resolves.toHaveProperty('byteLength', 4096);
  });

  it('with no readable manifest, returns the source unchecked (readPoints then says what is wrong)', async () => {
    await writeFile(join(dir, 'manifest.json'), '{ not json');
    const source = await openFsBundle(dir);
    expect(await checkedSource(source)).toBe(source);
  });

  it('a file of a bundle converted again since it was opened is "changed", not "damaged" (C\'s review)', async () => {
    const checked = await checkedSource(await openFsBundle(dir));
    await readPoints(checked);
    // What converting again into the same folder leaves: a file with new contents, and a manifest that
    // lists its new hash. The open source still holds the old manifest's hashes.
    const path = 'features/Area.f32';
    await damage(path);
    const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as { layers: { features: { items: { file: { path: string; sha256: string } }[] } } };
    const listed = manifest.layers.features.items.find((item) => item.file.path === path)!.file;
    listed.sha256 = createHash('sha256').update(await readFile(join(dir, path))).digest('hex');
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
    const error = await checked.readFile(path).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BundleChangedError);
    expect(describeReadError(error)).toBe(
      'features/Area.f32 has changed since the bundle was opened: it was probably converted again. Open the bundle folder again (with "Open bundle folder" or by dropping it on the page).',
    );
    // A manifest that can't be read now (the folder is mid-swap) says the same.
    await damage('features/Solidity.f32');
    await rm(join(dir, 'manifest.json'));
    expect(await checked.readFile('features/Solidity.f32').catch((e: unknown) => e)).toBeInstanceOf(BundleChangedError);
  });

  it('a file the manifest does not list is read unchecked', async () => {
    await writeFile(join(dir, 'notes.txt'), 'hello');
    const checked = await checkedSource(await openFsBundle(dir));
    expect(new TextDecoder().decode(await checked.readFile('notes.txt'))).toBe('hello');
  });
});
