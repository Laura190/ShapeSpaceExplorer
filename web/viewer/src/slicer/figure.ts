/**
 * The Space Slicer's figure, laid out and written as SVG (ticket U3): the geometry the tab draws with,
 * and the SVG documents its "Save SVG" and "Save PNG" buttons export.
 *
 * @remarks
 * - **One layout for the screen and the files.** {@link figureGeometry}, {@link stripPlacement} and
 *   {@link histogramBars} are what `components/SlicerPanel.tsx` draws with. {@link slicerFigureSvg} and
 *   {@link histogramsSvg} write the same thing as standalone SVG, so an export is the figure as shown:
 *   the strips, the points, the bounds and the counts, and the group histograms.
 * - **Points in the SVG** are one path per colour (a 2.5-unit square each), painted in the screen's
 *   order: by group, group by group, "no group" last. Experiment 3's 37,818 points make about 1 MB.
 * - No DOM here, so the files can be tested in Node. Saving (downloads, PNG) is in the component.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3, week 7). The
 * geometry moved here from `SlicerPanel.tsx`, where B wrote it in week 6.
 */
import { squareGroupCounts, type GroupMembership } from '../data/groups';
import type { SlicerLayout } from './layout';
import { outlinePath, SLICER_COLOURS, type StripShape } from './strips';

const fmt = new Intl.NumberFormat('en-GB');

/** Page geometry of the figure: see {@link figureGeometry}. */
export interface Geometry {
  width: number;
  height: number;
  /** The scatter's box. */
  plot: { x: number; y: number; w: number; h: number };
  /** The strips' bands: the x strip above the plot, the y strip to its right. */
  xBand: { y: number; h: number };
  yBand: { x: number; w: number };
  /** Score → page. */
  px: (x: number) => number;
  py: (y: number) => number;
}

/**
 * Lays the figure out in a box: strips take about a sixth of the smaller side (60 to 140 px), the
 * scatter the rest. The scatter's limits are the outer bounds, as MATLAB's `xlim([b1(1) b1(end)])`;
 * with `equal`, one scale for both axes (MATLAB's `axes_equal` option).
 *
 * @param width - The box's width in pixels.
 * @param height - Its height.
 * @param layout - The slices.
 * @param equal - One scale for both axes.
 * @returns The geometry.
 */
export function figureGeometry(width: number, height: number, layout: SlicerLayout, equal: boolean): Geometry {
  const band = Math.round(Math.min(140, Math.max(60, Math.min(width, height) / 6)));
  const pad = 8;
  const labels = 18;
  const plot = { x: pad, y: band, w: Math.max(1, width - band - 2 * pad), h: Math.max(1, height - band - labels - pad) };
  const xb = layout.x.bounds;
  const yb = layout.y.bounds;
  const [x0, x1] = [xb[0], xb[xb.length - 1]];
  const [y0, y1] = [yb[0], yb[yb.length - 1]];
  let sx = x1 > x0 ? plot.w / (x1 - x0) : 0;
  let sy = y1 > y0 ? plot.h / (y1 - y0) : 0;
  // MATLAB's `axis equal` (the client's run): one scale for both axes; the box shrinks to fit.
  if (equal && sx > 0 && sy > 0) {
    sx = sy = Math.min(sx, sy);
    plot.w = Math.max(1, (x1 - x0) * sx);
    plot.h = Math.max(1, (y1 - y0) * sy);
  }
  return {
    width,
    height,
    plot,
    xBand: { y: 0, h: band - 4 },
    yBand: { x: plot.x + plot.w + 4, w: band - 4 },
    px: (x) => plot.x + (sx === 0 ? plot.w / 2 : (x - x0) * sx),
    py: (y) => plot.y + plot.h - (sy === 0 ? plot.h / 2 : (y - y0) * sy),
  };
}

