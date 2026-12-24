/**
 * U2's Experiment 1 check: each golden index set, selected in the store as a lasso would select it,
 * goes through the Explorer's own path (`selectedVisible`, the engine, `averageSelection`). Its
 * reference must be the golden medoid, and its average must equal E7's golden mean within the gate
 * (plan §7.2).
 *
 * Needs the example data: `SSE_EXAMPLE_DATA` pointing at the folder with `bundles/exp1/` and
 * `golden/golden_exp1.json`. Skipped without it (E7's own cases cover the averaging in CI).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { existsSync, openAsBlob, readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { folderFromFileList, type LocalFolder } from '../data/local-folder';
import { ENGINE_TASKS } from '../engine/engine-tasks';
import { coalescer, engine, followBundle } from '../store/engine';
import { openFolder, select, selectedVisible } from '../store/store';
import { AVERAGE_TOLERANCE } from '../validate/averages';
import { relErr, type GoldenComplex } from '../validate/cases';
import { inProcessPool } from '../workers/in-process-worker';
import { averageSelection, type SelectionAverage } from './selection-average';

const DATA = process.env.SSE_EXAMPLE_DATA;
const BUNDLE = DATA === undefined ? '' : join(DATA, 'bundles', 'exp1');
const GOLDEN = DATA === undefined ? '' : join(DATA, 'golden', 'golden_exp1.json');
const haveData = DATA !== undefined && existsSync(join(BUNDLE, 'manifest.json')) && existsSync(GOLDEN);

interface GoldenSet {
  name: string;
  indices: number[];
  reference_index: number;
  medoid_runner_up_gap: number;
  mean: GoldenComplex;
}

async function bundleFolder(): Promise<LocalFolder> {
  const walk = async (dir: string): Promise<string[]> => {
    const out: string[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else out.push(relative(BUNDLE, full).split(sep).join('/'));
    }
    return out;
  };
  const files: File[] = [];
  for (const path of await walk(BUNDLE)) {
    const file = new File([await openAsBlob(join(BUNDLE, path))], path.split('/').pop() ?? path);
    Object.defineProperty(file, 'webkitRelativePath', { value: `exp1/${path}` });
    files.push(file);
  }
  return folderFromFileList(files);
}

describe.skipIf(!haveData)('Experiment 1: the Explorer average of each golden index set equals E7 (needs SSE_EXAMPLE_DATA)', async () => {
  if (!haveData) return;
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { index_sets: { sets: GoldenSet[] } };
  const stop = followBundle(() => inProcessPool(ENGINE_TASKS, 2));
  afterAll(stop);
  const opened = await openFolder(await bundleFolder(), { location: { hash: '' }, history: { replaceState: () => undefined }, storage: null });
  for (let k = 0; k < 400 && engine.value === null; k++) await new Promise((r) => setTimeout(r, 5));
  const run = coalescer((indices: Uint32Array, signal, e) =>
    averageSelection({ pool: e.pool, source: e.source, layout: e.layout, score: opened!.points.score, dims: opened!.points.dims }, indices, { signal }),
  );

  for (const set of golden.index_sets.sets) {
    it(`${set.name} (${set.indices.length} shapes)`, { timeout: 120_000 }, async () => {
      select(set.indices.map((i) => i - 1), 'lasso');
      const got: SelectionAverage = await run.request(selectedVisible.value);
      expect(got.n).toBe(set.indices.length);
      // The store sorts the selection, as MATLAB's brushing order is; a near tie could then pick another
      // shape, so the golden gap is printed if the references differ.
      expect(got.reference + 1, `runner-up gap ${set.medoid_runner_up_gap}`).toBe(set.reference_index);
      expect(relErr(got.mean, set.mean)).toBeLessThan(AVERAGE_TOLERANCE);
    });
  }
});
