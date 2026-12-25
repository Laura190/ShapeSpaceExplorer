/**
 * The viewer's shared store (ticket U1; the store design note and A's review in
 * `briefs/week-05/B-engineering-log.md`). Plain modules of Preact signals, no Context.
 *
 * **Rules for views (U2-U6):**
 * - Read the signals; change them only through this module's functions, never by assigning to a
 *   signal. The rules ("a new bundle clears the selection", the hash) then live here, once.
 * - The selection is shared by every tab. Use {@link selectedVisible} for anything computed from it
 *   (averages, overlays, exports): selected shapes hidden by a filter don't count. Show
 *   "N selected (M hidden by filters)" where it matters.
 * - Never write to a selection's `indices` (see `selection.ts`).
 * - Every tab's view stays mounted while its bundle is open, hidden with `hidden`. A hidden view's
 *   `ResizeObserver` reports 0 × 0: **never resize a canvas to 0** (it loses the WebGL drawing buffer);
 *   resize and redraw once when shown again. Run heavy work only when your tab is the active one.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1). Grew out of A's
 * `state.ts` (V1, E1), which re-exports the bundle loading from here for the check pages.
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5): colour by a
 * feature. The column is read the first time the feature is chosen and kept while the bundle is open
 * ({@link featureColumn}, {@link featureView}).
 */
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import { readPoints, type Points } from '../data/bundle';
import { checkedSource } from '../data/checked-source';
import { describeReadError } from '../data/errors';
import { forgetGroups, groupMembership, initialGroups, readBundleGroups, saveGroups, savedGroupsOrNull, storageKey, type Group, type GroupsOrigin } from '../data/groups';
import type { LocalFolder } from '../data/local-folder';
import { openLocalBundle, type DataSource } from '../data/source';
import { featureColouring, featureScale, type FeatureColouring, type FeatureScale } from '../features/colour-scale';
import { featureItems, readFeatureColumn, type FeatureItem } from '../features/features';
import { groupCategories, groupColours, NO_GROUP_COLOUR } from '../groups/colours';
import { datasetKey } from './dataset-key';
import { defaultSettings, readHash, TABS, writeHash, type TabId, type ViewSettings } from './hash';
import { checksum, emptySelection, makeSelection, selectionMask, visibleIndices, type Selection, type SelectionOrigin } from './selection';

// ---------------------------------------------------------------------------------------------
// The bundle

export type LoadState =
  | { kind: 'empty' }
  | { kind: 'loading'; folder: string }
  | {
      kind: 'ready';
      folder: string;
      source: DataSource;
      points: Points;
      readMs: number;
      /** The dataset key (`dataset-key.ts`): the hash's `b`, the recent list's key. */
      key: string;
      /** The bundle's feature column names. */
      features: string[];
      /** The bundle's features, as the manifest describes them (U5). */
      featureItems: FeatureItem[];
      /** Feature columns read so far, by name (U5): each is read once per opened bundle. */
      columns: Map<string, Float32Array>;
      /** The bundle's own `groups.json`, or `null`; what "Forget saved groups" falls back to. */
      bundleGroups: Group[] | null;
    }
  | { kind: 'error'; folder: string; message: string };

/** The open bundle. */
export const bundle = signal<LoadState>({ kind: 'empty' });

/** The ready bundle, or `null`. */
export const ready = computed(() => (bundle.value.kind === 'ready' ? bundle.value : null));

// ---------------------------------------------------------------------------------------------
// Shared state

/** What is shown: `null` means no filter on that field. */
export interface Filters {
  stacks: ReadonlySet<number> | null;
  /** Group positions in {@link groups}. */
  groups: ReadonlySet<number> | null;
  /**
   * Plan D8's cluster filter. Clusters come from affinity propagation (Phase 2); no Release 1 bundle
   * has them, so this is always `null` for now (A's review, point a).
   */
  clusters: null;
}

const NO_FILTERS: Filters = Object.freeze({ stacks: null, groups: null, clusters: null });

/** The shared selection. */
export const selection = signal<Selection>(emptySelection());
/** What is shown. */
export const filters = signal<Filters>(NO_FILTERS);
/** The groups, and where they came from (U6). */
export const groups = signal<{ groups: Group[]; origin: GroupsOrigin; problem: string | null }>({ groups: [], origin: 'none', problem: null });
/** The view settings, which the URL hash carries. */
export const settings = signal<ViewSettings>(defaultSettings(false));
/** The bundle's defaults, which the hash leaves out. */
const defaults = signal<ViewSettings>(defaultSettings(false));
/** A message about the view (for example a link for another dataset), or `null`. */
export const viewNote = signal<string | null>(null);