/** Where one strip's shapes and labels go: see {@link stripPlacement}. */
export interface StripPlacement {
  /** Page units per score unit for the shapes. */
  scale: number;
  /** Page width (x) or height (y) of one slice. */
  slicePx: number;
  /** Slice k's shape centre on the page. */
  centre: (k: number) => [number, number];
  /** Where slice k's count is written. */
  countAt: (k: number) => [number, number];
  /** Whether the counts fit. */
  showCounts: boolean;
  /** "empty" in full, or a dash when the slice is narrow. */
  emptyText: string;
}

/**
 * Places one strip's shapes: each at its slice's centre, scaled to the plot's scale along the strip
 * and shrunk if it would not fit across the band. A display shape's largest radius is 0.5·step/1.1.
 *
 * @param axis - Which strip.
 * @param layout - The slices.
 * @param g - The figure's geometry.
 * @returns The placement.
 */
export function stripPlacement(axis: 'x' | 'y', layout: SlicerLayout, g: Geometry): StripPlacement {
  const slices = layout[axis];
  const n = slices.members.length;
  const span = slices.bounds[n] - slices.bounds[0] || 1;
  const along = axis === 'x' ? (g.px(slices.bounds[n]) - g.px(slices.bounds[0])) / span : (g.py(slices.bounds[0]) - g.py(slices.bounds[n])) / span;
  // The y strip keeps 36 px on its right for the counts.
  const across = axis === 'x' ? g.xBand.h - 12 : g.yBand.w - 36;
  const radius = (0.5 * slices.step) / 1.1;
  const scale = radius > 0 ? Math.min(along, (across / 2 - 8) / radius) : along;
  const slicePx = along * slices.step;
  return {
    scale,
    slicePx,
    centre: (k) => (axis === 'x' ? [g.px(slices.centres[k]), g.xBand.y + (g.xBand.h - 12) / 2] : [g.yBand.x + (g.yBand.w - 36) / 2, g.py(slices.centres[k])]),
    countAt: (k) => (axis === 'x' ? [g.px(slices.centres[k]), g.xBand.y + g.xBand.h - 2] : [g.yBand.x + g.yBand.w, g.py(slices.centres[k]) + 4]),
    showCounts: slicePx >= (axis === 'x' ? 34 : 13),
    emptyText: slicePx >= 40 ? 'empty' : '–',
  };
}

/**
 * The part of the box the figure uses: with Equal axes the plot shrinks, so an export is cropped to
 * the strips' and the plot's extent instead of keeping the empty part of the on-screen box.
 *
 * @param g - The figure's geometry.
 * @returns The width and height in pixels.
 */
export function figureExtent(g: Geometry): { width: number; height: number } {
  return { width: Math.ceil(Math.min(g.width, g.yBand.x + g.yBand.w + 8)), height: Math.ceil(Math.min(g.height, g.plot.y + g.plot.h + 8)) };
}

/** Whether the square counts fit in their squares (at least 34 × 16 px). */
export const squareCountsFit = (layout: SlicerLayout, g: Geometry): boolean => g.plot.w / layout.nx >= 34 && g.plot.h / layout.ny >= 16;

// ---------------------------------------------------------------------------------------------
// The histograms

/** The grid squares' bars: see {@link histogramBars}. */
export interface HistogramBars {
  /** `shares[k][j][g]`: bar g's share in square (y slice k, x slice j). */
  shares: number[][][];
  /** Bar colours, in order. */
  colours: string[];
  /** Bar names, for the legend, in order. */
  names: string[];
  /** The tallest share; bars are scaled to it. */
  top: number;
  /** "group" or "shape set", for the caption. */
  per: string;
}

