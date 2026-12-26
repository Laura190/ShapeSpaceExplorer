/**
 * The URL hash (ticket U1): view settings only, never data (the store design note, §3, and A's review).
 *
 * `#v=1&b=<dataset key>&tab=slicer&xs=5&ys=5&eq=0&colour=group&pal=okabe-ito&clamp=<lo>,<hi>&cam=<x>,<y>,<zoom>&ax=<f1>,<f2>&sel=rect&trk=<track id>,<frame>`
 *
 * - **Never here:** shape indices, selections, group definitions, feature values, file or folder
 *   names, or the dataset's id or title.
 * - `b` is the {@link datasetKey}. A hash with another `b` is ignored, with a note. A hash with no `b`
 *   applies (a hand-written `#tab=slicer` works), except for the **dataset-bound** settings: `cam`,
 *   `trk`, and a feature name (`colour=feature:…`, `ax`) that this bundle does not have. Those apply
 *   only when `b` matches.
 * - Unknown keys are ignored. A bad value falls back to that setting's default, and the others still
 *   apply.
 * - Settings equal to their default are left out, so the hash stays short.
 * - `clamp` is the feature colouring's percentile clamp (U5), two numbers with 0 ≤ lo < hi ≤ 100.
 *   It is not dataset-bound: percentiles mean the same for any bundle.
 * - `cam` and `ax` are reserved for U2 (A): parsed and written here, used there. `cam` is the centre in
 *   the scatter's normalised coordinates, with decimals that grow with the zoom, and the zoom.
 * - `sel` is the Explorer's selection tool: `rect` for the rectangle (brush); the lasso, the default,
 *   is left out. Not dataset-bound.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket U5): `clamp`.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B (ticket R5): `pal`, the group palette.
 * Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8, §8 line 2): `sel`.
 */
import type { GroupPaletteName } from '../groups/colours';

/** The hash format's version. */
export const HASH_VERSION = 1;

/** The tabs, in order. */
export const TABS = ['explorer', 'slicer', 'tracks'] as const;
export type TabId = (typeof TABS)[number];

/** What the points are coloured by. */
export type ColourBy = { kind: 'stack' } | { kind: 'group' } | { kind: 'feature'; name: string };

/**
 * The scatter's camera: its centre in the scatter's normalised coordinates (the data's bounding box
 * mapped to [-1, 1], as regl-scatterplot's camera uses them; `normalisePositions`), and its zoom.
 * *Changed 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as A, review of #81:* not data units, so
 * the centre's precision can follow the zoom ({@link writeHash}).
 */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

/** The Explorer's selection tool: a freehand lasso, or a rectangle (MATLAB's data brush). Both are a shift-drag. */
export type SelectTool = 'lasso' | 'rectangle';

/** Every view setting the hash carries. */
export interface ViewSettings {
  tab: TabId;
  colourBy: ColourBy;
  /** The group palette (R5), hash `pal`: MATLAB's by default, or Okabe-Ito. Not dataset-bound. */
  palette: GroupPaletteName;
  /** The percentiles a feature's colours are clamped to (U5): the 1st and 99th by default. */
  featureClamp: [number, number];
  explorer: { camera: Camera | null; axes: [string, string] | null; tool: SelectTool };
  /**
   * `equalAxes`: one scale for both scatter axes (MATLAB's `axes_equal`), hash `eq`. *Added 2026-12-24
   * by Claude (Opus 5.5, claude-opus-5-5) as B (A's review of #98: a reload kept no state for it).*
   */
  slicer: { xSlices: number; ySlices: number; equalAxes: boolean };
  /**
   * The Track Viewer's track (its id: the entry, 0-based, as `tracks/index.json`) and frame (0-based).
   * *Changed 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5) as B (U4):* the id, not stack and cell,
   * because two entries can share a stack and cell (BUNDLE_FORMAT §7.1). `trk` is dataset-bound, so an
   * id is only read with its own dataset. An old three-number `trk` falls back to no track.
   */
  tracks: { track: number; frame: number } | null;
}