/** 1 for each shown shape, or `null` when nothing is filtered. */
export const visible = computed<Uint8Array | null>(() => {
  const b = ready.value;
  const f = filters.value;
  if (b === null || (f.stacks === null && f.groups === null)) return null;
  const { stack, n } = b.points;
  const mask = new Uint8Array(n).fill(1);
  if (f.stacks !== null) for (let i = 0; i < n; i++) if (!f.stacks.has(stack[i])) mask[i] = 0;
  if (f.groups !== null) {
    const inGroup = new Uint8Array(n);
    const members = groupMembership(stack, groups.value.groups).members;
    for (const g of f.groups) for (const i of members[g] ?? []) inGroup[i] = 1;
    for (let i = 0; i < n; i++) mask[i] &= inGroup[i];
  }
  return mask;
});

/** The selected shapes that are shown: sorted, the selection's own array when nothing is hidden. */
export const selectedVisible = computed<Uint32Array>(() => visibleIndices(selection.value, visible.value));

/** Selected shapes hidden by the filters. */
export const hiddenSelected = computed(() => selection.value.indices.length - selectedVisible.value.length);

/** 1 for each selected shape; built once per selection, only when a view asks. */
export const selectedMask = computed<Uint8Array>(() => selectionMask(selection.value, ready.value?.points.n ?? 0));

/** Which shapes are in which group, for the legend and the counts (U6); `null` with no bundle. */
export const membership = computed(() => {
  const b = ready.value;
  return b === null ? null : groupMembership(b.points.stack, groups.value.groups);
});

/** The group palette chosen (R5): MATLAB's by default, or Okabe-Ito; a computed so colours rebuild only when it changes. */
export const paletteName = computed(() => settings.value.palette);

/** Each group's colour, in order (the chosen palette unless a group has its own), and "no group" last. */
export const groupPalette = computed(() => [...groupColours(groups.value.groups, paletteName.value), NO_GROUP_COLOUR]);

/**
 * What the points are coloured by, alone: a computed string, so {@link pointColouring} is rebuilt only
 * when it changes, not when another setting does. *Added 2026-12-23 by Claude (Opus 5.5,
 * claude-opus-5-5) as A, review of #87.*
 */
const colourKind = computed(() => settings.value.colourBy.kind);

/**
 * The points' colouring when colouring by group (category = the last group listing the shape's stack,
 * as MATLAB paints; "no group" last) or by a feature (U5), or `null` for the scatter's own stack
 * colours.
 */
export const pointColouring = computed<{ category: Float32Array; colours: string[] } | null>(() => {
  const b = ready.value;
  if (b === null) return null;
  // A feature: its colours once the column is read (stack colours until then).
  if (colourKind.value === 'feature') return featureView.value?.colouring ?? null;
  if (colourKind.value !== 'group') return null;
  return groupCategories(b.points.stack, groups.value.groups, paletteName.value);
});

/** The feature the points are coloured by, or `null` (U5). */
export const featureName = computed(() => {
  const c = settings.value.colourBy;
  return c.kind === 'feature' ? c.name : null;
});

/** The clamp setting alone, so a camera move doesn't recompute the colours. */
const featureClamp = computed(() => settings.value.featureClamp);

/** The chosen feature's column: being read, read, or failed (U5). `of` is the bundle it belongs to. */
export type FeatureColumnState =
  | { of: Extract<LoadState, { kind: 'ready' }>; name: string; state: 'loading' }
  | { of: Extract<LoadState, { kind: 'ready' }>; name: string; state: 'ready'; values: Float32Array }
  | { of: Extract<LoadState, { kind: 'ready' }>; name: string; state: 'error'; message: string };

/** The chosen feature's column, or `null` before one is chosen. */
export const featureColumn = signal<FeatureColumnState | null>(null);

/** What the feature colouring shows (U5): the feature, its values, the scale and the points' colours. */
export interface FeatureView {
  item: FeatureItem;
  values: Float32Array;
  scale: FeatureScale;
  colouring: FeatureColouring;
}

