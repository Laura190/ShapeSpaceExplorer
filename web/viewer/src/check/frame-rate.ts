/**
 * Frame-rate measurement for the drawing check page (`check-scatter.html`).
 *
 * @remarks
 * The pan path and the frame statistics are the V1 bake-off's (`briefs/week-02/A-v1-bakeoff.md`),
 * so a laptop's numbers compare directly with the desktop's: two turns of a circle of radius 0.4
 * around the centre, at camera distance 0.5 (zoom 2), over 10 s. The median frame rate is
 * 1000 / the median frame interval; "slowest 5%" is 1000 / the 95th-percentile interval. Both are
 * capped by the screen's refresh rate (usually 60 Hz).
 *
 * The functions without DOM access are unit-tested in `frame-rate.test.ts`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4, X0 decision 2).
 * Updated the same day, after the client's laptop check: drawing variants and the comparison table.
 */
import { VIEWER_DRAWING, type DrawingSettings } from '../components/drawing';

/** Frame statistics for one run. */
export interface FrameSummary {
  /** Frames counted. */
  frames: number;
  /** Median frame rate, frames a second. */
  medianFps: number;
  /** Frame rate at the slowest 5% of frames (95th-percentile interval), frames a second. */
  slowest5PctFps: number;
  /** The longest frame, ms. */
  worstFrameMs: number;
}

/**
 * Summarises frame intervals.
 *
 * @param intervals - Time between consecutive frames, ms.
 * @returns The frame statistics, rounded to 0.1.
 * @throws RangeError If there are no intervals.
 */
export function summariseFrames(intervals: readonly number[]): FrameSummary {
  if (intervals.length === 0) throw new RangeError('No frames were drawn');
  const sorted = [...intervals].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const round = (v: number) => Math.round(v * 10) / 10;
  return {
    frames: intervals.length,
    medianFps: round(1000 / q(0.5)),
    slowest5PctFps: round(1000 / q(0.95)),
    worstFrameMs: round(sorted[sorted.length - 1]),
  };
}

/** Camera distance during the run (0.5 = zoom 2), as in the bake-off. */
export const PAN_DISTANCE = 0.5;

/**
 * The camera target at a point of the run: two turns of a circle of radius 0.4.
 *
 * @param t - Fraction of the run done, 0 to 1.
 * @returns The target, in the plot's normalised coordinates.
 */
export function panTarget(t: number): [number, number] {
  return [0.4 * Math.cos(4 * Math.PI * t), 0.4 * Math.sin(4 * Math.PI * t)];
}

/**
 * Whether a WebGL renderer string names a software renderer, which means the browser is not
 * using the graphics chip.
 *
 * @param renderer - The renderer string.
 * @returns True for SwiftShader, llvmpipe, softpipe, Microsoft Basic Render Driver and the like.
 */
