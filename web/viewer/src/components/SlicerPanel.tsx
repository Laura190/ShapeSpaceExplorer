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
 * - **Exports** (week 7): the figure and the histograms as SVG and PNG, written by `slicer/figure.ts`
 *   from the same geometry the tab draws with, so a file is the figure as shown.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3). Exports, Equal axes
 * in the store, and the geometry moved to `slicer/figure.ts`: B, 2026-12-24 (week 7).
 * Updated 2026-12-24 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket R2): its strips job is
 * named on the status strip while it runs (one argument to `coalescer`).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { svgToPng } from '../explorer/save';
import { groupCategories } from '../groups/colours';
import {
  figureExtent,
  figureGeometry,
  histogramBars,
  histogramCaption,
  histogramCell,
  histogramsSvg,
  slicerFigureSvg,
  squareBars,
  squareCountsFit,
  stripPlacement,
  type Geometry,
  type HistogramBars,
} from '../slicer/figure';
import { GROUP_CSV, groupHistogramsCsvFor, slicerLayout, SQUARE_CSV, squareHistogramsCsv, type SlicerLayout } from '../slicer/layout';
import { computeStrips, outlinePath, SLICER_COLOURS, type StripShape } from '../slicer/strips';
import { StripsController, type StripsJob, type StripsState } from '../slicer/strips-state';
import { coalescer, engine } from '../store/engine';
import { MAX_SLICES } from '../store/hash';
import { groupPalette, groups, membership, paletteName, ready, settings, updateSettings } from '../store/store';
import { onePassAverager } from '../validate/averages';
import { download, downloadText } from './download';
import { Legend } from './Legend';

const fmt = new Intl.NumberFormat('en-GB');

/** The Space Slicer tab. `active`: whether its tab is shown (heavy work only then, U1 view rule). */
export function SlicerPanel({ active }: { active: boolean }) {
  const b = ready.value;
  const { xSlices: nx, ySlices: ny } = settings.value.slicer;
  const byGroup = settings.value.colourBy.kind === 'group' && groups.value.groups.length > 0;
  const points = b?.points ?? null;
  const layout = useMemo(() => (points === null ? null : slicerLayout(points.score, points.dims, nx, ny)), [points, nx, ny]);

  // MATLAB's `axes_equal` option; on by default, as in the client's figures. In the store and the hash.
  const equal = settings.value.slicer.equalAxes;

  // One strips controller per engine (per open bundle).
  const eng = engine.value;
  const controller = useMemo(
    () =>
      eng === null
        ? null
        : new StripsController(coalescer((job: StripsJob, signal, e) => computeStrips(job.layout, onePassAverager(e.pool, e.source, e.layout), signal, job.onProgress), undefined, 'Averaging the strips')),
    [eng],
  );
  useEffect(() => () => controller?.dispose(), [controller]);
  useEffect(() => {
    if (controller === null || layout === null) return;
    if (active) controller.show(layout);
    else controller.pause();
  }, [controller, layout, active]);

  // The figure's on-screen size (measured by SlicerFigure), for drawing and for the exports.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const groupList = groups.value.groups;
  const stack = points?.stack ?? null;
  const palette = paletteName.value;
  const colouring = useMemo(() => (byGroup && stack !== null ? groupCategories(stack, groupList, palette) : null), [byGroup, groupList, stack, palette]);

  if (b === null || layout === null) return null;
  const stripState: StripsState = controller?.state.value ?? { kind: 'idle' };

  const setCount = (axis: 'xSlices' | 'ySlices', value: number): void => {
    if (!Number.isInteger(value) || value < 1 || value > MAX_SLICES) return;
    updateSettings((s) => ({ ...s, slicer: { ...s.slicer, [axis]: value } }));
  };

  const setEqualAxes = (equalAxes: boolean): void => updateSettings((s) => ({ ...s, slicer: { ...s.slicer, equalAxes } }));
  const names = groups.value.groups.map((g) => g.name);
  const m = membership.value;
  const done = stripState.kind === 'done' && stripState.nx === layout.nx && stripState.ny === layout.ny ? stripState.strips : null;
  const base = `space-slicer-${layout.nx}x${layout.ny}`;

  /** Saves the figure as shown (its on-screen size), as SVG or PNG. */
  const saveFigure = async (as: 'svg' | 'png'): Promise<void> => {
    if (size === null) return;
    const geometry = figureGeometry(size.width, size.height, layout, equal);
    // As the on-screen legend: "no group" only when some shapes are in none.
    const legend = colouring === null ? null : [...names, ...((m?.nNoGroup ?? 0) > 0 ? ['no group'] : [])].map((name, k) => ({ name, colour: colouring.colours[k] }));
    const svg = slicerFigureSvg({
      layout,
      geometry,
      points: { score: b.points.score, dims: b.points.dims, n: b.points.n, colouring },
      strips: done,
      legend,
      title: `Space Slicer: ${layout.nx} x slices, ${layout.ny} y slices`,
    });
    const extent = figureExtent(geometry);
    await save(svg, `${base}.${as}`, as, extent.width, extent.height + (legend === null ? 0 : 20));
  };
  /** Saves the grid squares' histograms as SVG or PNG. */
  const saveHistograms = async (as: 'svg' | 'png'): Promise<void> => {
    if (m === null) return;
    const file = histogramsSvg(layout, histogramBars(layout, names, m, groupPalette.value), `Space Slicer grid squares: ${layout.nx} × ${layout.ny}`);
    await save(file.svg, `${base}-histograms.${as}`, as, file.width, file.height);
  };

  return (
    <>
      <div class="toolbar slicer-toolbar">
        <SliceCount label="x slices" value={nx} onChange={(v) => setCount('xSlices', v)} />
        <SliceCount label="y slices" value={ny} onChange={(v) => setCount('ySlices', v)} />
        <label>
          <input type="checkbox" checked={equal} onChange={(e) => setEqualAxes(e.currentTarget.checked)} /> Equal axes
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
          </button>{' '}
          <button type="button" disabled={size === null} title={done === null ? 'The strips are not computed yet; the figure is saved without them' : undefined} onClick={() => void saveFigure('svg')}>
            Save figure SVG
          </button>{' '}
          <button type="button" disabled={size === null} onClick={() => void saveFigure('png')}>
            Save figure PNG
          </button>{' '}
          <button type="button" disabled={m === null} onClick={() => void saveHistograms('svg')}>
            Save histograms SVG
          </button>{' '}
          <button type="button" disabled={m === null} onClick={() => void saveHistograms('png')}>
            Save histograms PNG
          </button>
        </span>
        {exportError.value !== null && (
          <span class="error" role="alert">
            {exportError.value}
          </span>
        )}
        {byGroup && <Legend />}
      </div>
      <div class="slicer-body">
        <SlicerFigure layout={layout} strips={done} computing={computing(stripState, layout)} colouring={colouring} active={active} equal={equal} size={size} onSize={setSize} />
        <SquareHistograms layout={layout} />
      </div>
    </>
  );
}