/** The feature colouring, once the chosen feature's column is read; otherwise `null`. */
export const featureView = computed<FeatureView | null>(() => {
  const b = ready.value;
  const name = featureName.value;
  const column = featureColumn.value;
  if (b === null || name === null || column === null || column.of !== b || column.name !== name || column.state !== 'ready') return null;
  const item = b.featureItems.find((i) => i.name === name);
  if (item === undefined) return null;
  const scale = featureScale(column.values, item.period, featureClamp.value);
  return { item, values: column.values, scale, colouring: featureColouring(column.values, scale) };
});

// Reads the chosen feature's column the first time it is chosen (from the menu or a URL), and keeps it.
effect(() => {
  const b = ready.value;
  const name = featureName.value;
  if (b === null || name === null) return;
  untracked(() => void loadFeature(b, name));
});

/**
 * Makes {@link featureColumn} hold a feature's column, reading it if this bundle hasn't yet.
 *
 * @param b - The open bundle.
 * @param name - The feature.
 */
async function loadFeature(b: Extract<LoadState, { kind: 'ready' }>, name: string): Promise<void> {
  const shown = featureColumn.peek();
  if (shown !== null && shown.of === b && shown.name === name && shown.state !== 'error') return;
  const kept = b.columns.get(name);
  if (kept !== undefined) {
    featureColumn.value = { of: b, name, state: 'ready', values: kept };
    return;
  }
  const item = b.featureItems.find((i) => i.name === name);
  if (item === undefined) {
    featureColumn.value = { of: b, name, state: 'error', message: `This bundle has no feature ${name}.` };
    return;
  }
  featureColumn.value = { of: b, name, state: 'loading' };
  let next: FeatureColumnState;
  try {
    const values = await readFeatureColumn(b.source, item);
    b.columns.set(name, values);
    next = { of: b, name, state: 'ready', values };
  } catch (error) {
    next = { of: b, name, state: 'error', message: describeError(error) };
  }
  // Still wanted? Another bundle or feature may have been chosen while it was read.
  if (ready.peek() === b && featureName.peek() === name) featureColumn.value = next;
}

/** Why each tab is disabled, or `null` when it can be used. */
export const tabProblems = computed<Record<TabId, string | null>>(() => {
  const b = ready.value;
  if (b === null) return { explorer: 'Open a bundle first', slicer: 'Open a bundle first', tracks: 'Open a bundle first' };
  const layers = b.points.manifest.layers;
  const shapes = layers.shapes === undefined ? 'This bundle has no outlines (shapes layer)' : null;
  return { explorer: shapes, slicer: shapes, tracks: layers.tracks === undefined ? 'This bundle has no tracks layer' : null };
});

/** The tab shown: the chosen one, or the first that can be used. */
export const activeTab = computed<TabId>(() => {
  const problems = tabProblems.value;
  const chosen = settings.value.tab;
  if (problems[chosen] === null) return chosen;
  return TABS.find((t) => problems[t] === null) ?? chosen;
});

// ---------------------------------------------------------------------------------------------
// Changing the state

let selectionSum: number | null = null;

/**
 * Selects shapes, replacing the selection.
 *
 * @param indices - 0-based; a sorted, unique `Uint32Array` is taken over without a copy. Don't write
 * to it afterwards.
 * @param origin - Where the selection came from.
 * @throws `RangeError` if no bundle is open or an index is not one of its shapes.
 */
export function select(indices: ArrayLike<number>, origin: SelectionOrigin): void {
  const b = ready.value;
  if (b === null) throw new RangeError('No bundle is open');
  checkUntouched();
  const next = makeSelection(indices, origin, b.points.n);
  if (import.meta.env.DEV) selectionSum = checksum(next.indices);
  selection.value = next;
}

/** Clears the selection. */
export function clearSelection(): void {
  checkUntouched();
  selectionSum = null;
  selection.value = emptySelection();
}

/** In development: fails loudly if a view wrote to the current selection's indices. */
function checkUntouched(): void {
  if (import.meta.env.DEV && selectionSum !== null && checksum(selection.value.indices) !== selectionSum) {
    console.error('A view wrote to the shared selection; selections must not be changed (store.ts).');
  }
}

/**
 * Changes the filters. The selection is kept.
 *
 * @param change - The fields to change.
 */
