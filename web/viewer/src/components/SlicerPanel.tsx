/**
 * The Space Slicer tab (ticket U3), laid out as MATLAB's combined figure (`SpaceSlicer.m:66-89`,
 * `plotFigureGrid`): the x strip of average shapes along the top (blue), the y strip down the right
 * (green, highest slice at the top), and the scatter with the slice bounds between them. Beside it, the
 * grid squares' group histograms (`write2Histo`). Both CSV tables download from the toolbar.
 *
 * - **Counts** (1 to 50 a side, hash `xs`, `ys`) recompute the slices, bounds, square counts and
 *   histograms at once, on the main thread (no engine work).
 * - **Strips** are computed on the bundle's engine (A's `store/engine.ts`), all slices in one pass,
 *   coalesced ({@link StripsController}), and only while this tab is shown. Each strip shows its
 *   progress while it computes; an empty slice shows "empty".
 * - **Points** are MATLAB's orange, or coloured by group with the legend when the view colours by group.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { groupCategories, NO_GROUP_COLOUR } from '../groups/colours';
import { squareGroupCounts } from '../data/groups';
import { GROUP_CSV, groupHistogramsCsvFor, slicerLayout, SQUARE_CSV, squareHistogramsCsv, type SlicerLayout } from '../slicer/layout';
import { computeStrips, outlinePath, SLICER_COLOURS, type StripShape } from '../slicer/strips';
import { StripsController, type StripsJob, type StripsState } from '../slicer/strips-state';
import { coalescer, engine } from '../store/engine';
import { MAX_SLICES } from '../store/hash';
import { groupPalette, groups, membership, ready, settings, updateSettings } from '../store/store';
import { onePassAverager } from '../validate/averages';
import { downloadText } from './download';
import { Legend } from './Legend';

const fmt = new Intl.NumberFormat('en-GB');

/** The Space Slicer tab. `active`: whether its tab is shown (heavy work only then, U1 view rule). */
export function SlicerPanel({ active }: { active: boolean }) {
  const b = ready.value;
  const { xSlices: nx, ySlices: ny } = settings.value.slicer;
  const byGroup = settings.value.colourBy.kind === 'group' && groups.value.groups.length > 0;
  const points = b?.points ?? null;
  const layout = useMemo(() => (points === null ? null : slicerLayout(points.score, points.dims, nx, ny)), [points, nx, ny]);

  // MATLAB's `axes_equal` option; on, as in the client's figures.
  const [equal, setEqual] = useState(true);

  // One strips controller per engine (per open bundle).
  const eng = engine.value;
  const controller = useMemo(
    () =>
      eng === null
        ? null
        : new StripsController(coalescer((job: StripsJob, signal, e) => computeStrips(job.layout, onePassAverager(e.pool, e.source, e.layout), signal, job.onProgress))),
    [eng],
  );
  useEffect(() => () => controller?.dispose(), [controller]);
  useEffect(() => {
    if (controller === null || layout === null) return;
    if (active) controller.show(layout);
    else controller.pause();
  }, [controller, layout, active]);

  if (b === null || layout === null) return null;
  const stripState: StripsState = controller?.state.value ?? { kind: 'idle' };

  const setCount = (axis: 'xSlices' | 'ySlices', value: number): void => {
    if (!Number.isInteger(value) || value < 1 || value > MAX_SLICES) return;
    updateSettings((s) => ({ ...s, slicer: { ...s.slicer, [axis]: value } }));
  };

  const names = groups.value.groups.map((g) => g.name);
  const m = membership.value;

  return (
    <>
      <div class="toolbar slicer-toolbar">
        <SliceCount label="x slices" value={nx} onChange={(v) => setCount('xSlices', v)} />
        <SliceCount label="y slices" value={ny} onChange={(v) => setCount('ySlices', v)} />
        <label>
          <input type="checkbox" checked={equal} onChange={(e) => setEqual(e.currentTarget.checked)} /> Equal axes
        </label>
        <span class="muted" data-testid="strip-status" aria-live="polite">
          {stripStatus(stripState, eng !== null, layout)}
        </span>
        <span class="downloads">
          <button type="button" onClick={() => downloadText(squareHistogramsCsv(layout.squareCounts), SQUARE_CSV, 'text/csv')}>
            Download square counts (CSV)
          </button>{' '}
          <button
            type="button"
            disabled={names.length === 0 || m === null}
            title={names.length === 0 ? 'Add groups with "Edit groups…" first' : undefined}
            onClick={() => m !== null && downloadText(groupHistogramsCsvFor(layout, names, m), GROUP_CSV, 'text/csv')}
          >
            Download group counts (CSV)
          </button>
        </span>
        {byGroup && <Legend />}
      </div>
      <div class="slicer-body">
        <SlicerFigure layout={layout} strips={stripState} byGroup={byGroup} active={active} equal={equal} />
        <SquareHistograms layout={layout} />
      </div>
    </>
  );
}

