/**
 * Tests for the feature columns (ticket U5):
 * - on the committed fixture (`web/fixtures/exp1-subset`, 132 shapes): every feature of the manifest
 *   is offered and read, and a malformed item is left out;
 * - against C's reference (`web/fixtures/u5-features/u5-features.json`): for the 50 Experiment 3
 *   shapes, **the bundle's values and the values the view shows** (the store's column, as the colour
 *   scale reads it) equal MATLAB's after `Math.fround`, for all six features. That part needs the
 *   Experiment 3 bundle (`$SSE_EXAMPLE_DATA/bundles/exp3`, or `SSE_EXPERIMENT3_BUNDLE`), so it is
 *   skipped without it, as in CI.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
 */
import { existsSync, openAsBlob } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '../data/bundle';
import { openFsBundle } from '../data/fs-source.node';
import { folderFromFileList, type LocalFolder } from '../data/local-folder';
import { featureColumn, featureView, openFolder, setColourBy, type StoreEnvironment } from '../store/store';
import { featureItems, readFeatureColumn, unitLabel } from './features';

const FIXTURE = fileURLToPath(new URL('../../../fixtures/exp1-subset', import.meta.url));
const REFERENCE = fileURLToPath(new URL('../../../fixtures/u5-features/u5-features.json', import.meta.url));
const EXP3 =
  process.env.SSE_EXPERIMENT3_BUNDLE ?? (process.env.SSE_EXAMPLE_DATA !== undefined ? join(process.env.SSE_EXAMPLE_DATA, 'bundles', 'exp3') : '');
const HAS_EXP3 = EXP3 !== '' && existsSync(join(EXP3, 'manifest.json'));

describe('featureItems and readFeatureColumn, on the fixture', () => {
  it('offers all 19 features, in the manifest order, with Orientation cyclic', async () => {
    const source = await openFsBundle(FIXTURE);
    const manifest = parseManifest(new TextDecoder().decode(await source.readFile('manifest.json')));
    const items = featureItems(manifest);
    expect(items).toHaveLength(19);
    expect(items[0].name).toBe('Area');
    const orientation = items.find((i) => i.name === 'Orientation')!;
    expect(orientation).toMatchObject({ kind: 'angle', unit: 'deg', period: 180 });
    expect(items.filter((i) => i.period !== null).map((i) => i.name)).toEqual(['Orientation']);
    for (const item of items) {
      const values = await readFeatureColumn(source, item);
      expect(values).toHaveLength(132);
      // The manifest's min and max are the column's (no missing values in the fixture).
      expect(Math.min(...values)).toBe(item.min);
      expect(Math.max(...values)).toBe(item.max);
    }
  });

  it('leaves out an item without a usable f32 file of N values', async () => {
    const source = await openFsBundle(FIXTURE);
    const manifest = parseManifest(new TextDecoder().decode(await source.readFile('manifest.json')));
    const layer = manifest.layers.features as { items: Record<string, unknown>[] };
    const good = layer.items[0];
    const broken = {
      ...manifest,
      layers: {
        ...manifest.layers,
        features: {
          items: [
            good,
            { ...good, name: 'WrongLength', file: { ...(good.file as object), shape: [131] } },
            { ...good, name: 'WrongType', file: { ...(good.file as object), dtype: 'f64' } },
            { ...good, name: '' },
            'not an item',
          ],
        },
      },
    };
    expect(featureItems(broken).map((i) => i.name)).toEqual(['Area']);
    expect(featureItems({ ...manifest, layers: { points: manifest.layers.points } })).toEqual([]);
  });

  it("refuses a column whose missing values differ from the manifest's count (C's review of #113)", async () => {
    const source = await openFsBundle(FIXTURE);
    const manifest = parseManifest(new TextDecoder().decode(await source.readFile('manifest.json')));
    const area = featureItems(manifest)[0];
    expect(area.missing).toBe(0);
    await expect(readFeatureColumn(source, { ...area, missing: 2 })).rejects.toThrow('has 0 missing values, but the manifest says 2');
  });

  it('writes units for the legend', () => {
    expect(['px^2', 'px', 'deg', ''].map(unitLabel)).toEqual(['px²', 'px', '°', '']);
  });
});

interface Reference {
  dataset: string;
  shapes: ({ index: number } & Record<string, number | null>)[];
}

const SIX = ['Dist_ratio', 'Solidity', 'Eccentricity', 'Orientation', 'Dist_min', 'Dist_max'];

/** A folder on disk, as `<input webkitdirectory>` gives it. */
async function folderOf(dir: string): Promise<LocalFolder> {
  const walk = async (d: string): Promise<string[]> => {
    const out: string[] = [];
    for (const entry of await readdir(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else out.push(full);
    }
    return out;
  };
  const files: File[] = [];
  for (const full of await walk(dir)) {
    const path = relative(dir, full).split(sep).join('/');
    const file = new File([await openAsBlob(full)], path.split('/').pop()!);
    Object.defineProperty(file, 'webkitRelativePath', { value: `exp3/${path}` });
    files.push(file);
  }
  return folderFromFileList(files);
}

const environment = (): StoreEnvironment => ({
  location: { hash: '' },
  history: { replaceState: () => undefined },
  storage: null,
});

async function until(test: () => boolean, ms = 10_000): Promise<void> {
  const start = Date.now();
  while (!test()) {
    if (Date.now() - start > ms) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe.skipIf(!HAS_EXP3)("against C's U5 reference (Experiment 3 bundle)", () => {
  it('the bundle holds MATLAB’s values, rounded to Float32, for the 50 shapes', async () => {
    const reference = JSON.parse(await readFile(REFERENCE, 'utf8')) as Reference;
    const source = await openFsBundle(EXP3);
    const manifest = parseManifest(new TextDecoder().decode(await source.readFile('manifest.json')));
    expect(manifest.dataset.id).toBe(reference.dataset);
    const items = featureItems(manifest);
    expect(items).toHaveLength(19);
    for (const name of SIX) {
      const values = await readFeatureColumn(source, items.find((i) => i.name === name)!);
      expect(values).toHaveLength(37_818);
      for (const shape of reference.shapes) expect(values[shape.index], `${name} of shape ${shape.index}`).toBe(Math.fround(shape[name]!));
    }
  });

  it('the view shows the same values: the store’s column for each feature, once chosen', async () => {
    const reference = JSON.parse(await readFile(REFERENCE, 'utf8')) as Reference;
    const opened = await openFolder(await folderOf(EXP3), environment());
    expect(opened?.points.n).toBe(37_818);
    for (const name of SIX) {
      setColourBy({ kind: 'feature', name });
      await until(() => featureView.value?.item.name === name);
      const { values, colouring, scale } = featureView.value!;
      for (const shape of reference.shapes) expect(values[shape.index], `${name} of shape ${shape.index}`).toBe(Math.fround(shape[name]!));
      // Experiment 3 has no missing values in any feature.
      expect(colouring.missing).toBe(0);
      expect(scale.kind).toBe(name === 'Orientation' ? 'cyclic' : 'linear');
    }
    // Each column is kept: choosing a feature again uses the same array, without reading it again.
    const first = (featureColumn.value as { values: Float32Array }).values;
    setColourBy({ kind: 'feature', name: 'Solidity' });
    setColourBy({ kind: 'feature', name: 'Dist_max' });
    expect(featureColumn.value?.state).toBe('ready');
    expect((featureColumn.value as { values: Float32Array }).values).toBe(first);
  }, 60_000);
});
