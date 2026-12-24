/**
 * The group editor's model (ticket U6): draft rows as the user types them, and each row's problems,
 * so the editor can show a problem next to its field. Pure; the editor component holds the state.
 *
 * The checks are U6's `parseRanges` (each ranges field) plus the rest of `checkGroups`, per row: a
 * name that is empty or used twice (compared trimmed), and a stack already in an earlier group. Valid
 * rows give groups that also pass `checkGroups`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { checkGroups, formatRanges, GroupError, parseRanges, type Group } from '../data/groups';

/** One row as typed. */
export interface DraftGroup {
  /** Stable for the editor's list (not saved). */
  id: number;
  name: string;
  /** Stack ranges as typed, such as `1-45, 50`. */
  ranges: string;
  /** Kept from the file, if it had one. */
  colour?: string;
}

/** A row's problems; `null` where the field is fine. */
export interface RowProblems {
  name: string | null;
  ranges: string | null;
}

/** What {@link checkDraft} gives. */
export interface DraftCheck {
  rows: RowProblems[];
  /** The groups, when every row is fine; otherwise `null`. */
  groups: Group[] | null;
}

let nextId = 1;

/**
 * Rows for groups.
 *
 * @param groups - The groups.
 * @returns One row each, ranges written as `formatRanges` does.
 */
export function draftFromGroups(groups: readonly Group[]): DraftGroup[] {
  return groups.map((g) => ({ id: nextId++, name: g.name, ranges: formatRanges(g.stacks), ...(g.colour === undefined ? {} : { colour: g.colour }) }));
}

/** An empty row. */
export const emptyRow = (): DraftGroup => ({ id: nextId++, name: '', ranges: '' });

/**
 * Checks the rows.
 *
 * @param rows - The rows, in order.
 * @returns Each row's problems, and the groups if there are none.
 */
export function checkDraft(rows: readonly DraftGroup[]): DraftCheck {
  const names = new Map<string, number>();
  const owner = new Map<number, number>();
  const groups: Group[] = [];
  const problems = rows.map((row, k): RowProblems => {
    const out: RowProblems = { name: null, ranges: null };
    const name = row.name.trim();
    if (name === '') out.name = 'Give the group a name';
    else if (names.has(name)) out.name = `Group ${names.get(name)! + 1} has this name too`;
    else names.set(name, k);
    let stacks: number[] = [];
    try {
      stacks = parseRanges(row.ranges);
    } catch (error) {
      out.ranges = error instanceof GroupError ? error.message : String(error);
    }
    if (out.ranges === null) {
      const clash = stacks.find((s) => owner.has(s));
      if (clash !== undefined) out.ranges = `Stack ${clash} is already in "${rows[owner.get(clash)!].name.trim() || `group ${owner.get(clash)! + 1}`}"`;
      for (const s of stacks) if (!owner.has(s)) owner.set(s, k);
    }
    groups.push({ name, stacks, ...(row.colour === undefined ? {} : { colour: row.colour }) });
    return out;
  });
  const ok = problems.every((p) => p.name === null && p.ranges === null) && checkGroups(groups).length === 0;
  return { rows: problems, groups: ok ? groups : null };
}
