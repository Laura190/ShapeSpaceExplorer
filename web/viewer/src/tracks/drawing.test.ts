/**
 * Tests for the Track Viewer's SVG paths (ticket U4): bounds, y up, NaN breaks, and the scaling that
 * keeps scores of ~1e-6 drawable (found by looking at Experiment 1: the first build drew nothing).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 */
import { describe, expect, it } from 'vitest';
import { bounds, dotsPath, DRAW_SIZE, linePath, scaleToBox, trackPositions, viewBox } from './drawing';

describe('the Track Viewer paths', () => {
  it('finds bounds, skipping NaN, with a stride for score rows', () => {
    expect(bounds([1, 2, NaN, 9, 3, -1])).toEqual({ x0: 1, x1: 3, y0: -1, y1: 2 });
    expect(bounds([1, 2, 99, 5, 6, 99], 3)).toEqual({ x0: 1, x1: 5, y0: 2, y1: 6 });
    expect(bounds([NaN, NaN])).toBeNull();
  });

  it('draws y up: negated in the path and the viewBox', () => {
    expect(linePath([0, 0, 1, 2])).toBe('M0 0L1 -2');
    expect(viewBox({ x0: 0, x1: 10, y0: 0, y1: 20 }, 0)).toBe('0 -20 10 20');
    expect(dotsPath([1, 2, NaN, 0, 3, 4])).toBe('M1 -2h0M3 -4h0');
  });

  it('breaks the line at a frame with no centre of mass', () => {
    expect(linePath([0, 0, 1, 1, NaN, NaN, 2, 2, 3, 3])).toBe('M0 0L1 -1M2 -2L3 -3');
  });

  it('scales scores of ~1e-6 into a box 1,000 wide, keeping the aspect ratio', () => {
    const tiny = [1e-6, -2e-6, 3e-6, -1e-6, 2e-6, -1.5e-6];
    const box = bounds(tiny)!;
    const xy = scaleToBox(tiny, box);
    expect(Array.from(xy)).toEqual([0, 0, DRAW_SIZE, 500, 500, 250].map((v) => expect.closeTo(v, 6) as unknown as number));
    expect(viewBox(bounds(xy)!, 0)).toBe('0 -500 1000 500');
  });

  it("takes a track's positions from score rows in frame order", () => {
    const score = Float64Array.from([0, 0, 9, 1, 1, 9, 2, 2, 9, 3, 3, 9]);
    expect(Array.from(trackPositions(score, 3, 1, 2))).toEqual([1, 1, 2, 2]);
  });
});
