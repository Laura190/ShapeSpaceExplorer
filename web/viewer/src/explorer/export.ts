/**
 * The Explorer's exports (ticket U2): the average panel as SVG (and PNG, from the SVG), and the
 * selected shapes as CSV for MATLAB.
 *
 * @remarks
 * - **CSV indices are 1-based**, as MATLAB's: `index` is the `CellShapeData.point` index, `track` the
 *   `BigCellDataStruct` entry (`AbsIdx`), `frame` the position in the track from 1. The header says so,
 *   and names the bundle (dataset id and revision) and the filters, in lines starting with `#`, so
 *   MATLAB reads it with `readtable(file, 'CommentStyle', '#')`.
 * - **Only the shown selection** is listed (the store's `selectedVisible`); the header counts the
 *   selected shapes the filters hide.
 * - Saving files (PNG, downloads) needs the DOM, so it is in `save.ts`; this module also runs in Node
 *   (the e2e tests read CSVs with it).
 * - **The SVG** is what the panel shows: x is the real part and y the imaginary part, as MATLAB's
 *   `plot(avshape)`, with y up, and equal axes.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1): a sampled average
 * says so in the CSV's header (`average`) and as visible text in the figure (`note`), so the PNG shows it too.
 */
import { formatRanges } from '../data/ranges';
import type { ComplexArray } from '../engine/complex';

/** MATLAB's orange for the average (`InteractiveShapeSlicer.m`: `[237 94 48]/255`). */
export const AVERAGE_COLOUR = '#ed5e30';
/** The reference shape's colour. */
export const REFERENCE_COLOUR = '#1f4e79';
/** The overlay's colour; drawn faint. */
export const OVERLAY_COLOUR = '#606060';

/** What the CSV's header records. */
export interface CsvContext {
  dataset: { id: string; revision: string; title: string };
  /** The filters in words, for example "stacks 1-45; groups siKif1C"; "none" when nothing is filtered. */
  filters: string;
  /** Selected shapes hidden by the filters (not listed). */
  hidden: number;
  /** R1: how the average shown was computed, when it was over a sample: "approximate (5,000 of 37,818), …". */
  average?: string;
}

/** Characters that would end a header line. */
const oneLine = (text: string): string => text.replace(/[\r\n]+/g, ' ');

/**
 * The selected shapes as CSV, for MATLAB.
 *
 * @param indices - The shown selected shapes, 0-based, ascending.
 * @param columns - Each shape's stack, and track and frame (0-based) when the bundle has tracks.
 * @param context - The bundle and filters, for the header.
 * @returns The file's text, with `\n` line ends.
 */
export function selectionCsv(
  indices: ArrayLike<number>,
  columns: { stack: ArrayLike<number>; track?: ArrayLike<number>; frame?: ArrayLike<number> },
  context: CsvContext,
): string {
  const tracks = columns.track !== undefined && columns.frame !== undefined;
  const lines = [
    '# ShapeSpaceExplorer viewer: selected shapes',
    `# dataset: ${oneLine(context.dataset.id)}, revision ${oneLine(context.dataset.revision)} (${oneLine(context.dataset.title)})`,
    `# filters: ${oneLine(context.filters)}`,
    `# shapes: ${indices.length} listed; ${context.hidden} more selected but hidden by the filters, not listed`,
    ...(context.average !== undefined ? [`# average: ${oneLine(context.average)}`] : []),
    '# indices are 1-based, as in MATLAB: index = CellShapeData.point index' +
      (tracks ? '; track = BigCellDataStruct entry (AbsIdx); frame = position in the track, from 1' : ''),
    "# MATLAB: T = readtable('this-file.csv', 'CommentStyle', '#'); idx = T.index;",
    tracks ? 'index,stack,track,frame' : 'index,stack',
  ];
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    lines.push(tracks ? `${i + 1},${columns.stack[i]},${columns.track![i] + 1},${columns.frame![i] + 1}` : `${i + 1},${columns.stack[i]}`);
  }
  return lines.join('\n') + '\n';
}

/** What {@link parseSelectionCsv} reads back. */
export interface ParsedSelection {
  /** 0-based shape indices, in file order. */
  indices: Uint32Array;
  /** The dataset id and revision from the header, or `null` if the line is missing. */
  dataset: { id: string; revision: string } | null;
}

/**
 * Reads a selection CSV written by {@link selectionCsv} (or by hand: a header row with an `index`
 * column of 1-based indices; `#` lines are comments).
 *
 * @param text - The file's text.
 * @returns The indices, 0-based, and the dataset named in the header.
 * @throws `Error` if there is no `index` column or an index is not a positive integer.
 */