export function setFilters(change: Partial<Omit<Filters, 'clusters'>>): void {
  filters.value = Object.freeze({ ...filters.value, ...change });
}

/**
 * Colours the points by stack, group or a feature (U5: the feature's column is read the first time).
 *
 * @param colourBy - What to colour by.
 */
export function setColourBy(colourBy: ViewSettings['colourBy']): void {
  settings.value = { ...settings.value, colourBy };
}

/**
 * Sets the percentiles a feature's colours are clamped to (U5).
 *
 * @param clamp - Low and high percentile, 0 ≤ low < high ≤ 100.
 * @throws `RangeError` for any other pair.
 */
export function setFeatureClamp(clamp: [number, number]): void {
  const [lo, hi] = clamp;
  if (!(lo >= 0 && lo < hi && hi <= 100)) throw new RangeError(`A clamp needs 0 ≤ low < high ≤ 100, not ${lo} and ${hi}`);
  settings.value = { ...settings.value, featureClamp: [lo, hi] };
}

/**
 * Shows a tab.
 *
 * @param tab - The tab. A disabled one is remembered but not shown.
 */
export function setTab(tab: TabId): void {
  settings.value = { ...settings.value, tab };
}

/**
 * Changes view settings (U2-U5 call this for their part).
 *
 * @param change - A function from the current settings to the new ones; return a new object.
 */
export function updateSettings(change: (current: ViewSettings) => ViewSettings): void {
  settings.value = change(settings.value);
}

/**
 * Replaces the groups.
 *
 * @param next - The groups.
 * @param origin - Where they came from.
 */
export function setGroups(next: Group[], origin: GroupsOrigin): void {
  batch(() => {
    groups.value = { groups: next, origin, problem: null };
    // No groups left: colour by stack, not by an empty legend (A's review of #87, note b).
    if (next.length === 0 && settings.value.colourBy.kind === 'group') setColourBy({ kind: 'stack' });
    // Group positions change meaning with new groups: drop a group filter.
    if (filters.value.groups !== null) setFilters({ groups: null });
  });
}

/**
 * Uses edited groups for this visit, without saving them (the U6 editor's "Apply").
 *
 * @param next - Groups that pass `checkGroups`.
 */
export function applyGroups(next: Group[]): void {
  setGroups(next, 'edited');
}

/**
 * Saves groups in this browser for the open dataset, and uses them (U6's "Save").
 *
 * @param next - Groups that pass `checkGroups`.
 * @throws `Error` if no bundle is open or the browser refuses storage; `GroupError` for bad groups;
 * `QuotaExceededError` when storage is full.
 */
export function saveGroupsInBrowser(next: Group[]): void {
  const b = ready.value;
  if (b === null) throw new Error('No bundle is open');
  if (storage === null) throw new Error('This browser does not allow saving (storage is blocked)');
  saveGroups(storage, b.points.manifest.dataset.id, next);
  setGroups(next, 'saved');
}

/**
 * Whether this browser holds saved groups for the open dataset, whatever groups are in use (after
 * Save then Apply they are `edited`, but the saved ones are still there to forget). *Added
 * 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B (A's review of #87, note a).*
 *
 * @returns `true` if there is a saved entry, good or bad.
 */
export function hasSavedGroups(): boolean {
  const b = ready.value;
  if (b === null || storage === null) return false;
  try {
    return storage.getItem(storageKey(b.points.manifest.dataset.id)) !== null;
  } catch {
    return false;
  }
}

/**
 * Forgets the open dataset's saved groups, and goes back to the bundle's own, or the defaults.
 */
export function forgetSavedGroups(): void {
  const b = ready.value;
  if (b === null) return;
  if (storage !== null) forgetGroups(storage, b.points.manifest.dataset.id);
  const start = initialGroups(b.points.manifest, b.bundleGroups, null);
  setGroups(start.groups, start.origin);
}

// ---------------------------------------------------------------------------------------------
// Opening a bundle

let current: AbortController | null = null;
/** Where the open bundle's groups are saved (`localStorage`), or `null` if the browser refuses it. */
let storage: StoreEnvironment['storage'] = null;

