/**
 * U6's data layer: ranges, checks, groups.json, saved groups, membership and counts. The "done when"
 * checks run on the committed Experiment 1 fixture (`web/fixtures/golden-exp1/`), so they run in CI:
 * the group shape counts equal the golden file's, and the group counts per Slicer grid square equal
 * the client's MATLAB `4_Table_Group_Histograms.csv` byte for byte.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeTestBundle } from '../../scripts/make-test-bundle.mjs';
import { gridSquares, sliceAxis } from '../engine/slicer';
import { parseManifest, type Manifest } from './bundle';
import { openFsBundle } from './fs-source.node';
import {
  checkGroups,
  EXPERIMENT1_GROUPS,
  forgetGroups,
  formatRanges,
  GroupError,
  groupHistogramsCsv,
  groupMembership,
  groupsToJson,
  initialGroups,
  loadGroups,
  parseGroupsJson,
  parseRanges,
  readBundleGroups,
  saveGroups,
  savedGroupsOrNull,
  squareGroupCounts,
  storageKey,
  type Group,
  type GroupStorage,
} from './groups';

describe('parseRanges, as the converter parse_ranges', () => {
  it('reads single stacks and ranges, sorted, without repeats', () => {
    expect(parseRanges('1-45, 50')).toEqual([...Array.from({ length: 45 }, (_, k) => k + 1), 50]);
    expect(parseRanges('5,3, 3-4 ,1')).toEqual([1, 3, 4, 5]);
    expect(parseRanges('7 - 9')).toEqual([7, 8, 9]);
    expect(parseRanges('0')).toEqual([0]);
    expect(parseRanges(',2,,')).toEqual([2]); // empty parts are skipped
  });

  it('refuses what the converter refuses', () => {
    for (const bad of ['', ' , ', 'a', '1-', '-3', '3-1', '1.5', '1-2-3', '1;2', '+4']) {
      expect(() => parseRanges(bad), bad).toThrow(GroupError);
    }
    expect(() => parseRanges('3-1')).toThrow(/end is before the start/);
    expect(() => parseRanges('x')).toThrow(/expected N or N-M/);
    expect(() => parseRanges(' ')).toThrow(/No stacks/);
  });

  it('refuses stack numbers that a 16-bit label cannot hold, without listing them first', () => {
    expect(parseRanges('65535')).toEqual([65535]);
    expect(() => parseRanges('65536')).toThrow(/up to 65535/);
    expect(() => parseRanges('1-99999999999999')).toThrow(/up to 65535/);
  });

  it('writes ranges back as the editor shows them', () => {
    expect(formatRanges([1, 2, 3, 5, 7, 8])).toBe('1-3, 5, 7-8');
    expect(formatRanges([])).toBe('');
    for (const g of EXPERIMENT1_GROUPS) expect(parseRanges(formatRanges(g.stacks))).toEqual(g.stacks);
    expect(EXPERIMENT1_GROUPS.map((g) => formatRanges(g.stacks))).toEqual(['1-45', '46-88']);
  });
});

describe('checkGroups', () => {
  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #68, points 2 and 3.
  it('compares names trimmed, and reports an overlap between two groups of the same name', () => {
    expect(checkGroups([{ name: 'siKif1C', stacks: [1] }, { name: ' siKif1C ', stacks: [2] }])).toEqual(['Two groups are called "siKif1C"']);
    expect(checkGroups([{ name: 'a', stacks: [1, 2] }, { name: 'a', stacks: [2] }])).toEqual(['Two groups are called "a"', 'Stack 2 is in groups "a" and "a"']);
  });

  it('accepts Experiment 1 and names each problem', () => {
    expect(checkGroups(EXPERIMENT1_GROUPS)).toEqual([]);
    expect(
      checkGroups([
        { name: 'a', stacks: [1, 2, 3] },
        { name: 'b', stacks: [3, 4] },
        { name: 'a', stacks: [9] },
        { name: ' ', stacks: [] },
        { name: 'c', stacks: [5, 5, 70000, 1.5], colour: 'red' },
      ]),
    ).toEqual([
      'Stack 3 is in groups "a" and "b"',
      'Two groups are called "a"',
      'A group has no name',
      'Group " " has no stacks',
      'Group "c": stack numbers must be whole numbers from 0 to 65535',
      'Group "c": stacks are not increasing without repeats',
      'Group "c": colour "red" is not #rrggbb',
    ]);
  });
});

describe('groups.json', () => {
  it('round-trips through export and import, colours included', () => {
    const groups: Group[] = [
      { name: 'siKif1C', stacks: [1, 2, 3] },
      { name: 'late "B"', stacks: [46, 50], colour: '#1b9e77' },
    ];
    const text = groupsToJson(groups);
    expect(text).toBe(
      '{\n  "groups": [\n    { "name": "siKif1C", "stacks": [1, 2, 3] },\n    { "name": "late \\"B\\"", "stacks": [46, 50], "colour": "#1b9e77" }\n  ]\n}\n',
    );
    expect(parseGroupsJson(text)).toEqual(groups);
  });

  it('reads the format example and ignores keys it does not know', () => {
    const text = '{"groups": [{"name": "siKif1C", "stacks": [1, 2, 3], "future": 1}, {"name": "siControl", "stacks": [46, 47, 48], "colour": "#1B9E77"}], "v2": true}';
    expect(parseGroupsJson(text)).toEqual([
      { name: 'siKif1C', stacks: [1, 2, 3] },
      { name: 'siControl', stacks: [46, 47, 48], colour: '#1B9E77' },
    ]);
  });

  it('refuses bad files, saying what is wrong', () => {
    expect(() => parseGroupsJson('{')).toThrow(/not valid JSON/);
    expect(() => parseGroupsJson('[]')).toThrow(/no "groups" list/);
    expect(() => parseGroupsJson('{"groups": [{"name": "a"}]}')).toThrow(/group 1 needs a "name"/);
    expect(() => parseGroupsJson('{"groups": [{"name": "a", "stacks": ["1"]}]}')).toThrow(/group 1 needs/);
    expect(() => parseGroupsJson('{"groups": [{"name": "a", "stacks": [1], "colour": 3}]}')).toThrow(/"colour" is not text/);
    expect(() => parseGroupsJson('{"groups": [{"name": "a", "stacks": [1, 2]}, {"name": "b", "stacks": [2]}]}', 'my.json')).toThrow(
      'my.json: Stack 2 is in groups "a" and "b".',
    );
    expect(() => groupsToJson([{ name: '', stacks: [1] }])).toThrow(GroupError);
  });
});

describe('readBundleGroups', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sse-u6-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** A test bundle; with `groups`, also a groups.json listed in its manifest. */
  async function bundle(name: string, groups?: string): Promise<{ manifest: Manifest; path: string }> {
    const path = join(dir, name);
    await makeTestBundle(path, { points: 30, stacks: 3 });
    const manifest = parseManifest(await readFile(join(path, 'manifest.json'), 'utf8'));
    if (groups !== undefined) {
      manifest.layers.groups = { file: { path: 'groups.json', dtype: 'json', bytes: groups.length, sha256: '' } };
      await writeFile(join(path, 'groups.json'), groups);
    }
    return { manifest, path };
  }

  it('reads groups.json when the manifest lists it, and gives null when it does not', async () => {
    const withGroups = await bundle('with', '{"groups": [{"name": "first", "stacks": [1, 2]}]}');
    expect(await readBundleGroups(await openFsBundle(withGroups.path), withGroups.manifest)).toEqual([{ name: 'first', stacks: [1, 2] }]);
    const without = await bundle('without');
    expect(await readBundleGroups(await openFsBundle(without.path), without.manifest)).toBeNull();
  });

  it('says so when the listed file is missing or bad', async () => {
    const b = await bundle('bad', '{"groups": [{"name": "x", "stacks": [2, 1]}]}');
    await expect(readBundleGroups(await openFsBundle(b.path), b.manifest)).rejects.toThrow(/groups\.json: Group "x": stacks are not increasing/);
    await rm(join(b.path, 'groups.json'));
    await expect(readBundleGroups(await openFsBundle(b.path), b.manifest)).rejects.toThrow(/lists groups\.json, but the bundle has no such file/);
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: the size check of 348409a (#68),
  // as A's review of #73 asked.
  it('refuses a groups.json whose size differs from the manifest', async () => {
    const b = await bundle('size', '{"groups": [{"name": "first", "stacks": [1, 2]}]}');
    const listed = (b.manifest.layers.groups as { file: { bytes: number } }).file;
    listed.bytes += 1;
    await expect(readBundleGroups(await openFsBundle(b.path), b.manifest)).rejects.toThrow(
      `groups.json is ${listed.bytes - 1} bytes but the manifest says ${listed.bytes}: the file is incomplete or from another bundle.`,
    );
    await expect(readBundleGroups(await openFsBundle(b.path), b.manifest)).rejects.toBeInstanceOf(GroupError);
  });

  it('passes an abort through', async () => {
    const b = await bundle('abort', '{"groups": []}');
    await expect(readBundleGroups(await openFsBundle(b.path), b.manifest, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('saved groups and where groups come from', () => {
  const memory = (): GroupStorage & { map: Map<string, string> } => {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
    };
  };

  it('saves per dataset, loads back, and forgets', () => {
    const storage = memory();
    const groups: Group[] = [{ name: 'mine', stacks: [3, 4] }];
    expect(loadGroups(storage, 'sse-experiment-1')).toBeNull();
    saveGroups(storage, 'sse-experiment-1', groups);
    expect([...storage.map.keys()]).toEqual([storageKey('sse-experiment-1')]);
    expect(loadGroups(storage, 'sse-experiment-1')).toEqual(groups);
    expect(loadGroups(storage, 'sse-experiment-3')).toBeNull();
    forgetGroups(storage, 'sse-experiment-1');
    expect(loadGroups(storage, 'sse-experiment-1')).toBeNull();
  });

  it('refuses to save bad groups, and reports a damaged saved copy', () => {
    const storage = memory();
    expect(() => saveGroups(storage, 'd', [{ name: 'a', stacks: [1] }, { name: 'b', stacks: [1] }])).toThrow(/Stack 1 is in groups/);
    expect(storage.map.size).toBe(0);
    storage.map.set(storageKey('d'), '{"groups": 3');
    expect(() => loadGroups(storage, 'd')).toThrow(/The saved groups is not valid JSON/);
  });

  // Added 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: A's review of #68, point 1.
  it('gives a problem, not an error, for a bad saved entry or a refused storage', () => {
    const storage = memory();
    expect(savedGroupsOrNull(storage, 'd')).toEqual({ groups: null, problem: null });
    saveGroups(storage, 'd', [{ name: 'a', stacks: [1] }]);
    expect(savedGroupsOrNull(storage, 'd')).toEqual({ groups: [{ name: 'a', stacks: [1] }], problem: null });
    // Cut short (as by a full quota), then in an older shape.
    storage.map.set(storageKey('d'), storage.map.get(storageKey('d'))!.slice(0, 20));
    expect(savedGroupsOrNull(storage, 'd')).toEqual({ groups: null, problem: 'The saved groups is not valid JSON.' });
    storage.map.set(storageKey('d'), '[{"name": "a", "tracks": [1]}]');
    expect(savedGroupsOrNull(storage, 'd')).toEqual({ groups: null, problem: 'The saved groups has no "groups" list.' });
    const refused: GroupStorage = {
      getItem: () => {
        throw new DOMException('storage is off', 'SecurityError');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(savedGroupsOrNull(refused, 'd')).toEqual({ groups: null, problem: 'storage is off' });
  });

  it('starts from the saved groups, then the bundle, then Experiment 1 defaults, then none', () => {
    const exp1 = { dataset: { id: 'sse-experiment-1' } } as Manifest;
    const other = { dataset: { id: 'sse-experiment-3' } } as Manifest;
    const saved: Group[] = [{ name: 's', stacks: [1] }];
    const fromBundle: Group[] = [{ name: 'b', stacks: [2] }];
    expect(initialGroups(exp1, fromBundle, saved)).toEqual({ groups: saved, origin: 'saved' });
    expect(initialGroups(exp1, fromBundle, null)).toEqual({ groups: fromBundle, origin: 'bundle' });
    expect(initialGroups(exp1, null, null)).toEqual({ groups: EXPERIMENT1_GROUPS, origin: 'defaults' });
    expect(initialGroups(other, null, null)).toEqual({ groups: [], origin: 'none' });
    // The defaults handed out are copies: editing them leaves the constant alone.
    initialGroups(exp1, null, null).groups[0].stacks.push(99);
    expect(EXPERIMENT1_GROUPS[0].stacks).toHaveLength(45);
  });
});

describe('groupMembership, as getIndicesForGroup.m', () => {
  it('puts a shape in every group that lists its stack, shared labels and empty stacks included', () => {
    // Stacks 7 and 9 each have several shapes (as entries sharing a Stack_number do); 4 has none.
    const stack = Uint16Array.from([7, 9, 7, 2, 9, 9, 5]);
    const m = groupMembership(stack, [
      { name: 'a', stacks: [4, 7] },
      { name: 'b', stacks: [7, 9] }, // overlaps a on 7: a draft the check would refuse
    ]);
    expect(m.members.map((x) => [...x])).toEqual([[0, 2], [0, 1, 2, 4, 5]]);
    expect(m.counts).toEqual([2, 5]);
    expect([...m.groupsPerShape]).toEqual([2, 1, 2, 0, 1, 1, 0]);
    expect([m.nNoGroup, m.nInMoreThanOne]).toEqual([2, 2]);
  });

  it('counts every shape as "no group" when there are no groups', () => {
    const m = groupMembership(Uint16Array.from([1, 2]), []);
    expect([m.nNoGroup, m.nInMoreThanOne, m.members.length]).toEqual([2, 0, 0]);
  });

  it('counts squares as calculateHistos does, a shape in two groups in both', () => {
    const stack = Uint16Array.from([1, 1, 2, 3]);
    const squares = [[Uint32Array.from([0, 2]), Uint32Array.from([1])], [Uint32Array.from([3]), new Uint32Array(0)]];
    const counts = squareGroupCounts(squares, groupMembership(stack, [{ name: 'a', stacks: [1, 2] }, { name: 'b', stacks: [2, 3] }]));
    expect(counts).toEqual([[[2, 1], [1, 0]], [[0, 1], [0, 0]]]);
    expect(groupHistogramsCsv(['a', 'b'], counts)).toBe(' , a, b\ny_1_x_1,2,1,\ny_1_x_2,1,0,\ny_2_x_1,0,1,\ny_2_x_2,0,0,\n');
  });
});

// ---------------------------------------------------------------------------------------------
// U6's "done when", on the committed Experiment 1 fixture.

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const CSV = '4_Table_Group_Histograms.csv';
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

interface GoldenGroups {
  groups: { n_no_group: number; n_in_more_than_one_group: number; groups: { name: string; stacks: number[]; n: number }[] };
  slicer: { x_slices: number; y_slices: number };
}

describe('Experiment 1 against MATLAB (fixture)', () => {
  const golden = JSON.parse(gunzipSync(readFileSync(join(FIXTURE, 'golden_exp1.subset.json.gz'))).toString('utf8')) as GoldenGroups;
  const stack = new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16'))));
  const score = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));

  it('uses the same groups as the golden file', () => {
    expect(EXPERIMENT1_GROUPS.map(({ name, stacks }) => ({ name, stacks }))).toEqual(golden.groups.groups.map(({ name, stacks }) => ({ name, stacks })));
  });

  it('counts the golden shapes per group (5,009 and 2,836), none in no group or in two', () => {
    const m = groupMembership(stack, EXPERIMENT1_GROUPS);
    expect(m.counts).toEqual(golden.groups.groups.map((g) => g.n));
    expect(m.counts).toEqual([5009, 2836]);
    expect(m.nNoGroup).toBe(golden.groups.n_no_group);
    expect(m.nInMoreThanOne).toBe(golden.groups.n_in_more_than_one_group);
  });

  it("writes the client's 4_Table_Group_Histograms.csv (5 x 5) byte for byte", () => {
    const { x_slices: nx, y_slices: ny } = golden.slicer;
    expect([nx, ny]).toEqual([5, 5]);
    const x = sliceAxis(score, 2, 'x', nx);
    const y = sliceAxis(score, 2, 'y', ny);
    const counts = squareGroupCounts(gridSquares(x.bin, y.bin, nx, ny), groupMembership(stack, EXPERIMENT1_GROUPS));
    const csv = groupHistogramsCsv(
      EXPERIMENT1_GROUPS.map((g) => g.name),
      counts,
    );
    expect(csv).toBe(readFileSync(join(FIXTURE, CSV), 'utf8'));
  });

  const DATA = process.env.SSE_EXAMPLE_DATA ?? '/home/camdu/Documents/sse_example_data';
  const RECEIVED = join(DATA, 'golden', 'slicer_exp1_5x5_received_2026-12-23', CSV);
  it.skipIf(!existsSync(RECEIVED))("has the client's CSV unchanged in the fixture", () => {
    expect(readFileSync(join(FIXTURE, CSV))).toEqual(readFileSync(RECEIVED));
  });
});
