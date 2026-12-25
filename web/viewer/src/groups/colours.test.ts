/**
 * Tests for the group colours (ticket U6): MATLAB's `jet`, the Space Slicer's palette, confirmed
 * against the client's own MATLAB figure, and which group a shape in two groups shows.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { describe, expect, it } from 'vitest';
import { EXPERIMENT1_GROUPS } from '../data/groups';
import { effectivePalette, groupCategories, groupColours, jet, matlabGroupColours, NO_GROUP_COLOUR, OKABE_ITO } from './colours';

describe('jet', () => {
  it('is MATLAB\'s jet(4) and jet(8)', () => {
    expect(jet(4)).toEqual([
      [0, 0, 1],
      [0, 1, 1],
      [1, 1, 0],
      [1, 0, 0],
    ]);
    expect(jet(8)).toEqual([
      [0, 0, 1],
      [0, 0.5, 1],
      [0, 1, 1],
      [0.5, 1, 0.5],
      [1, 1, 0],
      [1, 0.5, 0],
      [1, 0, 0],
      [0.5, 0, 0],
    ]);
    // The default colormap's familiar ends: dark blue 0.5625, dark red 0.5.
    const j64 = jet(64);
    expect(j64[0]).toEqual([0, 0, 0.5625]);
    expect(j64[63]).toEqual([0.5, 0, 0]);
  });

  it('gives m rows, each value 0 to 1, for any m', () => {
    for (let m = 0; m <= 40; m++) {
      const J = jet(m);
      expect(J).toHaveLength(m);
      expect(J.flat().every((v) => v >= 0 && v <= 1)).toBe(true);
    }
  });
});

describe('the Space Slicer palette', () => {
  // From the client's 4_ShapeSlicer_combined_withGroups.eps (MATLAB R2024a, Experiment 1, received
  // 2026-12-23): siKif1C is drawn "0 0.749 0.749 RC" and siControl "0 0 1 RC".
  it('matches the client\'s MATLAB figure for Experiment 1', () => {
    expect(groupColours(EXPERIMENT1_GROUPS)).toEqual(['#00bfbf', '#0000ff']);
  });

  it('runs from dark red to blue, darkened by a quarter of the green', () => {
    const four = matlabGroupColours(4); // flipud(jet(4)) = red, yellow, cyan, blue
    expect(four).toEqual(['#ff0000', '#bfbf00', '#00bfbf', '#0000ff']);
    expect(matlabGroupColours(0)).toEqual([]);
  });

  it('uses a group\'s own colour when it has one', () => {
    expect(groupColours([{ name: 'a', stacks: [1], colour: '#AA0011' }, { name: 'b', stacks: [2] }])).toEqual(['#aa0011', '#0000ff']);
  });
});

describe('groupCategories', () => {
  it('puts each shape in the last group listing its stack, or "no group" last', () => {
    const groups = [
      { name: 'a', stacks: [1, 2] },
      { name: 'b', stacks: [2, 3] }, // overlaps a draft; painted on top, as in MATLAB
    ];
    const { category, colours } = groupCategories(Uint16Array.of(1, 2, 3, 4), groups);
    expect(Array.from(category)).toEqual([0, 1, 1, 2]);
    expect(colours).toEqual([...matlabGroupColours(2), NO_GROUP_COLOUR]);
  });
});

// R5: the colour-blind-safe option. Added 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as B.
describe('the Okabe-Ito option (R5)', () => {
  const named = (n: number) => Array.from({ length: n }, (_, k) => ({ name: `g${k}`, stacks: [k + 1] }));

  it('gives Okabe and Ito\'s colours in order, a group\'s own colour still winning', () => {
    expect(groupColours(named(3), 'okabe-ito')).toEqual(['#e69f00', '#56b4e9', '#009e73']);
    expect(groupColours([{ name: 'a', stacks: [1], colour: '#123456' }, { name: 'b', stacks: [2] }], 'okabe-ito')).toEqual(['#123456', '#56b4e9']);
    expect(groupColours(named(8), 'okabe-ito')).toEqual([...OKABE_ITO]);
  });

  it('falls back to MATLAB\'s for more than eight groups, and says so through effectivePalette', () => {
    expect(effectivePalette('okabe-ito', 8)).toBe('okabe-ito');
    expect(effectivePalette('okabe-ito', 9)).toBe('matlab');
    expect(groupColours(named(9), 'okabe-ito')).toEqual(groupColours(named(9), 'matlab'));
  });

  it('keeps MATLAB\'s as the default, and "no group" grey and distinct from every Okabe-Ito colour', () => {
    expect(groupColours(named(4))).toEqual(matlabGroupColours(4));
    expect(OKABE_ITO).not.toContain(NO_GROUP_COLOUR);
    const { colours } = groupCategories(Uint16Array.of(1, 2, 99), named(2), 'okabe-ito');
    expect(colours).toEqual(['#e69f00', '#56b4e9', NO_GROUP_COLOUR]);
  });
});
