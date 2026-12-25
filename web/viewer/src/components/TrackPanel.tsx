/**
 * The Cell Track Viewer tab (ticket U4), after MATLAB's `CellTrackViewer.m`: pick a track by stack and
 * cell, step through its frames, and see it in two panels.
 *
 * - **Picking:** a stack list (labels as in the files, with their gaps) and the stack's tracks, each
 *   named by its cells and entry number (two entries can share a stack and cell, BUNDLE_FORMAT §7.1).
 *   The Explorer opens a shape's track too (`tracks/store.ts`).
 * - **Frames:** a slider, play and pause, previous and next, and the arrow keys anywhere in the tab;
 *   the label says "frame 12 of 41" and there is no time axis (plan Q1). The track and frame are in the
 *   URL hash (`trk`).
 * - **Panels** (`tracks/drawing.ts`): the shape space with the track's path and the current frame
 *   (SVG, like the Slicer: drawing the path over the Explorer's WebGL scatter would need more new
 *   code), over every shape drawn once on a canvas; and the raw contours with the centre-of-mass path.
 *   Both with equal axes, y up.
 * - The index is read when the tab is first shown; a track's block when the track is chosen.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25: the shape space's background
 * on a canvas (a frame step repainted 37,818 SVG dots, about 300 ms in WebKit).
 */
import { memo } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { errorMessage } from '../data/errors';
import { ready, settings } from '../store/store';
import { bounds, dotsPath, drawDots, linePath, meet, scaleToBox, trackPositions, TRACK_COLOURS, viewBox, viewBoxNumbers, type Box } from '../tracks/drawing';
import { FramePlayer, frameLabel } from '../tracks/frames';
import { frameContour, trackLabel, type TrackBlocks, type TrackData, type TrackRecord } from '../tracks/reader';
import { ensureTrackIndex, openTrack, trackIndex } from '../tracks/store';

/** The Track Viewer tab. `active`: whether its tab is shown (reads only then, U1 view rule). */
export function TrackPanel({ active }: { active: boolean }) {
  const b = ready.value;
  useEffect(() => {
    if (active) ensureTrackIndex();
  }, [active, b]);
  const index = trackIndex.value;
  if (b === null) return null;
  if (index === null || index.of !== b || index.kind === 'loading') return <p class="muted track-status">Reading the tracks…</p>;
  if (index.kind === 'error') return <p class="error track-status">The tracks could not be read: {index.message}</p>;
  return <TrackView key={b.key} records={index.records} blocks={index.blocks} active={active} />;
}

