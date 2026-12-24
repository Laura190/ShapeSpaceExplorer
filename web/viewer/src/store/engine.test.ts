/**
 * Tests for the open bundle's engine (U2, U3), on the committed fixture bundle, with an in-process pool.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): jobs are activities.
 */
import { openAsBlob } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { folderFromFileList, type LocalFolder } from '../data/local-folder';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { readOutline, streamShapeMeans } from '../engine/stream-mean';
import { inProcessPool } from '../workers/in-process-worker';
import type { WorkerPool } from '../workers/pool';
import { activities } from '../status/activity';
import { coalescer, engine, followBundle, type Engine } from './engine';
import { openFolder, type StoreEnvironment } from './store';

const FIXTURE = fileURLToPath(new URL('../../../fixtures/exp1-subset', import.meta.url));

async function walk(dir: string, root = dir): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, root)));
    else out.push(relative(root, full).split(sep).join('/'));
  }
  return out.sort();
}

/** The fixture as `<input webkitdirectory>` gives it; optionally without the shapes layer. */
async function fixtureFolder(withoutShapes = false): Promise<LocalFolder> {
  const list: File[] = [];
  for (const path of await walk(FIXTURE)) {
    if (withoutShapes && path.startsWith('shapes/')) continue;
    let blob: Blob = await openAsBlob(join(FIXTURE, path));
    if (path === 'manifest.json' && withoutShapes) {
      const manifest = JSON.parse(await blob.text()) as { layers: Record<string, unknown> };
      delete manifest.layers.shapes;
      blob = new Blob([JSON.stringify(manifest)]);
    }
    const file = new File([blob], path.split('/').pop() ?? path);
    Object.defineProperty(file, 'webkitRelativePath', { value: `exp1-subset/${path}` });
    list.push(file);
  }
  return folderFromFileList(list);
}

const env = (): StoreEnvironment => ({ location: { hash: '' }, history: { replaceState: () => undefined }, storage: null });

/** Waits until the engine is set (the layout is read asynchronously). */
async function engineReady(): Promise<Engine> {
  for (let k = 0; k < 200; k++) {
    if (engine.value !== null) return engine.value;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('No engine after 1 s');
}

const pools: WorkerPool[] = [];
const factory = (): WorkerPool => {
  const pool = inProcessPool(ENGINE_TASKS, 2);
  pools.push(pool);
  return pool;
};
let stop: (() => void) | null = null;

afterEach(() => {
  stop?.();
  stop = null;
  pools.length = 0;
});

describe('engine', () => {
  it('is set once a bundle with outlines is open, and runs averages', async () => {
    stop = followBundle(factory);
    expect(engine.value).toBeNull();
    await openFolder(await fixtureFolder(), env());
    const e = await engineReady();
    expect(e.layout.chunkOf.length).toBe(132);
    const reference = await readOutline(e.source, e.layout, 0);
    const [result] = await streamShapeMeans(e.pool, e.source, e.layout, [{ reference, indices: [0, 1, 2] }]);
    expect(result.count).toBe(3);
  });

  it('has no engine for a bundle without outlines', async () => {
    stop = followBundle(factory);
    const folder = await fixtureFolder(true);
    pools.length = 0; // an earlier test's bundle may still be open
    await openFolder(folder, env());
    await new Promise((r) => setTimeout(r, 20));
    expect(engine.value).toBeNull();
    expect(pools).toHaveLength(0);
  });

  it('a new bundle replaces the engine; a running job rejects with AbortError, not "terminated"', async () => {
    stop = followBundle(factory);
    await openFolder(await fixtureFolder(), env());
    const first = await engineReady();
    // A job that only ends when its signal aborts.
    const job = coalescer((_p: number, signal) => new Promise<number>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error))));
    const rejected = expect(job.request(1)).rejects.toMatchObject({ name: 'AbortError' });
    const made = pools.length;
    await openFolder(await fixtureFolder(), env());
    await rejected;
    const second = await engineReady();
    expect(second).not.toBe(first);
    expect(pools).toHaveLength(made + 1);
    await expect(first.pool.run({ task: 'medoid', payload: { x: new ArrayBuffer(8), y: new ArrayBuffer(8) } })).rejects.toThrow(/terminated/);
  });

  it('names each running job on the status strip, until it ends however it ends (R2)', async () => {
    stop = followBundle(factory);
    await openFolder(await fixtureFolder(), env());
    await engineReady();
    const labels = () => activities.value.map((a) => a.label);
    let finish: (v: number) => void = () => undefined;
    const ok = coalescer((_p: number) => new Promise<number>((resolve) => (finish = resolve)), undefined, 'Averaging the selection');
    const running = ok.request(1);
    await Promise.resolve();
    expect(labels()).toEqual(['Averaging the selection']);
    finish(2);
    await expect(running).resolves.toBe(2);
    expect(labels()).toEqual([]);

    const failing = coalescer((_p: number) => Promise.reject(new Error('boom')));
    await expect(failing.request(1)).rejects.toThrow('boom');
    const throwing = coalescer((_p: number): Promise<number> => {
      throw new Error('at once');
    });
    await expect(throwing.request(1)).rejects.toThrow('at once');
    expect(labels()).toEqual([]);
  });

  it('a request with no engine rejects', async () => {
    stop = followBundle(factory);
    stop();
    stop = null;
    await expect(coalescer(() => Promise.resolve(1)).request(0)).rejects.toThrow(/No bundle/);
  });
});
