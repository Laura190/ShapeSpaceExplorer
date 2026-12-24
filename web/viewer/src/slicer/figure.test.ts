/**
 * Tests for the Space Slicer's figure and its SVG exports (ticket U3, week 7), on Experiment 1's
 * points from the committed fixture: the geometry (Equal axes), the figure SVG (every point, the
 * bounds, the counts, the strips, the legend) and the histograms (shares and SVG).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3, week 7).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPERIMENT1_GROUPS, groupMembership } from '../data/groups';
import { groupCategories, groupColours, NO_GROUP_COLOUR } from '../groups/colours';
import { figureExtent, figureGeometry, histogramBars, histogramsSvg, slicerFigureSvg, stripPlacement } from './figure';
import { slicerLayout } from './layout';
import { SLICER_COLOURS, type StripShape } from './strips';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'golden-exp1');
const own = (bytes: Buffer): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
const xy = new Float64Array(own(readFileSync(join(FIXTURE, 'score_xy.f64'))));
const stack = new Uint16Array(own(readFileSync(join(FIXTURE, 'stack.u16'))));
const N = stack.length;
const layout = slicerLayout(xy, 2, 5, 5);

/** A small square outline, standing in for a strip's display shape. */
const square = { re: Float64Array.from([-1, 1, 1, -1]), im: Float64Array.from([-1, -1, 1, 1]) };
const strip = (axis: 'x' | 'y', empty: number[] = []): StripShape[] =>
  layout[axis].members.map((m, k) => ({ axis, slice: k, count: m.length, reference: 0, centre: layout[axis].centres[k], shape: empty.includes(k) ? null : square, collapsed: false }));

/** How many times `needle` occurs in `text`. */
const count = (text: string, needle: RegExp): number => (text.match(needle) ?? []).length;

describe('figureGeometry', () => {
  it('fills the box without Equal axes, and uses one scale for both axes with it', () => {
    const free = figureGeometry(900, 600, layout, false);
    const equal = figureGeometry(900, 600, layout, true);
    const xb = layout.x.bounds;
    const yb = layout.y.bounds;
    const scale = (g: typeof free): [number, number] => [(g.px(xb[5]) - g.px(xb[0])) / (xb[5] - xb[0]), (g.py(yb[0]) - g.py(yb[5])) / (yb[5] - yb[0])];
    const [fx, fy] = scale(free);
    expect(Math.abs(fx - fy) / fx).toBeGreaterThan(0.01);
    const [ex, ey] = scale(equal);
    expect(ex).toBeCloseTo(ey, 9);
    expect(equal.plot.w).toBeLessThanOrEqual(free.plot.w + 1e-9);
    expect(equal.plot.h).toBeLessThanOrEqual(free.plot.h + 1e-9);
  });

  it('places each strip shape at its slice centre, inside its band', () => {
    const g = figureGeometry(900, 600, layout, true);
    const x = stripPlacement('x', layout, g);
    const y = stripPlacement('y', layout, g);
    for (let k = 0; k < 5; k++) {
      expect(x.centre(k)[0]).toBeCloseTo(g.px(layout.x.centres[k]), 9);
      expect(y.centre(k)[1]).toBeCloseTo(g.py(layout.y.centres[k]), 9);
      // The largest display radius, 0.5·step/1.1, fits across the band.
      expect((x.scale * 0.5 * layout.x.step) / 1.1).toBeLessThanOrEqual(g.xBand.h / 2);
    }
  });
});