function TrackView({ records, blocks, active }: { records: TrackRecord[]; blocks: TrackBlocks; active: boolean }) {
  const b = ready.value!;
  const wanted = settings.value.tracks;
  const record = records.find((r) => r.id === wanted?.track) ?? records[0];
  const stacks = useMemo(() => [...new Set(records.map((r) => r.stack))].sort((p, q) => p - q), [records]);
  const inStack = records.filter((r) => r.stack === record.stack);

  // The frame state; every frame change goes to the hash.
  const player = useMemo(() => new FramePlayer((frame) => openTrack(record.id, frame)), [record.id]);
  useEffect(() => () => player.dispose(), [player]);
  useEffect(() => {
    const now = settings.peek().tracks;
    player.load(record.n_frames, now?.track === record.id ? now.frame : 0);
  }, [player]);
  // A frame from outside (a hand-edited hash): go to it. Effects run after paint, so read the settings
  // as they are now: the frame this render saw may already be stale after quick key presses.
  useEffect(() => {
    const now = settings.peek().tracks;
    if (now?.track === record.id && now.frame !== player.state.peek().frame) player.go(now.frame);
  }, [wanted?.frame]);
  // Playing only while the tab is shown.
  useEffect(() => {
    if (!active) player.pause();
  }, [active]);
  const state = player.state.value;
  const frame = state.frame;

  // The track's contours: its block is read when the track is chosen.
  const [data, setData] = useState<{ id: number; data: TrackData } | { id: number; error: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    blocks.track(record, controller.signal).then(
      (d) => !controller.signal.aborted && setData({ id: record.id, data: d }),
      (e: unknown) => !controller.signal.aborted && setData({ id: record.id, error: errorMessage(e) }),
    );
    return () => controller.abort();
  }, [record.id, blocks]);
  const track = data !== null && data.id === record.id && 'data' in data ? data.data : null;
  const problem = data !== null && data.id === record.id && 'error' in data ? data.error : null;

  // The arrow keys step anywhere in the tab while it is shown, except where they already mean something:
  // the slider, the lists, text fields, the tab bar and open dialogs.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, select, textarea, [role="tablist"], dialog') != null) return;
      player.step(e.key === 'ArrowRight' ? 1 : -1);
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [active, player]);

  return (
    <div class="track-viewer">
      <div class="toolbar track-toolbar">
        <label>
          Stack{' '}
          <select value={record.stack} onChange={(e) => openTrack(records.find((r) => r.stack === Number(e.currentTarget.value))!.id, 0)}>
            {stacks.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cell{' '}
          <select value={record.id} onChange={(e) => openTrack(Number(e.currentTarget.value), 0)}>
            {inStack.map((r) => (
              <option key={r.id} value={r.id}>
                {`${r.cells.join('+')} (entry ${r.id + 1}, ${r.n_frames} frames)`}
              </option>
            ))}
          </select>
        </label>
        <span class="frame-controls">
          <button type="button" aria-label="Previous frame" disabled={frame === 0} onClick={() => player.step(-1)}>
            ◀
          </button>
          <button type="button" aria-label={state.playing ? 'Pause' : 'Play'} disabled={state.n <= 1} onClick={() => player.toggle()}>
            {state.playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" aria-label="Next frame" disabled={frame >= state.n - 1} onClick={() => player.step(1)}>
            ▶
          </button>
          <input
            type="range"
            min={1}
            max={Math.max(1, state.n)}
            step={1}
            value={frame + 1}
            aria-label="Frame"
            aria-valuetext={frameLabel(state)}
            onInput={(e) => player.go(e.currentTarget.valueAsNumber - 1)}
          />
          <output data-testid="frame-label" aria-live="polite">
            {frameLabel(state)}
          </output>
        </span>
        <span class="muted">{trackLabel(record)}</span>
      </div>
      <div class="track-panels">
        <figure>
          <figcaption>Shape space (dimensions 1 and 2): the track's path, frame {frame + 1} in orange</figcaption>
          <ShapeSpace record={record} frame={frame} score={b.points.score} dims={b.points.dims} />
        </figure>
        <figure>
          <figcaption>Raw contours (pixels) and the centre-of-mass path</figcaption>
          {problem !== null ? <p class="error">The track's contours could not be read: {problem}</p> : track === null ? <p class="muted">Reading the contours…</p> : <Contours track={track} frame={frame} />}
        </figure>
      </div>
    </div>
  );
}

/**
 * Every shape in grey, on a canvas under the SVG, with the SVG's mapping (`meet`). Drawn once per bundle
 * and again only when the panel's size changes, so a frame step repaints the SVG's few paths only.
 */
const AllPoints = memo(function AllPoints({ xy, view }: { xy: Float64Array; view: Box }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    const vb = viewBoxNumbers(view);
    const draw = (): void => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      const ctx = canvas.getContext('2d');
      if (ctx === null || width === 0 || height === 0) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      // Radius 1.5 px: the SVG's dots were round caps on a 3 px stroke.
      canvas.dataset.dots = String(drawDots(ctx, xy, meet(vb, width, height), 1.5, TRACK_COLOURS.others));
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [xy, view]);
  return <canvas ref={ref} class="track-layer" data-testid="track-all" aria-hidden="true" />;
});

function ShapeSpace({ record, frame, score, dims }: { record: TrackRecord; frame: number; score: Float64Array; dims: number }) {
  // Drawn in a box 1,000 units wide (`scaleToBox`): scores can be ~1e-6.
  const scaled = useMemo(() => {
    const box = bounds(score, dims);
    if (box === null) return null;
    const xy = scaleToBox(score, box, dims);
    return { box, xy, view: bounds(xy)! };
  }, [score, dims]);
  const path = useMemo(
    () => (scaled === null ? null : scaleToBox(trackPositions(score, dims, record.first_shape, record.n_frames), scaled.box)),
    [score, dims, record, scaled],
  );
  if (scaled === null || path === null) return null;
  const at = path.subarray(2 * frame, 2 * frame + 2);
  return (
    <div class="track-space">
      <AllPoints xy={scaled.xy} view={scaled.view} />
      <svg class="track-layer" data-testid="track-shape-space" viewBox={viewBox(scaled.view)} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Shape space with track entry ${record.id + 1}, frame ${frame + 1}`}>
        <path data-testid="track-path" d={linePath(path)} stroke={TRACK_COLOURS.path} stroke-width={1.5} fill="none" vector-effect="non-scaling-stroke" />
        <path d={dotsPath(path)} stroke={TRACK_COLOURS.path} stroke-width={7} stroke-linecap="round" vector-effect="non-scaling-stroke" />
        <Current x={at[0]} y={at[1]} />
      </svg>
    </div>
  );
}

function Contours({ track, frame }: { track: TrackData; frame: number }) {
  const box = useMemo(() => bounds(track.contours), [track]);
  const others = useMemo(() => {
    const parts: string[] = [];
    for (let f = 0; f < track.record.n_frames; f++) parts.push(linePath(frameContour(track, f)));
    return parts.join('');
  }, [track]);
  if (box === null) return null;
  const com = track.com;
  return (
    <svg class="track-svg" data-testid="track-contours" viewBox={viewBox(box)} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Contours of entry ${track.record.id + 1}, frame ${frame + 1}`}>
      <path d={others} stroke={TRACK_COLOURS.others} stroke-width={0.75} fill="none" vector-effect="non-scaling-stroke" />
      <path data-testid="com-path" d={linePath(com)} stroke={TRACK_COLOURS.path} stroke-width={3} fill="none" vector-effect="non-scaling-stroke" />
      <path d={dotsPath(com)} stroke={TRACK_COLOURS.path} stroke-width={7} stroke-linecap="round" vector-effect="non-scaling-stroke" />
      <path data-testid="current-contour" data-frame={frame} d={linePath(frameContour(track, frame))} stroke={TRACK_COLOURS.current} stroke-width={3} fill="none" vector-effect="non-scaling-stroke" />
      <Current x={com[2 * frame]} y={com[2 * frame + 1]} />
    </svg>
  );
}

/** The current frame: an orange dot in an orange ring, as MATLAB's `'.'` and `'O'` markers. */
function Current({ x, y }: { x: number; y: number }) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const d = `M${x} ${-y}h0`;
  return (
    <g data-testid="current-frame">
      <path d={d} stroke={TRACK_COLOURS.current} stroke-width={8} stroke-linecap="round" vector-effect="non-scaling-stroke" />
      <path d={d} stroke={TRACK_COLOURS.current} stroke-width={18} stroke-linecap="round" stroke-opacity={0.35} vector-effect="non-scaling-stroke" />
    </g>
  );
}
