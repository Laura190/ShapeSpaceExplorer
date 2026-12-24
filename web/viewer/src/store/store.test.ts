/**
 * Tests for the shared store (ticket U1), on the committed fixture bundle (`web/fixtures/exp1-subset`,
 * 132 shapes, both groups), opened as the browser's folder input gives it.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */
import { openAsBlob } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { folderFromFileList, type LocalFolder } from '../data/local-folder';
import { datasetKey } from './dataset-key';
import { OTHER_DATASET_NOTE } from './hash';
import {
  activeTab,
  bundle,
  clearSelection,
  featureColumn,
  featureView,
  setFeatureClamp,
  applyGroups,
  filters,
  forgetSavedGroups,
  groupPalette,
  hasSavedGroups,
  groups,
  membership,
  pointColouring,
  saveGroupsInBrowser,
  setColourBy,
  hiddenSelected,
  openFolder,
  select,
  selectedMask,
  selectedVisible,
  selection,
  setFilters,
  setGroups,
  setTab,
  updateSettings,
  settings,
  tabProblems,
  viewNote,
  type StoreEnvironment,
} from './store';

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

/** The fixture as `<input webkitdirectory>` gives it; optionally without some layers in the manifest and files. */
async function fixtureFolder(withoutLayers: string[] = []): Promise<LocalFolder> {
  const list: File[] = [];
  for (const path of await walk(FIXTURE)) {
    if (withoutLayers.some((layer) => path.startsWith(`${layer}/`))) continue;
    let blob: Blob = await openAsBlob(join(FIXTURE, path));
    if (path === 'manifest.json' && withoutLayers.length > 0) {
      const manifest = JSON.parse(await blob.text()) as { layers: Record<string, unknown> };
      for (const layer of withoutLayers) delete manifest.layers[layer];
      blob = new Blob([JSON.stringify(manifest)]);
    }
    const file = new File([blob], path.split('/').pop() ?? path);
    Object.defineProperty(file, 'webkitRelativePath', { value: `exp1-subset/${path}` });
    list.push(file);
  }
  return folderFromFileList(list);
}

/** A browser stand-in: a hash, a history that records writes, and a Map for localStorage. */
function environment(hash = ''): StoreEnvironment & { written: string[] } {
  const items = new Map<string, string>();
  const written: string[] = [];
  return {
    written,
    location: { hash },
    history: { replaceState: (_d: unknown, _t: string, url?: string | URL | null) => void written.push(String(url)) },
    storage: { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) },
  };
}

const KEY = await datasetKey('sse-experiment-1-subset', '1');

describe('openFolder', () => {
  it('opens the fixture: points, groups, the dataset key, and writes the hash', async () => {
    const env = environment();
    const opened = await openFolder(await fixtureFolder(), env);
    expect(opened?.points.n).toBe(132);
    expect(bundle.value.kind).toBe('ready');
    expect(opened?.key).toBe(KEY);
    expect(opened?.features).toContain('Solidity');
    expect(groups.value.groups.map((g) => g.name)).toEqual(['siKif1C', 'siControl']);
    expect(groups.value.origin).toBe('bundle');
    expect(settings.value.colourBy).toEqual({ kind: 'group' });
    expect(env.written).toEqual([`#v=1&b=${KEY}&tab=explorer`]);
    expect(Object.values(tabProblems.value)).toEqual([null, null, null]);
  });

  it('restores the view from a saved hash of the same bundle', async () => {
    const env = environment(`#v=1&b=${KEY}&tab=slicer&xs=7&cam=0.5,0.25,2`);
    await openFolder(await fixtureFolder(), env);
    expect(settings.value.tab).toBe('slicer');
    expect(settings.value.slicer.xSlices).toBe(7);
    expect(settings.value.explorer.camera).toEqual({ x: 0.5, y: 0.25, zoom: 2 });
    expect(viewNote.value).toBeNull();
    expect(env.written[0]).toBe(`#v=1&b=${KEY}&tab=slicer&xs=7&cam=0.5,0.25,2`);
  });

  it('ignores a hash from another dataset, with a note, and rewrites it for this one', async () => {
    const env = environment('#v=1&b=00000000&tab=slicer&xs=7');
    await openFolder(await fixtureFolder(), env);
    expect(settings.value.tab).toBe('explorer');
    expect(viewNote.value).toBe(OTHER_DATASET_NOTE);
    expect(env.written).toEqual([`#v=1&b=${KEY}&tab=explorer`]);
  });

  it('disables the tabs whose layer is missing, with the reason, and shows the first enabled one', async () => {
    await openFolder(await fixtureFolder(['tracks']), environment(`#v=1&b=${KEY}&tab=tracks`));
    expect(bundle.value.kind, bundle.value.kind === 'error' ? bundle.value.message : '').toBe('ready');
    expect(tabProblems.value.tracks).toBe('This bundle has no tracks layer');
    expect(settings.value.tab).toBe('tracks'); // remembered…
    expect(activeTab.value).toBe('explorer'); // …but not shown
  });
});

