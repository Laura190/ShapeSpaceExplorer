/**
 * Tests for the group colours (ticket U6): MATLAB's `jet`, the Space Slicer's palette, confirmed
 * against the client's own MATLAB figure, and which group a shape in two groups shows.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
 */
import { describe, expect, it } from 'vitest';
import { EXPERIMENT1_GROUPS } from '../data/groups';
import { groupCategories, groupColours, jet, matlabGroupColours, NO_GROUP_COLOUR } from './colours';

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