export function parseSelectionCsv(text: string): ParsedSelection {
  let dataset: ParsedSelection['dataset'] = null;
  let column = -1;
  const out: number[] = [];
  for (const [n, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line === '') continue;
    if (line.startsWith('#')) {
      const m = /^#\s*dataset:\s*(.*), revision (\S+)/.exec(line);
      if (m !== null) dataset = { id: m[1], revision: m[2] };
      continue;
    }
    const cells = line.split(',').map((c) => c.trim());
    if (column < 0) {
      column = cells.indexOf('index');
      if (column < 0) throw new Error(`Line ${n + 1}: the header has no "index" column`);
      continue;
    }
    const value = Number(cells[column]);
    if (!Number.isInteger(value) || value < 1) throw new Error(`Line ${n + 1}: "${cells[column]}" is not a 1-based index`);
    out.push(value - 1);
  }
  if (column < 0) throw new Error('The file has no header row with an "index" column');
  return { indices: Uint32Array.from(out), dataset };
}

/** What the average panel draws. */
export interface Figure {
  /** Faint outlines behind (the overlay), or none. */
  overlay: readonly ComplexArray[];
  /** The reference shape, or `null` to leave it out. */
  reference: ComplexArray | null;
  /** The average, or `null` to leave it out. */
  mean: ComplexArray | null;
  /** A title line, or none. */
  title?: string;
  /** R1: a line drawn under the shapes, visible in the PNG too (for example "approximate (5,000 of 37,818)"). */
  note?: string;
}

const escapeXml = (text: string): string =>
  text.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] ?? c);

/** An outline as an SVG path, closed; y flipped so it points up. */
function pathData(z: ComplexArray): string {
  const parts: string[] = [];
  for (let k = 0; k < z.re.length; k++) parts.push(`${k === 0 ? 'M' : 'L'}${z.re[k].toPrecision(6)} ${(-z.im[k]).toPrecision(6)}`);
  return parts.join('') + 'Z';
}

/**
 * The average panel as a standalone SVG document.
 *
 * @param figure - What to draw.
 * @param size - The width and height in pixels (default 360 × 360).
 * @returns The SVG text; an empty frame if there is nothing to draw.
 */
export function figureSvg(figure: Figure, size: { width: number; height: number } = { width: 360, height: 360 }): string {
  const shapes = [...figure.overlay, ...(figure.reference ? [figure.reference] : []), ...(figure.mean ? [figure.mean] : [])];
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const z of shapes) {
    for (let k = 0; k < z.re.length; k++) {
      const x = z.re[k];
      const y = -z.im[k];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (!(x1 > x0) || !(y1 > y0)) [x0, x1, y0, y1] = [-1, 1, -1, 1];
  const pad = 0.06 * Math.max(x1 - x0, y1 - y0);
  // A note takes a band under the shapes, a tenth of the view high.
  const band = figure.note ? 0.1 * Math.max(x1 - x0, y1 - y0) : 0;
  y1 += band;
  const view = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map((v) => v.toPrecision(6)).join(' ');
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="${view}" preserveAspectRatio="xMidYMid meet">`,
    figure.title ? `<title>${escapeXml(figure.title)}</title>` : '',
    `<rect x="${(x0 - pad).toPrecision(6)}" y="${(y0 - pad).toPrecision(6)}" width="${(x1 - x0 + 2 * pad).toPrecision(6)}" height="${(y1 - y0 + 2 * pad).toPrecision(6)}" fill="#ffffff"/>`,
  ];
  if (figure.overlay.length > 0) {
    out.push(`<g fill="none" stroke="${OVERLAY_COLOUR}" stroke-opacity="${figure.overlay.length > 100 ? 0.12 : 0.3}" stroke-width="0.6" vector-effect="non-scaling-stroke">`);
    for (const z of figure.overlay) out.push(`<path d="${pathData(z)}" vector-effect="non-scaling-stroke"/>`);
    out.push('</g>');
  }
  if (figure.reference) {
    out.push(`<path data-shape="reference" d="${pathData(figure.reference)}" fill="none" stroke="${REFERENCE_COLOUR}" stroke-width="1.5" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/>`);
  }
  if (figure.mean) {
    out.push(`<path data-shape="average" d="${pathData(figure.mean)}" fill="none" stroke="${AVERAGE_COLOUR}" stroke-width="3" vector-effect="non-scaling-stroke"/>`);
  }
  if (figure.note) {
    const size = (0.45 * band).toPrecision(4);
    out.push(`<text data-note="" x="${((x0 + x1) / 2).toPrecision(6)}" y="${(y1 - 0.25 * band).toPrecision(6)}" font-family="sans-serif" font-size="${size}" text-anchor="middle" fill="#333333">${escapeXml(figure.note)}</text>`);
  }
  out.push('</svg>');
  return out.filter((s) => s !== '').join('\n');
}

/**
 * Describes the filters in words for the CSV header.
 *
 * @param stacks - Stacks shown, or `null` for all.
 * @param groups - Group names shown, or `null` for all.
 * @returns For example "stacks 1-3, 7; groups siKif1C", or "none".
 */
export function describeFilters(stacks: ReadonlySet<number> | null, groups: readonly string[] | null): string {
  const parts: string[] = [];
  if (stacks !== null) parts.push(`stacks ${stacks.size === 0 ? '(none)' : formatRanges([...stacks].sort((a, b) => a - b))}`);
  if (groups !== null) parts.push(`groups ${groups.join(', ')}`);
  return parts.length === 0 ? 'none' : parts.join('; ');
}
