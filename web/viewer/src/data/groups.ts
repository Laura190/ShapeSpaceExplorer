/**
 * Groups: named lists of stacks (ticket U6, the data layer; the editor and legend come with U1).
 *
 * A group is a name and a list of stack labels, as in MATLAB's `groups.mat` and the bundle's
 * `groups.json` (BUNDLE_FORMAT §9). A shape is in a group when its stack is in the list, as
 * `Utilities/getIndicesForGroup.m` decides: it matches each shape's `Stack_number` against the list,
 * so stack labels that several entries share, and stacks with no shapes, need no special case.
 *
 * Groups come from, in this order: the user's saved groups for the dataset (`localStorage`), the
 * bundle's `groups.json`, Experiment 1's defaults, or none.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import type { Manifest } from './bundle';
import { FileNotFoundError, type DataSource } from './source';

/** One group, as in `groups.json`. */
export interface Group {
  /** Shown in the legend and the CSV header; not empty, and unique among the groups. */
  name: string;
  /** Stack labels, increasing, without repeats, each 0 to 65,535. */
  stacks: number[];
  /** Optional `#rrggbb`; the viewer picks a palette colour when there is none. */
  colour?: string;
}

/**
 * Where a set of groups came from (see {@link initialGroups}). `edited`: changed in the editor and
 * applied, not saved. *`edited` added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B (U6 editor).*
 */
export type GroupsOrigin = 'saved' | 'bundle' | 'defaults' | 'none' | 'edited';

/** Bad group input, worded for the person who typed or imported it. */
export class GroupError extends Error {
  override name = 'GroupError';
}

/** The largest stack label: `points/stack.u16` holds 16-bit labels. */
export const MAX_STACK = 65_535;

/** Experiment 1's dataset id in its manifest. */
export const EXPERIMENT1_ID = 'sse-experiment-1';

/**
 * Experiment 1's published groups (plan G7, confirmed by the client on 2026-12-21; no colours). The
 * converter's `EXPERIMENT1_GROUPS` in `model.py` is the same.
 */
export const EXPERIMENT1_GROUPS: readonly Group[] = Object.freeze([
  { name: 'siKif1C', stacks: range(1, 45) },
  { name: 'siControl', stacks: range(46, 88) },
]);

function range(lo: number, hi: number): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
}

// ---------------------------------------------------------------------------------------------
// Ranges such as "1-45, 50"

/**
 * Reads stack ranges such as `1-45, 50`, as the converter's `parse_ranges` does.
 *
 * @remarks
 * Parts are separated by commas; empty parts are skipped. Each part is `N` or `N-M`, with spaces
 * allowed around the dash. The result is sorted, without repeats. Two checks the converter makes
 * elsewhere are made here too, so the editor can say so at once: a label above 65,535 is refused
 * (the converter's writer refuses it), and so is a range with more labels than that.
 *
 * @param text - What the user typed.
 * @returns The stack labels, increasing, without repeats.
 * @throws {@link GroupError} for a part that is not `N` or `N-M`, a range that ends before it
 * starts, a label above 65,535, or no stacks at all.
 */
export function parseRanges(text: string): number[] {
  const out = new Set<number>();
  for (const raw of text.split(',')) {
    const part = raw.trim();
    if (part === '') continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (m === null) throw new GroupError(`Stack range "${part}": expected N or N-M, for example 1-45`);
    const lo = Number(m[1]);
    const hi = Number(m[2] ?? m[1]);
    if (hi < lo) throw new GroupError(`Stack range "${part}": the end is before the start`);
    if (hi > MAX_STACK) throw new GroupError(`Stack range "${part}": stack numbers go up to ${MAX_STACK}`);
    for (let s = lo; s <= hi; s++) out.add(s);
  }
  if (out.size === 0) throw new GroupError(`No stacks in "${text}"`);
  return [...out].sort((a, b) => a - b);
}

/**
 * Writes stack labels as ranges, for the editor: `[1, 2, 3, 5]` becomes `1-3, 5`.
 *
 * @param stacks - Stack labels, increasing, without repeats.
 * @returns Text that {@link parseRanges} reads back as the same labels.
 */
