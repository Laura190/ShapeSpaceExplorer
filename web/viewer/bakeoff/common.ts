/**
 * V1 bake-off (throwaway; deleted before V1 merges): what both library pages share, so the two
 * are measured the same way. Loads a bundle's points, normalises positions, builds the lasso
 * polygon, selects points on the CPU, times frames and reports the GPU.
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
 */

export interface Points {
  n: number;
  dims: number;
  score: Float64Array;
  stack: Uint16Array;
  /** Positions for the GPU in [-1, 1], equal scale on both axes (dims 0 and 1). */
  x: Float32Array;
  y: Float32Array;
}

interface FileEntry {
  path: string;
  dtype: string;
  shape: number[];
  bytes: number;
}

/** Reads manifest, score and stack from a bundle served over HTTP (bake-off only; V1 uses folders). */
export async function loadPoints(base: string): Promise<Points> {
  const manifest = (await (await fetch(`${base}manifest.json`)).json()) as {
    format_version: number;
    layers: { points: { files: Record<string, FileEntry> } };
  };
  if (manifest.format_version !== 1) throw new Error(`format_version ${manifest.format_version}`);
  const files = manifest.layers.points.files;
  const get = async (f: FileEntry) => {
    const buf = await (await fetch(`${base}${f.path}`)).arrayBuffer();
    if (buf.byteLength !== f.bytes) throw new Error(`${f.path}: ${buf.byteLength} bytes, manifest ${f.bytes}`);
    return buf;
  };
  const [n, dims] = files.score.shape;
  const score = new Float64Array(await get(files.score));
  const stack = new Uint16Array(await get(files.stack));
  const { x, y } = normalise(score, n, dims);
  return { n, dims, score, stack, x, y };
}

/** Dims 0 and 1 to [-1, 1] in Float64, then Float32, with one scale for both axes. */
export function normalise(score: Float64Array, n: number, dims: number) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = score[i * dims], b = score[i * dims + 1];
    if (a < x0) x0 = a;
    if (a > x1) x1 = a;
    if (b < y0) y0 = b;
    if (b > y1) y1 = b;
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2 || 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const x = new Float32Array(n), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (score[i * dims] - cx) / half;
    y[i] = (score[i * dims + 1] - cy) / half;
  }
  return { x, y };
}

/** Ray-casting point-in-polygon over all points; returns selected indices in increasing order. */
export function selectInPolygon(x: Float32Array, y: Float32Array, poly: [number, number][]): Uint32Array {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [px, py] of poly) {
    minX = Math.min(minX, px); maxX = Math.max(maxX, px);
    minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
  const out: number[] = [];
  const m = poly.length;
  for (let i = 0; i < x.length; i++) {
    const px = x[i], py = y[i];
    if (px < minX || px > maxX || py < minY || py > maxY) continue;
    let inside = false;
    for (let a = 0, b = m - 1; a < m; b = a++) {
      const [ax, ay] = poly[a], [bx, by] = poly[b];
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) out.push(i);
  }
  return Uint32Array.from(out);
}

/**
 * A fixed, lasso-like polygon (a 24-point wobbly loop) around the median point, sized by bisection
 * to hold close to `target` points. Deterministic, so both pages select the same set.
 */
export function lassoPolygon(x: Float32Array, y: Float32Array, target = 5000): [number, number][] {
  const median = (a: Float32Array) => Float32Array.from(a).sort()[a.length >> 1];
  const cx = median(x), cy = median(y);
  const loop = (r: number): [number, number][] =>
    Array.from({ length: 24 }, (_, k) => {
      const t = (2 * Math.PI * k) / 24;
      const rr = r * (1 + 0.25 * Math.sin(3 * t));
      return [cx + rr * Math.cos(t), cy + 0.8 * rr * Math.sin(t)];
    });
  let lo = 0, hi = 2;
  for (let step = 0; step < 40; step++) {
    const mid = (lo + hi) / 2;
    if (selectInPolygon(x, y, loop(mid)).length < target) lo = mid;
    else hi = mid;
  }
  return loop(hi);
}

/** One categorical colour per stack label (golden-angle hues). */
export function stackPalette(stack: Uint16Array): { index: Float32Array; colours: string[]; rgba: Uint8Array } {
  const labels = [...new Set(stack)].sort((a, b) => a - b);
  const pos = new Map(labels.map((l, i) => [l, i]));
  // Hex, because regl-scatterplot accepts hex, rgb or rgba colours but not hsl() strings.
  const rgbOf = labels.map((_, i) => hslToRgb(`hsl(${(i * 137.508) % 360}, 65%, 50%)`));
  const colours = rgbOf.map((c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`);
  const index = new Float32Array(stack.length);
  const rgba = new Uint8Array(stack.length * 4);
  stack.forEach((s, i) => {
    const c = pos.get(s)!;
    index[i] = c;
    rgba.set([...rgbOf[c], 255], i * 4);
  });
  return { index, colours, rgba };
}

function hslToRgb(css: string): [number, number, number] {
  const [h, s, l] = css.match(/[\d.]+/g)!.map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (k: number) => {
    const t = (k + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(t - 3, 9 - t, 1))));
  };
  return [f(0), f(8), f(4)];
}

export const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));

/**
 * Calls `step(t)` on every animation frame for `ms` and summarises the frame intervals.
 * Frame rate is capped by the display's refresh rate (usually 60 Hz).
 */
export async function measureFrames(ms: number, step: (t: number) => void) {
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
  const sorted = [...intervals].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return {
    frames: intervals.length,
    median_fps: +(1000 / q(0.5)).toFixed(1),
    p5_fps: +(1000 / q(0.95)).toFixed(1),
    worst_frame_ms: +sorted[sorted.length - 1].toFixed(1),
  };
}

/** The circular pan path both pages follow: 2 turns of radius 0.4, at zoom 2. */
export function panTarget(t: number): [number, number] {
  return [0.4 * Math.cos(4 * Math.PI * t), 0.4 * Math.sin(4 * Math.PI * t)];
}

export function gpuInfo() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (gl === null) return { webgl2: false, renderer: 'none', vendor: 'none', software: true };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
  const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  return { webgl2: true, renderer, vendor, software };
}

export function sameIndices(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  const sa = Array.from(a).sort((p, q) => p - q), sb = Array.from(b).sort((p, q) => p - q);
  return sa.every((v, i) => v === sb[i]);
}

declare global {
  interface Window {
    __bakeoff?: Record<string, unknown>;
  }
}

export function report(results: Record<string, unknown>): void {
  window.__bakeoff = results;
  const pre = document.querySelector('#results')!;
  pre.textContent = JSON.stringify(results, null, 2);
  console.log('BAKEOFF', JSON.stringify(results));
}

export const bundleBase = () =>
  new URLSearchParams(location.search).get('bundle') ?? '/bundles/exp3-points/';
