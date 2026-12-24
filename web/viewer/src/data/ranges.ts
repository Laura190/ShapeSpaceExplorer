/**
 * Stack ranges such as "1-45, 50", read and written (ticket U6), and the error for bad group input.
 *
 * A module with no DOM or browser imports, so code that also runs in Node (the Explorer's CSV export,
 * read by the e2e tests) can use it. *Moved here from `groups.ts` on 2026-12-24 by Claude (Opus 5.5,
 * claude-opus-5-5) as B, as agreed with A (B's review of U2, finding 2b); the Explorer's own copy,
 * `ranges()` in `explorer/export.ts`, is gone.*
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */

/** Bad group input, worded for the person who typed or imported it. */
export class GroupError extends Error {
  override name = 'GroupError';
}

/** The largest stack label: `points/stack.u16` holds 16-bit labels. */
export const MAX_STACK = 65_535;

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