/** Most slices on one axis (the Slicer's control allows 1 to this). */
export const MAX_SLICES = 50;

/**
 * The settings a bundle opens with.
 *
 * @param hasGroups - Whether the bundle has groups (then points are coloured by group).
 * @returns Fresh defaults.
 */
export function defaultSettings(hasGroups: boolean): ViewSettings {
  return {
    tab: 'explorer',
    colourBy: hasGroups ? { kind: 'group' } : { kind: 'stack' },
    palette: 'matlab',
    featureClamp: [1, 99],
    explorer: { camera: null, axes: null, tool: 'lasso' },
    slicer: { xSlices: 5, ySlices: 5, equalAxes: true },
    tracks: null,
  };
}

/** What the bundle offers, for checking a hash against it. */
export interface HashContext {
  /** This bundle's dataset key. */
  key: string;
  /** Its feature column names. */
  features: readonly string[];
  /** Its defaults ({@link defaultSettings}). */
  defaults: ViewSettings;
}

/** What {@link readHash} gives. */
export interface ReadHash {
  settings: ViewSettings;
  /** Something to tell the user, or `null`. */
  note: string | null;
}

/** The note shown when a link was made for another dataset. */
export const OTHER_DATASET_NOTE = 'This link was for a different dataset, so its view settings were not applied.';

/**
 * Reads view settings from a hash.
 *
 * @param hash - `location.hash`, with or without the `#`.
 * @param context - The open bundle.
 * @returns The settings (defaults where the hash says nothing, or says something invalid), and a note
 * if the hash was for another dataset or a newer viewer.
 */
export function readHash(hash: string, context: HashContext): ReadHash {
  const { defaults } = context;
  const settings = structuredClone(defaults);
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  if ([...params.keys()].length === 0) return { settings, note: null };
  const version = params.get('v');
  if (version !== null && version !== String(HASH_VERSION)) {
    return { settings, note: `This link was made by a newer version of the viewer (format ${version}), so its view settings were not applied.` };
  }
  const b = params.get('b');
  if (b !== null && b !== context.key) return { settings, note: OTHER_DATASET_NOTE };
  const sameDataset = b === context.key;
  // A feature name applies only if this bundle has the column, `b` or not: a name it lacks could only
  // be used with the dataset it came from (A's review, Q3), and that dataset is this one only if `b`
  // matched, in which case the bundle has it.
  const known = (name: string): boolean => name !== '' && context.features.includes(name);

  const tab = params.get('tab');
  if (tab !== null && (TABS as readonly string[]).includes(tab)) settings.tab = tab as TabId;

  const colour = params.get('colour');
  if (colour === 'stack' || colour === 'group') settings.colourBy = { kind: colour };
  else if (colour?.startsWith('feature:') === true) {
    const name = colour.slice('feature:'.length);
    if (known(name)) settings.colourBy = { kind: 'feature', name };
  }

  const pal = params.get('pal');
  if (pal === 'matlab' || pal === 'okabe-ito') settings.palette = pal;
  const clamp = numbers(params.get('clamp'), 2);
  if (clamp !== null && clamp[0] >= 0 && clamp[0] < clamp[1] && clamp[1] <= 100) settings.featureClamp = [clamp[0], clamp[1]];

  settings.slicer.xSlices = intIn(params.get('xs'), 1, MAX_SLICES) ?? defaults.slicer.xSlices;
  settings.slicer.ySlices = intIn(params.get('ys'), 1, MAX_SLICES) ?? defaults.slicer.ySlices;
  const eq = params.get('eq');
  if (eq === '0' || eq === '1') settings.slicer.equalAxes = eq === '1';
  const sel = params.get('sel');
  if (sel === 'rect' || sel === 'lasso') settings.explorer.tool = sel === 'rect' ? 'rectangle' : 'lasso';

  if (sameDataset) {
    const cam = numbers(params.get('cam'), 3);
    if (cam !== null && cam[2] > 0) settings.explorer.camera = { x: cam[0], y: cam[1], zoom: cam[2] };
    const trk = numbers(params.get('trk'), 2);
    if (trk !== null && trk.every((v) => Number.isInteger(v) && v >= 0)) settings.tracks = { track: trk[0], frame: trk[1] };
  }
  const ax = params.get('ax')?.split(',');
  if (ax?.length === 2 && ax.every(known)) {
    settings.explorer.axes = [ax[0], ax[1]];
  }
  return { settings, note: null };
}