/**
 * The grid squares' group histograms, as MATLAB's `4_Histo_Group_square` figure (`write2Histo`): bar g
 * in a square is the share of group g's shapes that fall in it (`matrix(j,i,k)/sum(matrix(:,:,k))`).
 * "No group" gets its grey bar when some shapes are in none. With no groups: one bar per square, its
 * share of all shapes (`write2HistOverview`). Bars are scaled to the largest share (MATLAB fixes the
 * axis at 0 to 1; a departure on purpose, in the plan's U3 row).
 *
 * @param layout - The slices.
 * @param names - The groups' names, in order.
 * @param membership - Which shapes are in which group.
 * @param palette - Each group's colour, then "no group"'s.
 * @returns The bars.
 */
export function histogramBars(layout: SlicerLayout, names: readonly string[], membership: GroupMembership, palette: readonly string[]): HistogramBars {
  const none = palette[palette.length - 1];
  if (names.length === 0) {
    const total = layout.squareCounts.flat().reduce((a, c) => a + c, 0);
    const shares = layout.squareCounts.map((row) => row.map((c) => [total === 0 ? 0 : c / total]));
    return { shares, colours: [none], names: ['all shapes'], top: Math.max(1e-12, ...shares.flat(2)), per: 'shape set' };
  }
  const counts = squareGroupCounts(layout.squares, membership);
  // "No group": shapes in no group (shapes in two groups don't happen in checked groups).
  const withNoGroup = membership.nNoGroup > 0;
  const shares = counts.map((row, k) =>
    row.map((cell, j) => {
      const out = cell.map((c, g) => (membership.counts[g] === 0 ? 0 : c / membership.counts[g]));
      if (withNoGroup) {
        let c = 0;
        for (const i of layout.squares[k][j]) if (membership.groupsPerShape[i] === 0) c++;
        out.push(c / membership.nNoGroup);
      }
      return out;
    }),
  );
  return {
    shares,
    colours: [...palette.slice(0, names.length), ...(withNoGroup ? [none] : [])],
    names: [...names, ...(withNoGroup ? ['no group'] : [])],
    top: Math.max(1e-12, ...shares.flat(2)),
    per: 'group',
  };
}

/** The histogram cell's side in pixels: 6 to 56, about 260 px for the grid's longer side. */
export const histogramCell = (layout: SlicerLayout): number => Math.max(6, Math.min(56, Math.floor(260 / Math.max(layout.nx, layout.ny))));

/** The caption above the histograms. */
export const histogramCaption = (bars: HistogramBars): string =>
  `Grid squares: share of each ${bars.per}'s shapes per square (tallest bar ${(bars.top * 100).toFixed(1)}%)`;

/**
 * The bars of one square, as rectangles in a `cell` × `cell` box.
 *
 * @param shares - The square's shares.
 * @param bars - All the bars (for the colours and the scale).
 * @param cell - The box's side.
 * @returns One rectangle per bar.
 */
export function squareBars(shares: readonly number[], bars: HistogramBars, cell: number): { x: number; y: number; w: number; h: number; colour: string }[] {
  const w = (cell - 4) / bars.colours.length;
  return shares.map((s, g) => {
    const h = ((cell - 4) * s) / bars.top;
    return { x: 2 + g * w, y: cell - 2 - h, w: Math.max(1, w - 1), h, colour: bars.colours[g] };
  });
}

// ---------------------------------------------------------------------------------------------
// The SVG files

/** The points and how to colour them: `colouring` from `groupCategories`, or `null` for MATLAB's orange. */
export interface FigurePoints {
  score: Float64Array;
  dims: number;
  n: number;
  colouring: { category: ArrayLike<number>; colours: readonly string[] } | null;
}

/** What {@link slicerFigureSvg} draws. */
export interface FigureContent {
  layout: SlicerLayout;
  geometry: Geometry;
  points: FigurePoints;
  /** The strip shapes, or `null` if they aren't computed (the strips are left out). */
  strips: { x: StripShape[]; y: StripShape[] } | null;
  /** The legend under the plot (name and colour), or `null`. */
  legend: { name: string; colour: string }[] | null;
  /** The document's `<title>`. */
  title: string;
}

const FONT = 'font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="11"';

const escapeXml = (text: string): string =>
  text.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] ?? c);