/** The last export's problem, or `null`. */
const exportError = signal<string | null>(null);

/** Saves an SVG document as SVG, or drawn into a PNG at twice its size. */
async function save(svg: string, name: string, as: 'svg' | 'png', width: number, height: number): Promise<void> {
  exportError.value = null;
  if (as === 'svg') {
    downloadText(svg, name, 'image/svg+xml');
    return;
  }
  try {
    download(await svgToPng(svg, width, height), name);
  } catch (e) {
    exportError.value = `The PNG could not be made: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** The strips' progress, if they are computing for these counts. */
function computing(state: StripsState, layout: SlicerLayout): number | null {
  return state.kind === 'computing' && state.nx === layout.nx && state.ny === layout.ny ? state.progress : null;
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

interface FigureProps {
  layout: SlicerLayout;
  /** The strip shapes for these counts, or `null`. */
  strips: { x: StripShape[]; y: StripShape[] } | null;
  /** The strips' progress while computing, or `null`. */
  computing: number | null;
  colouring: ReturnType<typeof groupCategories> | null;
  active: boolean;
  equal: boolean;
  size: { width: number; height: number } | null;
  onSize: (size: { width: number; height: number }) => void;
}

function SlicerFigure({ layout, strips, computing, colouring, active, equal, size, onSize }: FigureProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const b = ready.value!;

  // A hidden tab's box is 0 × 0 (U1 view rule): keep the last size until shown again.
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = (): void => {
      if (el.clientWidth > 0 && el.clientHeight > 0) onSize({ width: el.clientWidth, height: el.clientHeight });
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
          <Strip axis="x" layout={layout} g={geometry} shapes={strips?.x ?? null} progress={computing} />
          <Strip axis="y" layout={layout} g={geometry} shapes={strips?.y ?? null} progress={computing} />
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
  if (!squareCountsFit(layout, g)) return null;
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
  const place = stripPlacement(axis, layout, g);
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
        const [cx, cy] = place.centre(k);
        const count = slices.members[k].length;
        const shape = shapes?.[k];
        const countAt = place.countAt(k);
        return (
          <g key={k} data-slice={k + 1} data-count={count}>
            {shape?.shape != null && <path d={outlinePath(shape.shape, cx, cy, place.scale)} fill="none" stroke={colour} stroke-width={1.5} />}
            {shapes !== null && count === 0 && (
              <text x={cx} y={cy} class="strip-empty" text-anchor="middle">
                <title>Empty slice: no shapes</title>
                {place.emptyText}
              </text>
            )}
            {place.showCounts && (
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
 * The grid squares' group histograms, as MATLAB's `4_Histo_Group_square` figure: one small bar chart
 * per square, highest y row at the top. The bars are `slicer/figure.ts`'s {@link histogramBars}.
 */
function SquareHistograms({ layout }: { layout: SlicerLayout }) {
  const m = membership.value;
  if (m === null) return null;
  const bars: HistogramBars = histogramBars(
    layout,
    groups.value.groups.map((g) => g.name),
    m,
    groupPalette.value,
  );
  const cell = histogramCell(layout);
  return (
    <figure class="square-histograms" data-testid="square-histograms">
      <figcaption>{histogramCaption(bars)}</figcaption>
      <div class="histogram-grid" style={{ gridTemplateColumns: `repeat(${layout.nx}, ${cell}px)` }}>
        {Array.from({ length: layout.ny }, (_, r) => layout.ny - 1 - r).flatMap((k) =>
          Array.from({ length: layout.nx }, (_, j) => (
            <svg key={`${k},${j}`} width={cell} height={cell} data-square={`y_${k + 1}_x_${j + 1}`} role="img" aria-label={`Square y ${k + 1}, x ${j + 1}: ${fmt.format(layout.squareCounts[k][j])} shapes`}>
              <rect x={0.5} y={0.5} width={cell - 1} height={cell - 1} fill="none" stroke="#ddd" />
              {squareBars(bars.shares[k][j], bars, cell).map((r, g) => (
                <rect key={g} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.colour} />
              ))}
            </svg>
          )),
        )}
      </div>
    </figure>
  );
}
