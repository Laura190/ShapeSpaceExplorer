/**
 * Tests for the group editor's model (ticket U6): each problem lands on its row and field.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { describe, expect, it } from 'vitest';
import { EXPERIMENT1_GROUPS } from '../data/groups';
import { checkDraft, draftFromGroups, emptyRow, type DraftGroup } from './editor-model';

const row = (name: string, ranges: string): DraftGroup => ({ ...emptyRow(), name, ranges });

describe('checkDraft', () => {
  it('round-trips groups through rows', () => {
    const rows = draftFromGroups(EXPERIMENT1_GROUPS);
    expect(rows.map((r) => r.ranges)).toEqual(['1-45', '46-88']);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(checkDraft(rows)).toEqual({ rows: [{ name: null, ranges: null }, { name: null, ranges: null }], groups: EXPERIMENT1_GROUPS.map((g) => ({ ...g })) });
  });

  it('trims names, and keeps a colour from the file', () => {
    const { groups } = checkDraft([{ ...row('  A ', '3, 1-2'), colour: '#123456' }]);
    expect(groups).toEqual([{ name: 'A', stacks: [1, 2, 3], colour: '#123456' }]);
  });

  it('puts each problem next to its field', () => {
    const check = checkDraft([row('A', '1-10'), row('', '20-30'), row('A ', '5-12'), row('C', '7-x'), row('D', '9-3'), row('E', '')]);
    expect(check.groups).toBeNull();
    expect(check.rows).toEqual([
      { name: null, ranges: null },
      { name: 'Give the group a name', ranges: null },
      { name: 'Group 1 has this name too', ranges: 'Stack 5 is already in "A"' },
      { name: null, ranges: 'Stack range "7-x": expected N or N-M, for example 1-45' },
      { name: null, ranges: 'Stack range "9-3": the end is before the start' },
      { name: null, ranges: 'No stacks in ""' },
    ]);
  });

  it('accepts no groups at all', () => {
    expect(checkDraft([])).toEqual({ rows: [], groups: [] });
  });
});