const r2 = (v: number): string => String(Math.round(v * 100) / 100);

/**
 * The Slicer's figure as a standalone SVG document, as the tab shows it: the points, the outer box
 * and the bounds, each square's count when it fits, both strips with their counts, and the legend.
 *
 * @param c - What to draw.
 * @returns The SVG text, {@link figureExtent} in size plus 20 px for a legend.
 */
export function slicerFigureSvg(c: FigureContent): string {
  const { layout, geometry: g, points } = c;
  const legendRow = c.legend !== null && c.legend.length > 0 ? 20 : 0;
  const extent = figureExtent(g);
  const width = extent.width;
  const height = extent.height + legendRow;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<title>${escapeXml(c.title)}</title>`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
  ];

  // Points, clipped to the plot as on screen; one path per colour, in the screen's order.
  const { plot } = g;
  out.push(`<clipPath id="plot"><rect x="${r2(plot.x)}" y="${r2(plot.y)}" width="${r2(plot.w)}" height="${r2(plot.h)}"/></clipPath>`);
  out.push('<g data-testid="points" clip-path="url(#plot)">');
  const dot = 2.5;
  const paint = (k: number, colour: string): void => {
    const parts: string[] = [];
    for (let i = 0; i < points.n; i++) {
      if (points.colouring !== null && points.colouring.category[i] !== k) continue;
      const x = g.px(points.score[i * points.dims]) - dot / 2;
      const y = g.py(points.score[i * points.dims + 1]) - dot / 2;
      parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h${dot}v${dot}h-${dot}z`);
    }
    if (parts.length > 0) out.push(`<path fill="${colour}" d="${parts.join('')}"/>`);
  };
  if (points.colouring === null) paint(-1, SLICER_COLOURS.points);
  else points.colouring.colours.forEach((colour, k) => paint(k, colour));
  out.push('</g>');

  // The outer box and the inner bounds: x in blue, y in green.
  out.push(`<g data-testid="slice-bounds" fill="none" stroke-width="1.5">`);
  out.push(`<rect x="${r2(plot.x)}" y="${r2(plot.y)}" width="${r2(plot.w)}" height="${r2(plot.h)}" stroke="${SLICER_COLOURS.bounds}" stroke-width="1"/>`);
  for (const v of Array.from(layout.x.bounds).slice(1, -1)) out.push(`<line x1="${r2(g.px(v))}" x2="${r2(g.px(v))}" y1="${r2(plot.y)}" y2="${r2(plot.y + plot.h)}" stroke="${SLICER_COLOURS.x}"/>`);
  for (const v of Array.from(layout.y.bounds).slice(1, -1)) out.push(`<line x1="${r2(plot.x)}" x2="${r2(plot.x + plot.w)}" y1="${r2(g.py(v))}" y2="${r2(g.py(v))}" stroke="${SLICER_COLOURS.y}"/>`);
  out.push('</g>');

  // Square counts, with a white halo as on screen.
  if (squareCountsFit(layout, g)) {
    out.push(`<g data-testid="square-counts" ${FONT} fill="#444" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">`);
    layout.squareCounts.forEach((row, k) =>
      row.forEach((count, j) => out.push(`<text x="${r2(g.px(layout.x.bounds[j]) + 3)}" y="${r2(g.py(layout.y.bounds[k + 1]) + 12)}">${fmt.format(count)}</text>`)),
    );
    out.push('</g>');
  }

  // The strips.
  for (const axis of ['x', 'y'] as const) {
    const place = stripPlacement(axis, layout, g);
    const shapes = c.strips?.[axis] ?? null;
    const colour = SLICER_COLOURS[axis];
    out.push(`<g data-testid="${axis}-strip" ${FONT}>`);
    layout[axis].members.forEach((members, k) => {
      const [cx, cy] = place.centre(k);
      const shape = shapes?.[k]?.shape ?? null;
      if (shape !== null) out.push(`<path d="${outlinePath(shape, cx, cy, place.scale)}" fill="none" stroke="${colour}" stroke-width="1.5"/>`);
      if (shapes !== null && members.length === 0) out.push(`<text x="${r2(cx)}" y="${r2(cy)}" text-anchor="middle" fill="#999" font-style="italic">${place.emptyText}</text>`);
      if (place.showCounts) {
        const [tx, ty] = place.countAt(k);
        out.push(`<text x="${r2(tx)}" y="${r2(ty)}" text-anchor="${axis === 'x' ? 'middle' : 'end'}" fill="#444">${fmt.format(members.length)}</text>`);
      }
    });
    out.push('</g>');
  }

  // The legend, under the plot.
  if (legendRow > 0) {
    out.push(`<g data-testid="legend" ${FONT} fill="#444">`);
    let x = plot.x;
    const y = extent.height + 6;
    for (const item of c.legend!) {
      out.push(`<rect x="${r2(x)}" y="${y}" width="10" height="10" fill="${item.colour}"/>`);
      out.push(`<text x="${r2(x + 14)}" y="${y + 9}">${escapeXml(item.name)}</text>`);
      x += 14 + 7 * item.name.length + 16;
    }
    out.push('</g>');
  }
  out.push('</svg>');
  return out.join('\n');
}