describe('selection and filters', () => {
  it('shares one selection, kept across tab switches and filters; versions never repeat', async () => {
    await openFolder(await fixtureFolder(), environment());
    const before = selection.value.version;
    const picked = Uint32Array.of(0, 5, 80, 131);
    select(picked, 'lasso');
    expect(selection.value.indices).toBe(picked);
    expect(selection.value.version).toBeGreaterThan(before);
    setTab('slicer');
    setTab('explorer');
    expect(selection.value.indices).toBe(picked);
    expect(selectedVisible.value).toBe(picked); // no filter: the same array, not a copy
    expect(Array.from(selectedMask.value.subarray(0, 6))).toEqual([1, 0, 0, 0, 0, 1]);

    // Filter to siKif1C (group 0, stacks 1-45): the selection is kept, the hidden part counted.
    setFilters({ groups: new Set([0]) });
    const stack = bundle.value.kind === 'ready' ? bundle.value.points.stack : new Uint16Array();
    const kif = Array.from(picked).filter((i) => stack[i] <= 45);
    expect(Array.from(selectedVisible.value)).toEqual(kif);
    expect(hiddenSelected.value).toBe(picked.length - kif.length);
    expect(selection.value.indices).toBe(picked);
    const memo = selectedVisible.value;
    expect(selectedVisible.value).toBe(memo); // memoised until the selection or filters change

    // New groups drop a group filter (positions change meaning).
    setGroups(groups.value.groups.slice(0, 1), 'saved');
    expect(filters.value.groups).toBeNull();
    clearSelection();
    expect(selection.value.indices).toHaveLength(0);
  });

  it('clears the selection and filters when a bundle opens, with a version never seen before', async () => {
    select([1, 2, 3], 'list');
    setFilters({ stacks: new Set([1]) });
    const seen = selection.value.version;
    await openFolder(await fixtureFolder(), environment());
    expect(selection.value.indices).toHaveLength(0);
    expect(selection.value.version).toBeGreaterThan(seen);
    expect(filters.value).toEqual({ stacks: null, groups: null, clusters: null });
  });

  it('rejects indices outside the bundle', () => {
    expect(() => select([132], 'list')).toThrow(RangeError);
  });
});

// Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B (ticket U6).
describe('groups: apply, save, forget, and the colours', () => {
  it('counts the fixture\'s groups, colours them as MATLAB, and colours the points by group', async () => {
    await openFolder(await fixtureFolder(), environment());
    expect(membership.value?.counts).toEqual([74, 58]);
    expect(membership.value?.nNoGroup).toBe(0);
    expect(groupPalette.value).toEqual(['#00bfbf', '#0000ff', '#808080']);
    const colouring = pointColouring.value!;
    const stack = bundle.value.kind === 'ready' ? bundle.value.points.stack : new Uint16Array();
    expect(Array.from(colouring.category).every((c, i) => c === (stack[i] <= 45 ? 0 : 1))).toBe(true);
    setColourBy({ kind: 'stack' });
    expect(pointColouring.value).toBeNull();
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as A, review of #87: a new object makes the
  // scatter redraw every point, so it must not change when another setting does (U2 writes the camera
  // to the settings while panning).
  it('keeps the same point colouring when an unrelated setting changes', async () => {
    await openFolder(await fixtureFolder(), environment());
    const before = pointColouring.value;
    expect(before).not.toBeNull();
    setTab('slicer');
    updateSettings((s) => ({ ...s, slicer: { ...s.slicer, xSlices: 7, ySlices: 3 } }));
    expect(pointColouring.value).toBe(before);
    applyGroups([{ name: 'early', stacks: [1, 2, 3] }]);
    expect(pointColouring.value).not.toBe(before); // new groups do recolour
  });

  it('applies for the visit, saves for the dataset, and forgets back to the bundle\'s groups', async () => {
    const env = environment();
    await openFolder(await fixtureFolder(), env);
    const one = [{ name: 'early', stacks: [1, 2, 3, 4, 5] }];
    applyGroups(one);
    expect(groups.value).toEqual({ groups: one, origin: 'edited', problem: null });
    expect(membership.value?.nNoGroup).toBeGreaterThan(0);

    saveGroupsInBrowser(one);
    expect(groups.value.origin).toBe('saved');
    // Reopened with the same storage: the saved groups come back.
    await openFolder(await fixtureFolder(), env);
    expect(groups.value).toEqual({ groups: one, origin: 'saved', problem: null });

    forgetSavedGroups();
    expect(groups.value.origin).toBe('bundle');
    expect(groups.value.groups.map((g) => g.name)).toEqual(['siKif1C', 'siControl']);
    await openFolder(await fixtureFolder(), env);
    expect(groups.value.origin).toBe('bundle');
  });

  it('refuses to save groups that fail the checks, or where storage is blocked', async () => {
    const env = environment();
    await openFolder(await fixtureFolder(), env);
    expect(() => saveGroupsInBrowser([{ name: 'a', stacks: [1] }, { name: 'a', stacks: [2] }])).toThrow('Two groups are called');
    await openFolder(await fixtureFolder(), { ...env, storage: null });
    expect(() => saveGroupsInBrowser([{ name: 'a', stacks: [1] }])).toThrow('does not allow saving');
  });
});

// Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B (A's review of #87, notes a and b).
describe('groups: saved entries and no groups', () => {
  it('knows saved groups are there after Save then Apply, and not after Forget', async () => {
    await openFolder(await fixtureFolder(), environment());
    expect(hasSavedGroups()).toBe(false);
    saveGroupsInBrowser([{ name: 'a', stacks: [1] }]);
    applyGroups([{ name: 'b', stacks: [2] }]);
    expect(groups.value.origin).toBe('edited');
    expect(hasSavedGroups()).toBe(true);
    forgetSavedGroups();
    expect(hasSavedGroups()).toBe(false);
  });

  it('colours by stack when every group is removed', async () => {
    await openFolder(await fixtureFolder(), environment());
    expect(settings.value.colourBy.kind).toBe('group');
    applyGroups([]);
    expect(settings.value.colourBy.kind).toBe('stack');
    expect(pointColouring.value).toBeNull();
  });
});

// U5: colour by a feature. Added 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A.
async function until(test: () => boolean, ms = 5_000): Promise<void> {
  const start = Date.now();
  while (!test()) {
    if (Date.now() - start > ms) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe('colour by a feature (U5)', () => {
  it('reads the column the first time it is chosen, keeps it, and colours the points', async () => {
    await openFolder(await fixtureFolder(), environment());
    expect(featureColumn.value).toBeNull();
    setColourBy({ kind: 'feature', name: 'Solidity' });
    expect(featureColumn.value).toMatchObject({ name: 'Solidity', state: 'loading' });
    await until(() => featureView.value !== null);
    const view = featureView.value!;
    expect(view.values).toHaveLength(132);
    expect(view.scale).toMatchObject({ kind: 'linear', percentiles: [1, 99] });
    expect(pointColouring.value).toBe(view.colouring);
    const solidity = view.values;
    setColourBy({ kind: 'feature', name: 'Area' });
    await until(() => featureView.value?.item.name === 'Area');
    setColourBy({ kind: 'feature', name: 'Solidity' });
    // Kept: no read, so it is ready at once, and the same array.
    expect(featureView.value?.values).toBe(solidity);
  });

  it('puts the feature and the clamp in the hash, and restores both from it', async () => {
    const opened = await openFolder(await fixtureFolder(), environment(`#v=1&b=${KEY}&colour=feature:Orientation&clamp=5,95`));
    expect(opened).not.toBeNull();
    expect(settings.value.colourBy).toEqual({ kind: 'feature', name: 'Orientation' });
    expect(settings.value.featureClamp).toEqual([5, 95]);
    await until(() => featureView.value !== null);
    // Orientation is cyclic: the clamp does not apply to it.
    expect(featureView.value!.scale).toEqual({ kind: 'cyclic', start: -90, period: 180 });
    setColourBy({ kind: 'feature', name: 'Area' });
    await until(() => featureView.value?.item.name === 'Area');
    expect(featureView.value!.scale).toMatchObject({ kind: 'linear', percentiles: [5, 95] });
    setFeatureClamp([0, 100]);
    expect(featureView.value!.scale).toMatchObject({ lo: Math.min(...featureView.value!.values), hi: Math.max(...featureView.value!.values) });
    expect(() => setFeatureClamp([50, 50])).toThrow(RangeError);
  });

  it('a new bundle forgets the columns read for the last one', async () => {
    await openFolder(await fixtureFolder(), environment(`#v=1&b=${KEY}&colour=feature:Area`));
    await until(() => featureView.value !== null);
    const first = featureView.value!.values;
    await openFolder(await fixtureFolder(), environment(`#v=1&b=${KEY}&colour=feature:Area`));
    expect(featureView.value).toBeNull();
    await until(() => featureView.value !== null);
    expect(featureView.value!.values).not.toBe(first);
    expect(Array.from(featureView.value!.values)).toEqual(Array.from(first));
  });
});