/** Where the store reads the hash and saved groups; tests replace it. */
export interface StoreEnvironment {
  location: Pick<Location, 'hash'>;
  history: Pick<History, 'replaceState'>;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

const browserEnvironment = (): StoreEnvironment => ({
  location: window.location,
  history: window.history,
  storage: safeLocalStorage(),
});

/**
 * Opens the bundle in a folder the user chose, reads its points and groups, and applies the URL hash.
 * A read still running for a folder opened earlier is cancelled. The selection and filters are cleared.
 *
 * @param folder - The opened folder.
 * @param env - Where the hash and saved groups are (the browser's by default).
 * @returns The opened bundle, or `null` if it failed or was replaced by a later call.
 */
export async function openFolder(folder: LocalFolder, env: StoreEnvironment = browserEnvironment()): Promise<Extract<LoadState, { kind: 'ready' }> | null> {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  const { signal } = controller;
  bundle.value = { kind: 'loading', folder: folder.name };
  const started = performance.now();
  try {
    // Every file is checked against the manifest's sha256 at its first read (R3; data/checked-source.ts).
    const source = await checkedSource(await openLocalBundle(folder, signal), signal);
    const points = await readPoints(source, signal);
    const { manifest } = points;
    const [key, bundleGroups] = await Promise.all([
      datasetKey(manifest.dataset.id, manifest.dataset.revision),
      readBundleGroups(source, manifest, signal),
    ]);
    if (signal.aborted) return null;
    const saved = env.storage === null ? { groups: null, problem: null } : savedGroupsOrNull(env.storage, manifest.dataset.id);
    const start = initialGroups(manifest, bundleGroups, saved.groups);
    const items = featureItems(manifest);
    const features = items.map((i) => i.name);
    const openDefaults = defaultSettings(start.groups.length > 0);
    const fromHash = readHash(env.location.hash, { key, features, defaults: openDefaults });
    const state = { kind: 'ready' as const, folder: folder.name, source, points, readMs: performance.now() - started, key, features, featureItems: items, columns: new Map<string, Float32Array>(), bundleGroups };
    storage = env.storage;
    batch(() => {
      clearSelection();
      filters.value = NO_FILTERS;
      groups.value = { ...start, problem: saved.problem };
      defaults.value = openDefaults;
      settings.value = fromHash.settings;
      viewNote.value = fromHash.note;
      bundle.value = state;
    });
    env.history.replaceState(null, '', writeHash(settings.value, key, defaults.value));
    return state;
  } catch (error) {
    if (signal.aborted) return null;
    bundle.value = { kind: 'error', folder: folder.name, message: describeError(error) };
    return null;
  }
}

/**
 * Keeps the URL hash in step with the view settings: at most one write per animation frame, with
 * `replaceState`, so dragging a slider adds no history entries. A hash the user edits is applied.
 *
 * @param win - The window.
 * @returns A function that stops it.
 */
export function syncHash(win: Window = window): () => void {
  let frame: number | null = null;
  let last = '';
  const stopEffect = effect(() => {
    const b = ready.value;
    const s = settings.value;
    const d = defaults.value;
    if (b === null) return;
    const hash = writeHash(s, b.key, d);
    if (hash === last) return;
    last = hash;
    if (frame !== null) return;
    frame = win.requestAnimationFrame(() => {
      frame = null;
      if (win.location.hash !== last) win.history.replaceState(null, '', last);
    });
  });
  const onHashChange = (): void => {
    const b = ready.value;
    if (b === null || win.location.hash === last) return;
    const read = readHash(win.location.hash, { key: b.key, features: b.features, defaults: defaults.value });
    batch(() => {
      settings.value = read.settings;
      viewNote.value = read.note;
    });
  };
  win.addEventListener('hashchange', onHashChange);
  return () => {
    stopEffect();
    win.removeEventListener('hashchange', onHashChange);
    if (frame !== null) win.cancelAnimationFrame(frame);
  };
}

/**
 * Shows a problem to the person who opened the folder: bundle problems as worded, others with their cause.
 * *Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5) as A (ticket R3): read problems are worded by
 * `data/errors.ts`, the same in every view.*
 */
export function describeError(error: unknown): string {
  const read = describeReadError(error);
  if (read !== null) return read;
  if (error instanceof Error) {
    if (error.name === 'GroupError') return error.message;
    return `Could not read the bundle: ${error.message}`;
  }
  return `Could not read the bundle: ${String(error)}`;
}

/** `localStorage`, or `null` where reading it throws (blocked storage). */
function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