export function isSoftwareRenderer(renderer: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

/**
 * Whether a renderer string is a generic name that hides the real renderer. Safari (and WebKit
 * everywhere) reports "Apple GPU" whatever draws, including software rendering on Linux, so from
 * it the page cannot tell hardware from software.
 *
 * @param renderer - The renderer string.
 * @returns True for names that say nothing about the renderer.
 */
export function isGenericRenderer(renderer: string): boolean {
  return /^apple gpu$/i.test(renderer.trim());
}

/**
 * The browser's name and version, from its user-agent string.
 *
 * @param ua - `navigator.userAgent`.
 * @returns For example "Edge 131.0.2903.86", or "unknown" when no known browser is named.
 */
export function browserFromUserAgent(ua: string): string {
  // Order matters: Edge and Opera also say "Chrome", and Chrome also says "Safari".
  const rules: [RegExp, string][] = [
    [/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Edge'],
    [/OPR\/([\d.]+)/, 'Opera'],
    [/Firefox\/([\d.]+)/, 'Firefox'],
    [/FxiOS\/([\d.]+)/, 'Firefox'],
    [/CriOS\/([\d.]+)/, 'Chrome'],
    [/Chrome\/([\d.]+)/, 'Chrome'],
    [/Version\/([\d.]+).*Safari\//, 'Safari'],
  ];
  for (const [pattern, name] of rules) {
    const match = pattern.exec(ua);
    if (match) return `${name} ${match[1]}`;
  }
  return 'unknown';
}

/**
 * Whether a renderer is a software one, as far as its name can say.
 *
 * @remarks
 * A software name (SwiftShader, llvmpipe and the like) is proof. Otherwise only an unmasked, specific
 * name says hardware: a masked one ("WebKit WebGL", when `WEBGL_debug_renderer_info` is missing) or a
 * generic one ("Apple GPU") cannot tell hardware from software. *Added 2026-12-23 by Claude (Opus 5.5,
 * `claude-opus-5-5`) as A, from review on #67.*
 *
 * @param renderer - The renderer string.
 * @param unmasked - Whether it came from `WEBGL_debug_renderer_info`.
 * @returns True for software, false for hardware, null when the name cannot say.
 */
export function softwareFromRenderer(renderer: string, unmasked: boolean): boolean | null {
  if (isSoftwareRenderer(renderer)) return true;
  if (!unmasked || isGenericRenderer(renderer)) return null;
  return false;
}

/** What the browser says about its WebGL. */
export interface WebGLInfo {
  /** The WebGL version that started: 2, 1, or 0 if neither. */
  version: 0 | 1 | 2;
  /** The renderer string; unmasked where the browser allows. */
  renderer: string;
  /** The vendor string; unmasked where the browser allows. */
  vendor: string;
  /** Whether the strings came from `WEBGL_debug_renderer_info` (unmasked). */
  unmasked: boolean;
  /**
   * Whether the renderer is a software one (no graphics chip); null when the name cannot say: masked
   * by the browser, or generic, and not naming a software renderer.
   */
  software: boolean | null;
}

/**
 * Asks a fresh canvas for WebGL 2 (else 1) and reads its renderer.
 *
 * @returns The WebGL information; version 0 if WebGL could not start.
 */
export function webglInfo(): WebGLInfo {
  const canvas = document.createElement('canvas');
  const gl2 = canvas.getContext('webgl2');
  const gl: WebGLRenderingContext | WebGL2RenderingContext | null = gl2 ?? canvas.getContext('webgl');
  if (gl === null) return { version: 0, renderer: 'none', vendor: 'none', unmasked: false, software: true };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const vendor = String(gl.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : gl.VENDOR));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const unmasked = ext !== null;
  const software = softwareFromRenderer(renderer, unmasked);
  return { version: gl2 ? 2 : 1, renderer, vendor, unmasked, software };
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/**
 * Calls `step(t)` on every animation frame for `ms`, and summarises the frame intervals.
 *
 * @param ms - How long to run.
 * @param step - Moves the camera; `t` is the fraction of the run done.
 * @returns The frame statistics.
 */
export async function measureFrames(ms: number, step: (t: number) => void): Promise<FrameSummary> {
  const intervals: number[] = [];
  const start = await nextFrame();
  let last = start;
  for (;;) {
    const now = await nextFrame();
    intervals.push(now - last);
    last = now;
    if (now - start >= ms) break;
    step((now - start) / ms);
  }
  return summariseFrames(intervals);
}

/** A drawing setting the page can try (X0 decision 2), by name for `?drawing=`. */
export interface DrawingVariant {
  name: string;
  /** Short, for the comparison table. */
  label: string;
  settings: DrawingSettings;
}

/**
 * The settings *Compare drawing settings* tries, cheapest last; the viewer's first.
 * Added after the client's laptop check (2026-12-23): Chrome on Intel HD Graphics 520 held 30 fps,
 * half the screen's 60, so each frame took just over 16.7 ms.
 */
export const DRAWING_VARIANTS: readonly DrawingVariant[] = [
  { name: 'viewer', label: "viewer's: 3 px round, blended", settings: VIEWER_DRAWING },
  { name: 'small', label: '2 px round, blended', settings: { ...VIEWER_DRAWING, pointSize: 2 } },
  { name: 'squares', label: '3 px square, blended', settings: { ...VIEWER_DRAWING, renderPointsAsSquares: true } },
  { name: 'opaque', label: '3 px round, no blending', settings: { ...VIEWER_DRAWING, disableAlphaBlending: true } },
  {
    name: 'squares-opaque',
    label: '3 px square, no blending',
    settings: { ...VIEWER_DRAWING, renderPointsAsSquares: true, disableAlphaBlending: true },
  },
  {
    name: 'squares-opaque-small',
    label: '2 px square, no blending',
    settings: { pointSize: 2, renderPointsAsSquares: true, disableAlphaBlending: true },
  },
];

/**
 * The variant `?drawing=` names, or the viewer's.
 *
 * @param search - `location.search`.
 * @returns The variant.
 */
export function drawingFromSearch(search: string): DrawingVariant {
  const name = new URLSearchParams(search).get('drawing');
  return DRAWING_VARIANTS.find((v) => v.name === name) ?? DRAWING_VARIANTS[0];
}

/** One row of a comparison: a variant's pan run and its time to draw. */
export interface ComparisonRow {
  variant: DrawingVariant;
  pan: FrameSummary & { seconds: number };
  drawMs: number | null;
}

/** Everything the page reports, for the *Results to copy* box. */
export interface CheckScatterReport {
  /** Name of the folder opened, and its shapes. */
  dataset: string | null;
  shapes: number | null;
  /** Time to read the points, and to draw them, ms. */
  readMs: number | null;
  drawMs: number | null;
  /** The 10-second run, or null if not run. */
  pan: (FrameSummary & { seconds: number }) | null;
  /** The drawing settings of `pan` and `drawMs` (the viewer's unless `?drawing=` says otherwise). */
  drawing?: DrawingVariant;
  /** *Compare drawing settings*: one row per variant, in place of `pan`. */
  comparison?: readonly ComparisonRow[];
  /** WebGL, or why drawing failed. */
  webgl: WebGLInfo;
  drawError: string | null;
  browser: string;
  userAgent: string;
  devicePixelRatio: number;
  /** Canvas size in CSS pixels and in device pixels. */
  canvasCss: [number, number] | null;
  canvasDevice: [number, number] | null;
  /** `screen.width` × `screen.height`, CSS pixels. */
  screen: [number, number];
  /** Whether the window was in the background during the run (it slows frames). */
  hiddenDuringRun: boolean;
}

/** Hardware, software, or unknown when the browser gives only a generic renderer name. */
function acceleration(webgl: WebGLInfo): string {
  if (webgl.version === 0) return 'none';
  if (webgl.software === null) {
    return webgl.unmasked
      ? 'unknown (the browser gives only a generic graphics name)'
      : 'unknown (the browser hides the graphics name)';
  }
  return webgl.software ? 'SOFTWARE (not using the graphics chip)' : 'hardware';
}

/**
 * Writes the report as plain lines, easy to read in an email and to parse back.
 *
 * @param r - The report.
 * @returns The text for the *Results to copy* box.
 */
export function formatReport(r: CheckScatterReport): string {
  const size = (s: [number, number] | null) => (s === null ? 'n/a' : `${s[0]} x ${s[1]}`);
  const ms = (v: number | null) => (v === null ? 'n/a' : `${Math.round(v)} ms`);
  const lines = [
    r.comparison ? 'ShapeSpaceExplorer drawing check: drawing settings compared' : 'ShapeSpaceExplorer drawing check',
    `Data: ${r.dataset ?? 'none opened'}${r.shapes === null ? '' : ` (${r.shapes} shapes)`}`,
  ];
  if (r.comparison) {
    const pad = Math.max(...r.comparison.map((row) => row.variant.label.length), 'Drawing'.length);
    lines.push(`${'Drawing'.padEnd(pad)} | Median fps | Slowest 5% | Frames      | Time to draw`);
    for (const { variant, pan, drawMs } of r.comparison) {
      lines.push(
        `${variant.label.padEnd(pad)} | ${String(pan.medianFps).padStart(10)} | ${String(pan.slowest5PctFps).padStart(10)} | ` +
          `${`${pan.frames} in ${pan.seconds} s`.padEnd(11)} | ${ms(drawMs)}`,
      );
    }
  } else {
    lines.push(
      `Drawing: ${(r.drawing ?? DRAWING_VARIANTS[0]).label}`,
      `Median frame rate: ${r.pan ? `${r.pan.medianFps} fps` : 'not run'}`,
      `Slowest 5% of frames: ${r.pan ? `${r.pan.slowest5PctFps} fps` : 'not run'}`,
      `Longest frame: ${r.pan ? `${r.pan.worstFrameMs} ms` : 'not run'}`,
      `Frames: ${r.pan ? `${r.pan.frames} in ${r.pan.seconds} s` : 'not run'}`,
    );
  }
  lines.push(
    `Time to read: ${ms(r.readMs)}`,
    ...(r.comparison ? [] : [`Time to draw: ${ms(r.drawMs)}`]),
    `WebGL: ${r.webgl.version === 0 ? 'could not start WebGL' : `WebGL ${r.webgl.version}`}`,
    `Graphics: ${r.webgl.renderer}${r.webgl.unmasked ? '' : ' (masked by the browser)'}`,
    `Graphics vendor: ${r.webgl.vendor}`,
    `Acceleration: ${acceleration(r.webgl)}`,
  );
  if (r.drawError !== null) lines.push(`Drawing error: ${r.drawError}`);
  lines.push(
    `Browser: ${r.browser}`,
    `Device pixel ratio: ${r.devicePixelRatio}`,
    `Canvas: ${size(r.canvasCss)} CSS px, ${size(r.canvasDevice)} device px`,
    `Screen: ${size(r.screen)} CSS px`,
  );
  if (r.hiddenDuringRun) lines.push('Warning: the window was hidden during the run, so the frame rate is too low.');
  lines.push(`User agent: ${r.userAgent}`);
  return lines.join('\n');
}
