/**
 * Tests for the shared selection (ticket U1).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
 */
import { describe, expect, it } from 'vitest';
import { checksum, emptySelection, makeSelection, selectionMask, visibleIndices } from './selection';

describe('makeSelection', () => {
  it('takes a sorted unique Uint32Array over without copying it', () => {
    const indices = Uint32Array.of(1, 4, 9);
    expect(makeSelection(indices, 'lasso', 10).indices).toBe(indices);
  });

  it('sorts and removes repeats otherwise, into a new array', () => {
    const given = [9, 1, 4, 1, 9];
    const s = makeSelection(given, 'list', 10);
    expect(Array.from(s.indices)).toEqual([1, 4, 9]);
    expect(given).toEqual([9, 1, 4, 1, 9]);
    expect(Array.from(makeSelection(Uint32Array.of(3, 3), 'list', 10).indices)).toEqual([3]);
  });

  it('rejects an index outside the bundle', () => {
    expect(() => makeSelection([0, 10], 'list', 10)).toThrow(RangeError);
    expect(() => makeSelection([-1], 'list', 10)).toThrow(RangeError);
    expect(() => makeSelection([1.5], 'list', 10)).toThrow(RangeError);
  });

  it('gives every selection a new version, never reused, and freezes only the wrapper', () => {
    const versions = [makeSelection([1], 'list', 5), emptySelection(), makeSelection([1], 'list', 5)].map((s) => s.version);
    expect(new Set(versions).size).toBe(3);
    expect(versions[1]).toBeGreaterThan(versions[0]);
    const s = makeSelection([1, 2], 'list', 5);
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.indices)).toBe(false);
  });
});

describe('visibleIndices and the mask', () => {
  const s = makeSelection([0, 2, 3, 7], 'lasso', 8);

  it('returns the selection\'s own array with no filter, or when nothing is hidden', () => {
    expect(visibleIndices(s, null)).toBe(s.indices);
    expect(visibleIndices(s, new Uint8Array(8).fill(1))).toBe(s.indices);
  });

  it('filters, keeping the order', () => {
    const visible = Uint8Array.of(1, 1, 0, 1, 1, 1, 1, 0);
    expect(Array.from(visibleIndices(s, visible))).toEqual([0, 3]);
  });

  it('builds a membership mask', () => {
    expect(Array.from(selectionMask(s, 8))).toEqual([1, 0, 1, 1, 0, 0, 0, 1]);
  });

  it('has a checksum that sees a changed index', () => {
    const before = checksum(s.indices);
    const copy = s.indices.slice();
    copy[1] = 1;
    expect(checksum(copy)).not.toBe(before);
    expect(checksum(s.indices.slice())).toBe(before);
  });
});
