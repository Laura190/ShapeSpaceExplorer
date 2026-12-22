/**
 * Unit tests for the L1 folder check (ticket L1).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
 */
import { describe, expect, it, vi } from 'vitest';
import { CHUNK_BYTES, checkFolder, compareWithManifest, manifestFiles, sha256Hex } from './folder-check';
import { folderFromFileList } from './local-folder';

/** SHA-256 through Web Crypto directly (the code under test wraps the same call). */
async function sha(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

function file(path: string, bytes: Uint8Array | string, root = 'bundle'): File {
  const f = new File([bytes as BlobPart], path.split('/').pop()!);
  Object.defineProperty(f, 'webkitRelativePath', { value: `${root}/${path}` });
  return f;
}

/** A clock that advances 5 ms per call. */
function fakeClock(): () => number {
  let t = 0;
  return () => (t += 5);
}

describe('manifestFiles', () => {
  it('finds file references at any depth, and nothing else', () => {
    const manifest = {
      format: 'sse-bundle',
      layers: {
        points: { files: { score: { path: 'points/score.f64', dtype: 'f64', bytes: 40, sha256: 'aa' } } },
        shapes: { chunks: [{ id: 0, outlines: { path: 'shapes/chunk-0000.f32', bytes: 8, sha256: 'bb' } }] },
      },
      converter: { source_files: [{ name: 'x.mat', bytes: 5 }] },
    };
    expect(manifestFiles(manifest)).toEqual([
      { path: 'points/score.f64', bytes: 40, sha256: 'aa' },
      { path: 'shapes/chunk-0000.f32', bytes: 8, sha256: 'bb' },
    ]);
  });
});

describe('compareWithManifest', () => {
  it('reports missing files and wrong sizes', () => {
    const listing = [
      { path: 'a', size: 1 },
      { path: 'b', size: 2 },
    ];
    const expected = [
      { path: 'a', bytes: 1, sha256: '' },
      { path: 'b', bytes: 3, sha256: '' },
      { path: 'c', bytes: 1, sha256: '' },
    ];
    expect(compareWithManifest(listing, expected)).toEqual({ listed: 3, missing: ['c'], wrongSize: ['b'] });
  });
});

describe('sha256Hex', () => {
  it('gives the FIPS 180-2 test vector for "abc"', async () => {
    const bytes = new TextEncoder().encode('abc');
    expect(await sha256Hex(bytes.buffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('checkFolder', () => {
  it('checks a bundle: manifest sizes, a chunk read capped at 4 MiB, and its sha256', async () => {
    const chunk = new Uint8Array(CHUNK_BYTES + 100).map((_, i) => i % 251);
    const score = new Uint8Array(80);
    const manifest = {
      format: 'sse-bundle',
      layers: {
        points: { files: { score: { path: 'points/score.f64', bytes: 80, sha256: await sha(score) } } },
        shapes: { chunks: [{ outlines: { path: 'shapes/chunk-0000.f32', bytes: chunk.length, sha256: await sha(chunk) } }] },
      },
    };
    const folder = folderFromFileList([
      file('manifest.json', JSON.stringify(manifest)),
      file('points/score.f64', score),
      file('shapes/chunk-0000.f32', chunk),
    ]);
    const result = await checkFolder(folder, fakeClock());
    expect(result).toMatchObject({
      folder: 'bundle',
      method: 'directory-input',
      files: 3,
      listMs: 5,
      manifest: { listed: 2, missing: [], wrongSize: [] },
      read: { path: 'shapes/chunk-0000.f32', bytes: CHUNK_BYTES, readMs: 5, sha256Matches: true },
    });
  });

  it('reports a corrupt chunk', async () => {
    const chunk = new Uint8Array(16);
    const manifest = { chunks: [{ path: 'shapes/chunk-0000.f32', bytes: 16, sha256: '0'.repeat(64) }] };
    const folder = folderFromFileList([file('manifest.json', JSON.stringify(manifest)), file('shapes/chunk-0000.f32', chunk)]);
    expect((await checkFolder(folder)).read?.sha256Matches).toBe(false);
  });

  it('reads the largest file of a folder that is not a bundle', async () => {
    const folder = folderFromFileList([file('small.txt', 'ab'), file('data/big.mat', new Uint8Array(1000))]);
    const result = await checkFolder(folder);
    expect(result.manifest).toBeNull();
    expect(result.read).toMatchObject({ path: 'data/big.mat', bytes: 1000, sha256Matches: null });
    expect(result.totalBytes).toBe(1002);
  });
});

describe('checkFolder (A\'s review)', () => {
  it('finds a bundle one folder down, and checks it there', async () => {
    const chunk = new Uint8Array(64).fill(7);
    const manifest = { chunks: [{ path: 'shapes/chunk-0000.f32', bytes: 64, sha256: await sha(chunk) }] };
    const folder = folderFromFileList([
      file('exp3/manifest.json', JSON.stringify(manifest), 'bundles'),
      file('exp3/shapes/chunk-0000.f32', chunk, 'bundles'),
      file('README.txt', 'hello', 'bundles'),
    ]);
    const result = await checkFolder(folder);
    expect(result).toMatchObject({
      folder: 'bundles',
      bundleRoot: 'exp3',
      bundleCandidates: ['exp3'],
      files: 2,
      manifest: { listed: 1, missing: [], wrongSize: [] },
      read: { path: 'shapes/chunk-0000.f32', bytes: 64, sha256Matches: true },
    });
  });

  it('hashes the bytes readRange returned, without reading the file again', async () => {
    const chunk = new Uint8Array(32).fill(1);
    const manifest = { chunks: [{ path: 'shapes/chunk-0000.f32', bytes: 32, sha256: await sha(chunk) }] };
    const folder = folderFromFileList([file('manifest.json', JSON.stringify(manifest)), file('shapes/chunk-0000.f32', chunk)]);
    const readFile = vi.spyOn(folder, 'readFile');
    expect((await checkFolder(folder)).read?.sha256Matches).toBe(true);
    expect(readFile.mock.calls.map(([path]) => path)).toEqual(['manifest.json']);
  });
});
