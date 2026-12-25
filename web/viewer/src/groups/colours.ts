/**
 * Group colours (ticket U6), as MATLAB's Space Slicer draws them (`SpaceSlicer.m:106-124`):
 *
 * ```matlab
 * colour = jet(s(2));                                      % one row per group, in the file's order
 * colour = flipud(colour);
 * colour = colour .* repmat((1 - 0.25*colour(:,2)), 1, 3); % darken by a quarter of the green
 * ...  'color', [0.5, .5, .5]                              % "no group"
 * ```
 *
 * Groups are painted in order, so a shape in two groups shows the later group's colour, as in MATLAB.
 * A group's own `colour` in `groups.json` overrides its palette colour.
 *
 * **A colour-blind-safe option (R5):** Okabe and Ito's eight colours ({@link OKABE_ITO}), for up to eight
 * groups. MATLAB's stays the default. With more groups than it has colours, MATLAB's is used and the
 * legend says why ({@link effectivePalette}).
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R5): the Okabe-Ito option.
 */
import type { Group } from '../data/groups';

/** The group palettes: MATLAB's `flipud(jet(n))` (default), or Okabe-Ito (colour-blind safe, R5). */
export type GroupPaletteName = 'matlab' | 'okabe-ito';

/**
 * Okabe and Ito's colour-blind-safe palette ("Color Universal Design", Okabe M. and Ito K., 2002,
 * https://jfly.uni-koeln.de/color/), in their order without black first: orange, sky blue, bluish
 * green, yellow, blue, vermillion, reddish purple, black. Each is told from the others with any of the
 * three common colour-vision deficiencies, and from "no group"'s grey.
 */
export const OKABE_ITO = ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#000000'] as const;

/** How each palette is named in the legend. */
export const PALETTE_LABELS: Record<GroupPaletteName, string> = {
  matlab: "MATLAB's (jet)",
  'okabe-ito': 'Colour-blind safe (Okabe-Ito)',
};

/**
 * The palette that will be drawn for n groups: Okabe-Ito has 8 colours, so more groups use MATLAB's.
 *
 * @param wanted - The palette asked for.
 * @param n - Number of groups.
 * @returns The palette drawn.
 */
export function effectivePalette(wanted: GroupPaletteName, n: number): GroupPaletteName {
  return wanted === 'okabe-ito' && n > OKABE_ITO.length ? 'matlab' : wanted;
}

/** "No group": MATLAB's `[0.5 0.5 0.5]`. */
export const NO_GROUP_COLOUR = '#808080';

/**
 * MATLAB's `jet(m)`: m colours from dark blue to dark red.
 *
 * @param m - Number of colours (0 or more).
 * @returns m rows of [r, g, b], each 0 to 1.
 */
export function jet(m: number): [number, number, number][] {
  const J: [number, number, number][] = Array.from({ length: m }, () => [0, 0, 0]);
  if (m === 0) return J;
  // MATLAB: n = ceil(m/4); u = [(1:n)/n ones(1,n-1) (n:-1:1)/n]'; g = ceil(n/2) - (mod(m,4)==1) + (1:length(u))';
  const n = Math.ceil(m / 4);
  const u = [...Array.from({ length: n }, (_, k) => (k + 1) / n), ...Array<number>(n - 1).fill(1), ...Array.from({ length: n }, (_, k) => (n - k) / n)];
  const g = u.map((_, k) => Math.ceil(n / 2) - (m % 4 === 1 ? 1 : 0) + k + 1); // 1-based rows
  const r = g.map((v) => v + n).filter((v) => v <= m);
  const gg = g.filter((v) => v <= m);
  const b = g.map((v) => v - n).filter((v) => v >= 1);
  r.forEach((row, k) => (J[row - 1][0] = u[k]));
  gg.forEach((row, k) => (J[row - 1][1] = u[k]));
  b.forEach((row, k) => (J[row - 1][2] = u[u.length - b.length + k]));
  return J;
}

/**
 * The Space Slicer's group colours for n groups.
 *
 * @param n - Number of groups.
 * @returns n colours as `#rrggbb`, in the groups' order.
 */
export function matlabGroupColours(n: number): string[] {
  return jet(n)
    .reverse()
    .map(([r, g, b]) => {
      const dim = 1 - 0.25 * g;
      return hex([r * dim, g * dim, b * dim]);
    });
}

/**
 * Each group's colour: its own `colour` if it has one, otherwise the palette's colour for its position.
 *
 * @param groups - The groups, in order.
 * @param palette - The palette asked for (default MATLAB's); see {@link effectivePalette}.
 * @returns One `#rrggbb` per group.
 */
export function groupColours(groups: readonly Group[], palette: GroupPaletteName = 'matlab'): string[] {
  const colours = effectivePalette(palette, groups.length) === 'okabe-ito' ? [...OKABE_ITO] : matlabGroupColours(groups.length);
  return groups.map((g, k) => (g.colour ?? colours[k]).toLowerCase());
}

/**
 * Colours the points by group, for the scatter: each shape's category is the last group listing its
 * stack (painted last, as in MATLAB), or "no group".
 *
 * @param stack - Each shape's stack label.
 * @param groups - The groups, in order.
 * @param palette - The palette asked for (default MATLAB's).
 * @returns The category of each shape (group index, or `groups.length` for none) and the colours by
 * category, "no group" last.
 */
export function groupCategories(stack: Uint16Array, groups: readonly Group[], palette: GroupPaletteName = 'matlab'): { category: Float32Array; colours: string[] } {
  const byStack = new Int32Array(65_536).fill(groups.length);
  groups.forEach((g, k) => {
    for (const s of g.stacks) if (s >= 0 && s < byStack.length) byStack[s] = k;
  });
  const category = new Float32Array(stack.length);
  for (let i = 0; i < stack.length; i++) category[i] = byStack[stack[i]];
  return { category, colours: [...groupColours(groups, palette), NO_GROUP_COLOUR] };
}

function hex(rgb: number[]): string {
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}