export function formatRanges(stacks: readonly number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < stacks.length; ) {
    let j = i;
    while (j + 1 < stacks.length && stacks[j + 1] === stacks[j] + 1) j++;
    parts.push(j === i ? `${stacks[i]}` : `${stacks[i]}-${stacks[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

// ---------------------------------------------------------------------------------------------
// Checking, reading and writing groups.json

/**
 * Checks groups against BUNDLE_FORMAT §9, as the converter's `check_groups` does, and more.
 *
 * @remarks
 * As the converter: stacks increasing without repeats, and each stack in at most one group (the
 * problem names the stack and both groups). Also checked here: a name that is empty or used twice,
 * compared without leading and trailing spaces (the legend and the CSV header would be ambiguous;
 * the converter does not check this), stack
 * labels that are not integers from 0 to 65,535, an empty list, and a colour that is not `#rrggbb`.
 *
 * @param groups - The groups to check.
 * @returns The problems found, in the groups' order; empty when the groups are fine.
 */
export function checkGroups(groups: readonly Group[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  // Stack -> index of the first group listing it. By index, not name, so two groups with the same
  // name are still told apart (A's review of #68).
  const owner = new Map<number, number>();
  groups.forEach((g, index) => {
    const label = JSON.stringify(g.name);
    // Names are compared trimmed: "siKif1C" and "siKif1C " would look the same in the legend.
    const name = g.name.trim();
    if (name === '') problems.push('A group has no name');
    else if (names.has(name)) problems.push(`Two groups are called ${JSON.stringify(name)}`);
    names.add(name);
    if (g.stacks.length === 0) problems.push(`Group ${label} has no stacks`);
    if (g.stacks.some((s) => !Number.isInteger(s) || s < 0 || s > MAX_STACK)) {
      problems.push(`Group ${label}: stack numbers must be whole numbers from 0 to ${MAX_STACK}`);
    }
    if (g.stacks.some((s, k) => k > 0 && s <= g.stacks[k - 1])) {
      problems.push(`Group ${label}: stacks are not increasing without repeats`);
    }
    for (const s of new Set(g.stacks)) {
      const first = owner.get(s);
      if (first === undefined) owner.set(s, index);
      else problems.push(`Stack ${s} is in groups ${JSON.stringify(groups[first].name)} and ${label}`);
    }
    if (g.colour !== undefined && !/^#[0-9a-fA-F]{6}$/.test(g.colour)) {
      problems.push(`Group ${label}: colour ${JSON.stringify(g.colour)} is not #rrggbb`);
    }
  });
  return problems;
}

/**
 * Reads `groups.json` text: from a bundle, or a file the user imports.
 *
 * @remarks
 * Follows `groups.schema.json`. Keys it does not know are ignored (BUNDLE_FORMAT §10), and so is
 * whether a colour is upper or lower case. The groups are then checked with {@link checkGroups}.
 *
 * @param text - The file's text.
 * @param what - What to call the file in messages.
 * @returns The groups, in the file's order.
 * @throws {@link GroupError} if the text is not valid JSON, does not have the format's shape, or
 * fails {@link checkGroups} (all the problems are listed).
 */
export function parseGroupsJson(text: string, what = 'groups.json'): Group[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new GroupError(`${what} is not valid JSON.`);
  }
  const list = isObject(data) ? data.groups : undefined;
  if (!Array.isArray(list)) throw new GroupError(`${what} has no "groups" list.`);
  const groups = list.map((item: unknown, k): Group => {
    if (!isObject(item) || typeof item.name !== 'string' || !Array.isArray(item.stacks) || !item.stacks.every((s) => typeof s === 'number')) {
      throw new GroupError(`${what}: group ${k + 1} needs a "name" (text) and "stacks" (a list of numbers).`);
    }
    if (item.colour !== undefined && typeof item.colour !== 'string') throw new GroupError(`${what}: group ${k + 1}'s "colour" is not text.`);
    const g: Group = { name: item.name, stacks: item.stacks };
    if (item.colour !== undefined) g.colour = item.colour;
    return g;
  });
  const problems = checkGroups(groups);
  if (problems.length > 0) throw new GroupError(`${what}: ${problems.join('; ')}.`);
  return groups;
}

/**
 * Writes groups as `groups.json` text, for export (and so for the converter's `--groups`).
 *
 * @param groups - Groups that pass {@link checkGroups}.
 * @returns The file's text: two-space indent, one stack list per line, a final newline.
 * @throws {@link GroupError} if the groups fail {@link checkGroups}.
 */
export function groupsToJson(groups: readonly Group[]): string {
  const problems = checkGroups(groups);
  if (problems.length > 0) throw new GroupError(problems.join('; '));
  const lines = groups.map((g) => {
    const colour = g.colour === undefined ? '' : `, "colour": ${JSON.stringify(g.colour)}`;
    return `    { "name": ${JSON.stringify(g.name)}, "stacks": [${g.stacks.join(', ')}]${colour} }`;
  });
  return `{\n  "groups": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/**
 * Reads the bundle's `groups.json`, if its manifest lists one.
 *
 * @param source - The bundle.
 * @param manifest - Its manifest.
 * @param signal - Cancels the read.
 * @returns The groups, or `null` when the bundle has none.
 * @throws {@link GroupError} if the file is listed but missing or not valid.
 */
export async function readBundleGroups(source: DataSource, manifest: Manifest, signal?: AbortSignal): Promise<Group[] | null> {
  const layer = manifest.layers.groups;
  if (layer === undefined) return null;
  const path = isObject(layer) && isObject(layer.file) && typeof layer.file.path === 'string' ? layer.file.path : 'groups.json';
  let bytes: ArrayBuffer;
  try {
    bytes = await source.readFile(path, signal);
    if (isObject(layer) && isObject(layer.file) && typeof layer.file.bytes === 'number' && bytes.byteLength !== layer.file.bytes) {
      throw new GroupError(`${path} is ${bytes.byteLength} bytes but the manifest says ${layer.file.bytes}: the file is incomplete or from another bundle.`);
    }
  } catch (error) {
    if (error instanceof FileNotFoundError) throw new GroupError(`The manifest lists ${path}, but the bundle has no such file.`);
    throw error;
  }
  return parseGroupsJson(new TextDecoder().decode(bytes), path);
}

// ---------------------------------------------------------------------------------------------
// Saved groups (localStorage)

/** What {@link saveGroups} needs of `localStorage`; tests pass a Map-backed one. */
export type GroupStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * The `localStorage` key for a dataset's saved groups.
 *
 * @param datasetId - The manifest's `dataset.id`.
 * @returns The key.
 */
export function storageKey(datasetId: string): string {
  return `sse-viewer.groups.v1.${datasetId}`;
}

/**
 * Saves a dataset's groups, as `groups.json` text.
 *
 * @param storage - `localStorage`, or a stand-in.
 * @param datasetId - The manifest's `dataset.id`.
 * @param groups - Groups that pass {@link checkGroups}.
 * @throws {@link GroupError} if the groups fail {@link checkGroups}; whatever `setItem` throws
 * (a `QuotaExceededError` when storage is full).
 */
export function saveGroups(storage: GroupStorage, datasetId: string, groups: readonly Group[]): void {
  storage.setItem(storageKey(datasetId), groupsToJson(groups));
}

/**
 * Loads a dataset's saved groups.
 *
 * @param storage - `localStorage`, or a stand-in.
 * @param datasetId - The manifest's `dataset.id`.
 * @returns The groups, or `null` if none are saved.
 * @throws {@link GroupError} if what is saved is not valid groups.
 */
export function loadGroups(storage: GroupStorage, datasetId: string): Group[] | null {
  const text = storage.getItem(storageKey(datasetId));
  return text === null ? null : parseGroupsJson(text, 'The saved groups');
}

/**
 * Loads a dataset's saved groups for the viewer when a bundle opens: like {@link loadGroups}, but a
 * bad entry (an older format, a hand edit, a value cut short) or a storage the browser refuses
 * gives a problem instead of an error, so the bundle still opens with its own groups or the
 * defaults, and the viewer can offer to forget the bad entry. *Added 2026-12-23 by Claude (Opus 5.5,
 * `claude-opus-5-5`) as B (A's review of #68, point 1).*
 *
 * @param storage - `localStorage`, or a stand-in.
 * @param datasetId - The manifest's `dataset.id`.
 * @returns The groups (or `null` if none are saved or they could not be read), and the problem
 * (or `null`).
 */
export function savedGroupsOrNull(storage: GroupStorage, datasetId: string): { groups: Group[] | null; problem: string | null } {
  try {
    return { groups: loadGroups(storage, datasetId), problem: null };
  } catch (error) {
    return { groups: null, problem: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Forgets a dataset's saved groups, so the bundle's (or the defaults) apply again.
 *
 * @param storage - `localStorage`, or a stand-in.
 * @param datasetId - The manifest's `dataset.id`.
 */
export function forgetGroups(storage: GroupStorage, datasetId: string): void {
  storage.removeItem(storageKey(datasetId));
}

/**
 * The groups to start with when a bundle opens.
 *
 * @param manifest - The bundle's manifest.
 * @param bundleGroups - From {@link readBundleGroups}.
 * @param saved - From {@link loadGroups}.
 * @returns The user's saved groups if any; else the bundle's; else Experiment 1's defaults for
 * Experiment 1; else none. With where they came from.
 */
export function initialGroups(manifest: Manifest, bundleGroups: Group[] | null, saved: Group[] | null): { groups: Group[]; origin: GroupsOrigin } {
  if (saved !== null) return { groups: saved, origin: 'saved' };
  if (bundleGroups !== null) return { groups: bundleGroups, origin: 'bundle' };
  if (manifest.dataset.id === EXPERIMENT1_ID) return { groups: EXPERIMENT1_GROUPS.map((g) => ({ ...g, stacks: [...g.stacks] })), origin: 'defaults' };
  return { groups: [], origin: 'none' };
}

// ---------------------------------------------------------------------------------------------
// Membership and counts

/** Which shapes are in which group: see {@link groupMembership}. */
export interface GroupMembership {
  /** Per group, the shapes in it: indices, ascending. */
  members: Uint32Array[];
  /** Per group, its number of shapes. */
  counts: number[];
  /** Per shape, how many groups it is in (0 is "no group"). */
  groupsPerShape: Uint16Array;
  /** Shapes in no group (`n_no_group` in the golden file). */
  nNoGroup: number;
  /** Shapes in two groups or more (`n_in_more_than_one_group`); 0 for groups that pass the check. */
  nInMoreThanOne: number;
}

/**
 * Puts each shape in the groups that list its stack (`getIndicesForGroup.m`).
 *
 * @remarks
 * Works on groups that fail {@link checkGroups} too (the editor's draft), so overlaps can be
 * counted and shown.
 *
 * @param stack - Each shape's stack label (`points/stack.u16`).
 * @param groups - The groups.
 * @returns The members and counts of each group, and the "no group" and overlap counts.
 * @throws `RangeError` for more than 65,535 groups.
 */
export function groupMembership(stack: Uint16Array, groups: readonly Group[]): GroupMembership {
  if (groups.length > 65_535) throw new RangeError('At most 65535 groups');
  const groupsPerShape = new Uint16Array(stack.length);
  const members = groups.map((g) => {
    const listed = new Uint8Array(MAX_STACK + 1);
    for (const s of g.stacks) if (Number.isInteger(s) && s >= 0 && s <= MAX_STACK) listed[s] = 1;
    let n = 0;
    for (let i = 0; i < stack.length; i++) n += listed[stack[i]];
    const out = new Uint32Array(n);
    for (let i = 0, k = 0; i < stack.length; i++) {
      if (listed[stack[i]] === 1) {
        out[k++] = i;
        groupsPerShape[i]++;
      }
    }
    return out;
  });
  let nNoGroup = 0;
  let nInMoreThanOne = 0;
  for (const c of groupsPerShape) {
    if (c === 0) nNoGroup++;
    else if (c > 1) nInMoreThanOne++;
  }
  return { members, counts: members.map((m) => m.length), groupsPerShape, nNoGroup, nInMoreThanOne };
}

/**
 * Counts each group's shapes in each Slicer grid square, as MATLAB's `calculateHistos` does
 * (`SpaceSlicer.m`): `matrix(k, j, i) = sum(gIds(ind))`.
 *
 * @param squares - `squares[k][j]`: the shapes in y slice k and x slice j (E6's `gridSquares`).
 * @param membership - From {@link groupMembership}, for the same shapes.
 * @returns `counts[k][j][i]`: shapes of group i in square (k, j). A shape in two groups counts in
 * both, as in MATLAB.
 */
export function squareGroupCounts(squares: readonly (readonly Uint32Array[])[], membership: GroupMembership): number[][][] {
  const n = membership.groupsPerShape.length;
  const inGroup = membership.members.map((m) => {
    const mask = new Uint8Array(n);
    for (const i of m) mask[i] = 1;
    return mask;
  });
  return squares.map((row) =>
    row.map((square) =>
      inGroup.map((mask) => {
        let c = 0;
        for (const i of square) c += mask[i];
        return c;
      }),
    ),
  );
}

/**
 * Writes the Slicer's group histogram table as MATLAB's `writeToFile` writes
 * `4_Table_Group_Histograms.csv`, byte for byte.
 *
 * @remarks
 * The header is a space, then `, <name>` per group. Each row is `y_<k>_x_<j>,` then each count and a
 * comma, rows going through x within y, both 1-based. Lines end in `\n`.
 *
 * @param names - The group names, in the groups' order.
 * @param counts - From {@link squareGroupCounts}.
 * @returns The file's text.
 */
export function groupHistogramsCsv(names: readonly string[], counts: readonly (readonly (readonly number[])[])[]): string {
  const lines = [` ${names.map((n) => `, ${n}`).join('')}`];
  counts.forEach((row, k) => {
    row.forEach((cell, j) => {
      lines.push(`y_${k + 1}_x_${j + 1},${cell.map((c) => `${c},`).join('')}`);
    });
  });
  return `${lines.join('\n')}\n`;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