/** One slice count: a slider and a number box, kept in step. */
function SliceCount({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = `slicer-${label.replace(' ', '-')}`;
  return (
    <span class="slice-count">
      <label for={id}>{label}</label>{' '}
      <input type="range" min={1} max={MAX_SLICES} step={1} value={value} aria-label={`${label} (slider)`} onInput={(e) => onChange(e.currentTarget.valueAsNumber)} />{' '}
      <input id={id} type="number" min={1} max={MAX_SLICES} step={1} value={value} onChange={(e) => onChange(e.currentTarget.valueAsNumber)} />
    </span>
  );
}

/** The toolbar's line about the strips. */
function stripStatus(state: StripsState, haveEngine: boolean, layout: SlicerLayout): string {
  if (!haveEngine) return 'Starting the workers for the strips…';
  const forThese = state.kind !== 'idle' && state.nx === layout.nx && state.ny === layout.ny;
  if (!forThese) return '';
  if (state.kind === 'computing') return `Averaging the strips… ${Math.round(state.progress * 100)}%`;
  if (state.kind === 'error') return `The strips could not be computed: ${state.message}`;
  if (state.kind === 'done') return `Strips averaged in ${fmt.format(Math.round(state.ms))} ms`;
  return '';
}

// ---------------------------------------------------------------------------------------------
// The figure

/** Page geometry of the figure: see {@link figureGeometry}. */
interface Geometry {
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
 */
function figureGeometry(width: number, height: number, layout: SlicerLayout, equal: boolean): Geometry {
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

function SlicerFigure({ layout, strips, byGroup, active, equal }: { layout: SlicerLayout; strips: StripsState; byGroup: boolean; active: boolean; equal: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const b = ready.value!;
  const groupList = groups.value.groups;
  const colouring = useMemo(() => (byGroup ? groupCategories(b.points.stack, groupList) : null), [byGroup, groupList, b.points.stack]);

  // A hidden tab's box is 0 × 0 (U1 view rule): keep the last size until shown again.
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = (): void => {
      if (el.clientWidth > 0 && el.clientHeight > 0) setSize((s) => (s?.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const geometry = size === null ? null : figureGeometry(size.width, size.height, layout, equal);

  // The points, on a 2D canvas under the SVG (Experiment 3's 37,818 points draw in a few ms).
  useEffect(() => {
    const c = canvas.current;
    if (c === null || geometry === null || !active) return;
    const ratio = window.devicePixelRatio || 1;
    const { plot } = geometry;
    c.width = Math.round(plot.w * ratio);
    c.height = Math.round(plot.h * ratio);
    c.style.left = `${plot.x}px`;
    c.style.top = `${plot.y}px`;
    c.style.width = `${plot.w}px`;
    c.style.height = `${plot.h}px`;
    const ctx = c.getContext('2d');
    if (ctx === null) return;
    ctx.setTransform(ratio, 0, 0, ratio, -plot.x * ratio, -plot.y * ratio);
    ctx.clearRect(plot.x, plot.y, plot.w, plot.h);
    const { score, dims, n } = b.points;
    const dot = 2.5;
    const paint = (k: number, colour: string): void => {
      ctx.fillStyle = colour;
      for (let i = 0; i < n; i++) {
        if (colouring !== null && colouring.category[i] !== k) continue;
        ctx.fillRect(geometry.px(score[i * dims]) - dot / 2, geometry.py(score[i * dims + 1]) - dot / 2, dot, dot);
      }
    };
    // By group: category by category in the groups' order, "no group" last, as MATLAB paints them.
    if (colouring === null) paint(-1, SLICER_COLOURS.points);
    else colouring.colours.forEach((colour, k) => paint(k, colour));
  }, [geometry?.width, geometry?.height, geometry?.plot.w, geometry?.plot.h, layout, colouring, active, b.points]);

  const done = strips.kind === 'done' && strips.nx === layout.nx && strips.ny === layout.ny ? strips.strips : null;
  const computing = strips.kind === 'computing' && strips.nx === layout.nx && strips.ny === layout.ny ? strips.progress : null;

  return (
    <div
      ref={box}
      class="slicer-figure"
      role="img"
      aria-label={`Space Slicer: ${layout.nx} x slices and ${layout.ny} y slices over dimensions 1 and 2, with the average shape of each slice`}
    >
      <canvas ref={canvas} />
      {geometry !== null && (
        <svg width={geometry.width} height={geometry.height} aria-hidden="true">
          <Bounds layout={layout} g={geometry} />
          <SquareCounts layout={layout} g={geometry} />
          <Strip axis="x" layout={layout} g={geometry} shapes={done?.x ?? null} progress={computing} />
          <Strip axis="y" layout={layout} g={geometry} shapes={done?.y ?? null} progress={computing} />
        </svg>
      )}
    </div>
  );
}

/** The outer box (grey) and the inner bounds: x in blue, y in green, as the combined figure. */
function Bounds({ layout, g }: { layout: SlicerLayout; g: Geometry }) {
  const { plot } = g;
  const xb = Array.from(layout.x.bounds).slice(1, -1);
  const yb = Array.from(layout.y.bounds).slice(1, -1);
  return (
    <g data-testid="slice-bounds">
      <rect x={plot.x} y={plot.y} width={plot.w} height={plot.h} fill="none" stroke={SLICER_COLOURS.bounds} />
      {xb.map((v, k) => (
        <line key={`x${k}`} class="bound-x" x1={g.px(v)} x2={g.px(v)} y1={plot.y} y2={plot.y + plot.h} stroke={SLICER_COLOURS.x} stroke-width={1.5} />
      ))}
      {yb.map((v, k) => (
        <line key={`y${k}`} class="bound-y" x1={plot.x} x2={plot.x + plot.w} y1={g.py(v)} y2={g.py(v)} stroke={SLICER_COLOURS.y} stroke-width={1.5} />
      ))}
    </g>
  );
}

/** Each square's count in its top-left corner, when the squares are big enough to hold it. */
function SquareCounts({ layout, g }: { layout: SlicerLayout; g: Geometry }) {
  const xb = layout.x.bounds;
  const yb = layout.y.bounds;
  const w = g.plot.w / layout.nx;
  const h = g.plot.h / layout.ny;
  if (w < 34 || h < 16) return null;
  return (
    <g class="square-counts" data-testid="square-counts">
      {layout.squareCounts.flatMap((row, k) =>
        row.map((count, j) => (
          <text key={`${k},${j}`} x={g.px(xb[j]) + 3} y={g.py(yb[k + 1]) + 12} data-square={`y_${k + 1}_x_${j + 1}`}>
            {fmt.format(count)}
          </text>
        )),
      )}
    </g>
  );
}

/** One strip: each slice's shape at its centre, its count, or "empty"; a progress bar while computing. */
function Strip({ axis, layout, g, shapes, progress }: { axis: 'x' | 'y'; layout: SlicerLayout; g: Geometry; shapes: StripShape[] | null; progress: number | null }) {
  const slices = layout[axis];
  const colour = SLICER_COLOURS[axis];
  const n = slices.members.length;
  // Page units per score unit along the strip's axis, and the cell each shape fits in.
  const along = axis === 'x' ? (g.px(slices.bounds[n]) - g.px(slices.bounds[0])) / (slices.bounds[n] - slices.bounds[0] || 1) : (g.py(slices.bounds[0]) - g.py(slices.bounds[n])) / (slices.bounds[n] - slices.bounds[0] || 1);
  // The y strip keeps 36 px on its right for the counts.
  const across = axis === 'x' ? g.xBand.h - 12 : g.yBand.w - 36;
  // A display shape's largest radius is 0.5·step/1.1; fit it in the band across, too.
  const radius = (0.5 * slices.step) / 1.1;
  const scale = radius > 0 ? Math.min(along, (across / 2 - 8) / radius) : along;
  const centre = (k: number): [number, number] =>
    axis === 'x' ? [g.px(slices.centres[k]), g.xBand.y + (g.xBand.h - 12) / 2] : [g.yBand.x + (g.yBand.w - 36) / 2, g.py(slices.centres[k])];
  const label = axis === 'x' ? 'x strip: average shape of each x slice' : 'y strip: average shape of each y slice';
  return (
    <g data-testid={`${axis}-strip`} aria-label={label} data-state={shapes !== null ? 'done' : progress !== null ? 'computing' : 'idle'}>
      {progress !== null && (
        <g class="strip-progress">
          {axis === 'x' ? (
            <>
              <rect x={g.plot.x} y={g.xBand.h / 2 - 3} width={g.plot.w} height={6} fill="#eee" />
              <rect x={g.plot.x} y={g.xBand.h / 2 - 3} width={g.plot.w * progress} height={6} fill={colour} />
            </>
          ) : (
            <>
              <rect x={g.yBand.x + g.yBand.w / 2 - 3} y={g.plot.y} width={6} height={g.plot.h} fill="#eee" />
              <rect x={g.yBand.x + g.yBand.w / 2 - 3} y={g.plot.y + g.plot.h * (1 - progress)} width={6} height={g.plot.h * progress} fill={colour} />
            </>
          )}
        </g>
      )}
      {Array.from({ length: n }, (_, k) => {
        const [cx, cy] = centre(k);
        const count = slices.members[k].length;
        const shape = shapes?.[k];
        const countAt: [number, number] = axis === 'x' ? [cx, g.xBand.y + g.xBand.h - 2] : [g.yBand.x + g.yBand.w, cy + 4];
        return (
          <g key={k} data-slice={k + 1} data-count={count}>
            {shape?.shape != null && <path d={outlinePath(shape.shape, cx, cy, scale)} fill="none" stroke={colour} stroke-width={1.5} />}
            {shapes !== null && count === 0 && (
              <text x={cx} y={cy} class="strip-empty" text-anchor="middle">
                <title>Empty slice: no shapes</title>
                {along * slices.step >= 40 ? 'empty' : '–'}
              </text>
            )}
            {along * slices.step >= (axis === 'x' ? 34 : 13) && (
              <text x={countAt[0]} y={countAt[1]} class="strip-count" text-anchor={axis === 'x' ? 'middle' : 'end'}>
                {fmt.format(count)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------------------------
// Histograms

/**
 * The grid squares' group histograms, as MATLAB's `4_Histo_Group_square` figure (`write2Histo`): one
 * small bar chart per square, highest y row at the top; bar k is the share of group k's shapes that fall
 * in that square (`matrix(j,i,k)/sum(matrix(:,:,k))`). "No group" gets its grey bar when some shapes are
 * in none. With no groups: one bar per square, its share of all shapes (`write2HistOverview`). Bars
 * are scaled to the largest share, given in the caption (MATLAB fixes the axis at 0 to 1).
 */
function SquareHistograms({ layout }: { layout: SlicerLayout }) {
  const m = membership.value;
  const list = groups.value.groups;
  const palette = groupPalette.value;
  if (m === null) return null;
  const counts = list.length === 0 ? layout.squareCounts.map((row) => row.map((c) => [c])) : squareGroupCounts(layout.squares, m);
  const colours = list.length === 0 ? [NO_GROUP_COLOUR] : palette.slice(0, list.length);
  const totals = list.length === 0 ? [layout.squareCounts.flat().reduce((a, c) => a + c, 0)] : m.counts;
  // "No group": square count minus shapes in any group (shapes in two groups don't happen in checked groups).
  const withNoGroup = list.length > 0 && m.nNoGroup > 0;
  const noGroupIn = (k: number, j: number): number => {
    let c = 0;
    for (const i of layout.squares[k][j]) if (m.groupsPerShape[i] === 0) c++;
    return c;
  };
  const shares = counts.map((row, k) =>
    row.map((cell, j) => [...cell.map((c, g) => (totals[g] === 0 ? 0 : c / totals[g])), ...(withNoGroup ? [noGroupIn(k, j) / m.nNoGroup] : [])]),
  );
  const barColours = withNoGroup ? [...colours, palette[palette.length - 1]] : colours;
  const top = Math.max(1e-12, ...shares.flat(2));
  const cell = Math.max(6, Math.min(56, Math.floor(260 / Math.max(layout.nx, layout.ny))));
  const bars = barColours.length;
  return (
    <figure class="square-histograms" data-testid="square-histograms">
      <figcaption>
        Grid squares: share of each {list.length === 0 ? 'shape set' : 'group'}'s shapes per square (tallest bar {(top * 100).toFixed(1)}%)
      </figcaption>
      <div class="histogram-grid" style={{ gridTemplateColumns: `repeat(${layout.nx}, ${cell}px)` }}>
        {Array.from({ length: layout.ny }, (_, r) => layout.ny - 1 - r).flatMap((k) =>
          Array.from({ length: layout.nx }, (_, j) => (
            <svg key={`${k},${j}`} width={cell} height={cell} data-square={`y_${k + 1}_x_${j + 1}`} role="img" aria-label={`Square y ${k + 1}, x ${j + 1}: ${fmt.format(layout.squareCounts[k][j])} shapes`}>
              <rect x={0.5} y={0.5} width={cell - 1} height={cell - 1} fill="none" stroke="#ddd" />
              {shares[k][j].map((s, g) => {
                const w = (cell - 4) / bars;
                const h = ((cell - 4) * s) / top;
                return <rect key={g} x={2 + g * w} y={cell - 2 - h} width={Math.max(1, w - 1)} height={h} fill={barColours[g]} />;
              })}
            </svg>
          )),
        )}
      </div>
    </figure>
  );
}
