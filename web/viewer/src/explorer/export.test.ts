/**
 * Tests for the Explorer's exports (U2): the selection CSV (1-based, header, round trip) and the SVG.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 */
import { describe, expect, it } from 'vitest';
import { AVERAGE_COLOUR, describeFilters, figureSvg, parseSelectionCsv, selectionCsv } from './export';

const context = { dataset: { id: 'sse-experiment-1', revision: '2', title: 'Experiment 1' }, filters: 'stacks 1-45', hidden: 3 };
const columns = { stack: Uint16Array.of(1, 1, 2, 46), track: Uint32Array.of(0, 0, 4, 9), frame: Uint16Array.of(0, 1, 0, 6) };

describe('selectionCsv', () => {
  it('writes 1-based index, stack, track and frame, under a header naming the bundle and filters', () => {
    const csv = selectionCsv(Uint32Array.of(0, 2, 3), columns, context);
    const lines = csv.trimEnd().split('\n');
    expect(lines).toContain('# dataset: sse-experiment-1, revision 2 (Experiment 1)');
    expect(lines).toContain('# filters: stacks 1-45');
    expect(lines.some((l) => l.startsWith('# shapes: 3 listed; 3 more selected but hidden'))).toBe(true);
    expect(lines.some((l) => l.includes('1-based'))).toBe(true);
    expect(lines.slice(-4)).toEqual(['index,stack,track,frame', '1,1,1,1', '3,2,5,1', '4,46,10,7']);
  });

  it('leaves out track and frame for a bundle without tracks', () => {
    const csv = selectionCsv(Uint32Array.of(1), { stack: columns.stack }, context);
    expect(csv.trimEnd().split('\n').slice(-2)).toEqual(['index,stack', '2,1']);
  });

  it('round-trips through parseSelectionCsv', () => {
    const indices = Uint32Array.of(0, 2, 3);
    const back = parseSelectionCsv(selectionCsv(indices, columns, context));
    expect(Array.from(back.indices)).toEqual([0, 2, 3]);
    expect(back.dataset).toEqual({ id: 'sse-experiment-1', revision: '2' });
  });

  it('keeps the header to one line per field when the title has a line break', () => {
    const csv = selectionCsv(Uint32Array.of(0), columns, { ...context, dataset: { ...context.dataset, title: 'two\nlines' } });
    expect(csv).toContain('(two lines)');
    expect(parseSelectionCsv(csv).indices).toEqual(Uint32Array.of(0));
  });

  it('reads a hand-written file and rejects a bad one', () => {
    expect(Array.from(parseSelectionCsv('stack,index\r\n3,10\r\n4,11\r\n').indices)).toEqual([9, 10]);
    expect(() => parseSelectionCsv('a,b\n1,2\n')).toThrow(/index/);
    expect(() => parseSelectionCsv('index\n0\n')).toThrow(/1-based/);
  });
});

describe('figureSvg', () => {
  const square = { re: Float64Array.of(0, 1, 1, 0), im: Float64Array.of(0, 0, 1, 1) };

  it('draws the average in MATLAB orange and the reference, with y pointing up', () => {
    const svg = figureSvg({ overlay: [square], reference: square, mean: square, title: 'a <b>' });
    expect(svg).toContain(AVERAGE_COLOUR);
    expect(svg).toContain('data-shape="reference"');
    expect(svg).toContain('<title>a &lt;b&gt;</title>');
    expect(svg).toContain('L1.00000 -1.00000'); // (1, 1) drawn at y = -1: up
  });

  it('leaves out what is not asked for', () => {
    const svg = figureSvg({ overlay: [], reference: null, mean: square });
    expect(svg).not.toContain('data-shape="reference"');
    expect(svg).toContain('data-shape="average"');
  });
});

describe('describeFilters', () => {
  it('words the filters', () => {
    expect(describeFilters(null, null)).toBe('none');
    expect(describeFilters(new Set([3, 1, 2, 7]), ['siKif1C'])).toBe('stacks 1-3, 7; groups siKif1C');
  });
});