/**
 * Writes view settings as a hash.
 *
 * @param settings - The current settings.
 * @param key - The bundle's dataset key.
 * @param defaults - The bundle's defaults: settings equal to them are left out.
 * @returns The hash, starting with `#`.
 */
export function writeHash(settings: ViewSettings, key: string, defaults: ViewSettings): string {
  const params = new URLSearchParams({ v: String(HASH_VERSION), b: key, tab: settings.tab });
  const colour = settings.colourBy.kind === 'feature' ? `feature:${settings.colourBy.name}` : settings.colourBy.kind;
  const defaultColour = defaults.colourBy.kind === 'feature' ? `feature:${defaults.colourBy.name}` : defaults.colourBy.kind;
  if (colour !== defaultColour) params.set('colour', colour);
  if (settings.palette !== defaults.palette) params.set('pal', settings.palette);
  const [lo, hi] = settings.featureClamp;
  if (lo !== defaults.featureClamp[0] || hi !== defaults.featureClamp[1]) params.set('clamp', `${lo},${hi}`);
  if (settings.slicer.xSlices !== defaults.slicer.xSlices) params.set('xs', String(settings.slicer.xSlices));
  if (settings.slicer.ySlices !== defaults.slicer.ySlices) params.set('ys', String(settings.slicer.ySlices));
  if (settings.slicer.equalAxes !== defaults.slicer.equalAxes) params.set('eq', settings.slicer.equalAxes ? '1' : '0');
  const cam = settings.explorer.camera;
  if (cam !== null) {
    // The view is 2 / zoom wide, so 3 + ⌈log10 zoom⌉ decimals put the centre within 1/2,000 of it at
    // any zoom (A's review of #81: 4 significant figures drifted by much of the view when zoomed in).
    const decimals = 3 + Math.max(0, Math.ceil(Math.log10(cam.zoom)));
    params.set('cam', [fixed(cam.x, decimals), fixed(cam.y, decimals), precise(cam.zoom, 3)].join(','));
  }
  if (settings.explorer.axes !== null) params.set('ax', settings.explorer.axes.join(','));
  if (settings.explorer.tool !== defaults.explorer.tool) params.set('sel', settings.explorer.tool === 'rectangle' ? 'rect' : 'lasso');
  const trk = settings.tracks;
  if (trk !== null) params.set('trk', `${trk.track},${trk.frame}`);
  // URLSearchParams writes `,` and `:` as %2C and %3A; both are allowed in a fragment, so keep them readable.
  return `#${params.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}

/** An integer in `[lo, hi]`, or `null`. */
function intIn(text: string | null, lo: number, hi: number): number | null {
  if (text === null || !/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= lo && n <= hi ? n : null;
}

/** Exactly `count` finite numbers separated by commas, or `null`. */
function numbers(text: string | null, count: number): number[] | null {
  if (text === null) return null;
  const parts = text.split(',');
  if (parts.length !== count || parts.some((p) => p.trim() === '')) return null;
  const values = parts.map(Number);
  return values.every(Number.isFinite) ? values : null;
}

/** `x` to `decimals` places, as short text (no trailing zeros, no `-0`). */
function fixed(x: number, decimals: number): string {
  return String(Number(x.toFixed(Math.min(decimals, 100))) + 0);
}

/** `x` to `digits` significant figures, as short text. */
function precise(x: number, digits: number): string {
  return String(Number(x.toPrecision(digits)));
}