describe('slicerFigureSvg', () => {
  const geometry = figureGeometry(900, 600, layout, true);
  const points = { score: xy, dims: 2, n: N, colouring: null };

  it('draws every point, the 4 + 4 inner bounds, the 25 square counts and both strips', () => {
    const svg = slicerFigureSvg({ layout, geometry, points, strips: { x: strip('x'), y: strip('y') }, legend: null, title: 'Space Slicer & <test>' });
    const extent = figureExtent(geometry);
    expect(extent.width).toBeLessThanOrEqual(900);
    expect(extent.height).toBeLessThan(600); // Equal axes leaves empty space below, cropped
    expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${extent.width}" height="${extent.height}"`)).toBe(true);
    expect(svg).toContain('<title>Space Slicer &amp; &lt;test&gt;</title>');
    expect(count(svg, /h2\.5v2\.5h-2\.5z/g)).toBe(N); // one square per point
    expect(svg).toContain(`fill="${SLICER_COLOURS.points}"`);
    expect(count(svg, new RegExp(`<line [^>]*stroke="${SLICER_COLOURS.x}"`, 'g'))).toBe(4);
    expect(count(svg, new RegExp(`<line [^>]*stroke="${SLICER_COLOURS.y}"`, 'g'))).toBe(4);
    const counts = svg.slice(svg.indexOf('data-testid="square-counts"'), svg.indexOf('data-testid="x-strip"'));
    expect([...counts.matchAll(/>([\d,]+)<\/text>/g)].map((m) => Number(m[1].replace(/,/g, '')))).toEqual(layout.squareCounts.flat());
    expect(count(svg, new RegExp(`<path d="M[^"]*Z" fill="none" stroke="${SLICER_COLOURS.x}"`, 'g'))).toBe(5);
    expect(count(svg, new RegExp(`<path d="M[^"]*Z" fill="none" stroke="${SLICER_COLOURS.y}"`, 'g'))).toBe(5);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
  });

  it('leaves the strips out when they are not computed, and marks an empty slice', () => {
    const none = slicerFigureSvg({ layout, geometry, points, strips: null, legend: null, title: 't' });
    expect(none).not.toMatch(/<path d="M[^"]*Z" fill="none"/);
    const wide = slicerLayout(xy, 2, 5, 50); // Experiment 1 has one empty y slice at 50
    expect(wide.y.members.some((m) => m.length === 0)).toBe(true);
    {
      const g = figureGeometry(900, 2400, wide, false);
      const shapes = wide.y.members.map((m, k) => ({ axis: 'y' as const, slice: k, count: m.length, reference: -1, centre: wide.y.centres[k], shape: m.length === 0 ? null : square, collapsed: false }));
      const svg = slicerFigureSvg({ layout: wide, geometry: g, points, strips: { x: strip('x'), y: shapes }, legend: null, title: 't' });
      expect(svg).toMatch(/font-style="italic">(empty|–)<\/text>/);
    }
  });

  it('paints by group, group by group and "no group" last, with a legend', () => {
    const colouring = groupCategories(stack, EXPERIMENT1_GROUPS);
    const names = EXPERIMENT1_GROUPS.map((g) => g.name);
    const legend = names.map((name, k) => ({ name, colour: colouring.colours[k] }));
    const svg = slicerFigureSvg({ layout, geometry, points: { ...points, colouring }, strips: null, legend, title: 't' });
    expect(svg).toContain(`height="${figureExtent(geometry).height + 20}"`); // the legend row
    const paths = [...svg.matchAll(/<path fill="(#[0-9a-f]{6})" d="([^"]*)"/g)].map((m) => ({ colour: m[1], n: count(m[2], /z/g) }));
    // Experiment 1's groups cover every stack: two paths, siKif1C first.
    expect(paths.map((p) => p.colour)).toEqual(groupColours(EXPERIMENT1_GROUPS));
    const m = groupMembership(stack, EXPERIMENT1_GROUPS);
    expect(paths.map((p) => p.n)).toEqual(m.counts);
    for (const name of names) expect(svg).toContain(`>${name}</text>`);
  });
});

describe('histogramBars and histogramsSvg', () => {
  const m = groupMembership(stack, EXPERIMENT1_GROUPS);
  const palette = [...groupColours(EXPERIMENT1_GROUPS), NO_GROUP_COLOUR];

  it("gives each group's shares, adding up to 1 over the squares", () => {
    const bars = histogramBars(layout, ['siKif1C', 'siControl'], m, palette);
    expect(bars.names).toEqual(['siKif1C', 'siControl']); // every shape is in a group
    for (let g = 0; g < 2; g++) expect(bars.shares.flat().reduce((a, cell) => a + cell[g], 0)).toBeCloseTo(1, 12);
    // The tallest bar at 5 × 5: siControl in y_4 x_3, 477 of its 2,836 shapes (16.8%). B's week-6 log
    // said siKif1C in y_4 x_1 (16.6%); that is the third tallest (corrected in the week-7 log).
    expect(bars.top).toBe(bars.shares[3][2][1]);
    expect(bars.top).toBe(477 / 2836);
    expect((bars.top * 100).toFixed(1)).toBe('16.8');
  });

  it('with no groups, one bar per square: its share of all shapes', () => {
    const bars = histogramBars(layout, [], groupMembership(stack, []), [NO_GROUP_COLOUR]);
    expect(bars.colours).toEqual([NO_GROUP_COLOUR]);
    expect(bars.shares.flat().map((c) => c[0] * N)).toEqual(layout.squareCounts.flat().map((c) => expect.closeTo(c, 9) as unknown as number));
  });

  it('writes one box per square, highest y slice first, with the caption and the legend', () => {
    const bars = histogramBars(layout, ['siKif1C', 'siControl'], m, palette);
    const { svg, width, height } = histogramsSvg(layout, bars, 'grid');
    expect(svg).toContain(`width="${width}" height="${height}"`);
    const squares = [...svg.matchAll(/data-square="(y_\d+_x_\d+)"/g)].map((s) => s[1]);
    expect(squares).toHaveLength(25);
    expect(squares[0]).toBe('y_5_x_1');
    expect(squares[24]).toBe('y_1_x_5');
    expect(svg).toContain('tallest bar 16.8%');
    expect(svg).toContain('>siKif1C</text>');
  });
});