/**
 * The grid squares' histograms as a standalone SVG document: the caption, the grid (highest y slice at
 * the top, as on screen) and a legend of the bars.
 *
 * @param layout - The slices.
 * @param bars - From {@link histogramBars}.
 * @param title - The document's `<title>`.
 * @returns The SVG text, and its size.
 */
export function histogramsSvg(layout: SlicerLayout, bars: HistogramBars, title: string): { svg: string; width: number; height: number } {
  const cell = histogramCell(layout);
  const gap = 2;
  const top = 24;
  const grid = { w: layout.nx * (cell + gap), h: layout.ny * (cell + gap) };
  const caption = histogramCaption(bars);
  const legendWidth = bars.names.reduce((w, name) => w + 14 + 7 * name.length + 16, 0);
  const width = Math.max(grid.w + 16, 6.2 * caption.length + 16, legendWidth + 16);
  const height = top + grid.h + 28;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(width)}" height="${height}" viewBox="0 0 ${Math.ceil(width)} ${height}">`,
    `<title>${escapeXml(title)}</title>`,
    `<rect width="${Math.ceil(width)}" height="${height}" fill="#ffffff"/>`,
    `<text x="8" y="15" ${FONT} fill="#444">${escapeXml(caption)}</text>`,
  ];
  for (let r = 0; r < layout.ny; r++) {
    const k = layout.ny - 1 - r;
    for (let j = 0; j < layout.nx; j++) {
      const ox = 8 + j * (cell + gap);
      const oy = top + r * (cell + gap);
      out.push(`<g data-square="y_${k + 1}_x_${j + 1}" transform="translate(${ox} ${oy})">`);
      out.push(`<rect x="0.5" y="0.5" width="${cell - 1}" height="${cell - 1}" fill="none" stroke="#dddddd"/>`);
      for (const b of squareBars(bars.shares[k][j], bars, cell)) out.push(`<rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" fill="${b.colour}"/>`);
      out.push('</g>');
    }
  }
  let x = 8;
  const y = top + grid.h + 8;
  out.push(`<g data-testid="legend" ${FONT} fill="#444">`);
  bars.names.forEach((name, g) => {
    out.push(`<rect x="${r2(x)}" y="${y}" width="10" height="10" fill="${bars.colours[g]}"/>`);
    out.push(`<text x="${r2(x + 14)}" y="${y + 9}">${escapeXml(name)}</text>`);
    x += 14 + 7 * name.length + 16;
  });
  out.push('</g>');
  out.push('</svg>');
  return { svg: out.join('\n'), width: Math.ceil(width), height };
}
