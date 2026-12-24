/**
 * Watching how the user's device copes (ticket R2; architecture plan §3.5 and D14): a frame-time
 * monitor, a log of long tasks, and a capability check on load.
 *
 * @remarks
 * - **Frame-time monitor** ({@link FrameMonitor}): `requestAnimationFrame` timestamps over the last
 *   {@link FRAME_DEFAULTS}`.windowMs` (2 s). The frame rate is the frames in that window over its span.
 *   "Slow rendering" starts when the median frame interval is over 50 ms with at least 1 s of frames
 *   (sustained, not one slow frame), and ends when it is under 40 ms, so it doesn't flicker at the
 *   threshold. A hidden page gets no frames; the runner resets the monitor when the page is hidden, so
 *   the gap is not read as one long frame.
 * - **Long tasks** ({@link LongTaskLog}): `PerformanceObserver` entries of type `longtask` (main-thread
 *   work of 50 ms or more), over the last 10 s. Only Chromium-based browsers report them; elsewhere the
 *   strip says nothing about them.
 * - **Capability check** ({@link readCapabilities}, {@link capabilityNotices}): what the plot needs is
 *   WebGL 1 with the four extensions regl-scatterplot asks for ({@link SCATTER_EXTENSIONS}); the check
 *   also reads the renderer (software or not), the largest texture, the processor cores and
 *   `navigator.deviceMemory` (Chromium only, rounded and capped at 8 GB). A notice is shown only for
 *   what is known to matter. The plan's "documented minimum spec" is written after measuring real
 *   devices (R4), so there is no minimum to compare against yet.
 *
 * Everything but the two `read…`/`start…` functions is plain logic, unit-tested in `monitor.test.ts`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket R2).
 */
import { softwareFromRenderer } from '../check/frame-rate';
import { defaultPoolSize } from '../workers/pool';

/** The frame-time monitor's settings. */
export interface FrameSettings {
  /** How far back the frame rate and the median look, ms. */
  windowMs: number;
  /** "Slow rendering" starts above this median frame interval, ms. */
  slowMs: number;
  /** …and ends below this one, ms. */
  recoverMs: number;
  /** Frames must span at least this long before "slow" is decided, ms. */
  sustainMs: number;
}

/** About 20 frames a second or fewer, for at least a second (architecture plan §3.5). */
export const FRAME_DEFAULTS: FrameSettings = { windowMs: 2000, slowMs: 50, recoverMs: 40, sustainMs: 1000 };

/** What the frame-time monitor says. */
export interface FrameSummary {
  /** Frames a second over the window, rounded; null before two frames. */
  fps: number | null;
  /** Whether rendering is slow (see {@link FrameMonitor}). */
  slow: boolean;
}

/** Frame rate and "slow rendering", from frame timestamps. */
export class FrameMonitor {
  private times: number[] = [];
  private slow = false;

  constructor(private readonly settings: FrameSettings = FRAME_DEFAULTS) {}

  /** Forgets every frame (the page was hidden, so the next interval means nothing). */
  reset(): void {
    this.times = [];
    this.slow = false;
  }

  /**
   * A frame was drawn.
   *
   * @param now - Its timestamp, ms (the `requestAnimationFrame` argument).
   */
  frame(now: number): void {
    const t = this.times;
    t.push(now);
    // Keep the frames in the window, and always the one before them, so there is an interval.
    while (t.length > 2 && t[1] <= now - this.settings.windowMs) t.shift();
    if (t.length < 2 || now - t[0] < this.settings.sustainMs) return;
    const intervals = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
    const median = intervals[Math.floor(intervals.length / 2)];
    if (median > this.settings.slowMs) this.slow = true;
    else if (median < this.settings.recoverMs) this.slow = false;
  }

  /** The frame rate and whether rendering is slow. */
  summary(): FrameSummary {
    const t = this.times;
    const span = t.length >= 2 ? t[t.length - 1] - t[0] : 0;
    return { fps: span > 0 ? Math.round(((t.length - 1) * 1000) / span) : null, slow: this.slow };
  }
}

/** Long tasks seen recently. */
export interface LongTaskSummary {
  count: number;
  /** The longest, ms, rounded; 0 when there were none. */
  longestMs: number;
}

/** The long tasks of the last {@link LongTaskLog.windowMs}. */
export class LongTaskLog {
  private tasks: { end: number; duration: number }[] = [];

  /** @param windowMs - How far back to look, ms (default 10 s). */
  constructor(readonly windowMs = 10_000) {}

  /**
   * A long task ended.
   *
   * @param startTime - Its `startTime`, ms.
   * @param duration - Its `duration`, ms.
   */
  add(startTime: number, duration: number): void {
    this.tasks.push({ end: startTime + duration, duration });
  }

  /**
   * The long tasks that ended in the window before `now`.
   *
   * @param now - The time, ms (`performance.now()`).
   * @returns How many, and the longest.
   */
  summary(now: number): LongTaskSummary {
    this.tasks = this.tasks.filter((t) => t.end >= now - this.windowMs);
    return { count: this.tasks.length, longestMs: Math.round(Math.max(0, ...this.tasks.map((t) => t.duration))) };
  }
}

/** What the strip shows from the monitors. */
export interface MonitorState extends FrameSummary {
  /** Null where the browser doesn't report long tasks. */
  longTasks: LongTaskSummary | null;
}

/** How often the runner reports, ms: the strip need not re-render every frame. */
export const REPORT_EVERY_MS = 500;

/**
 * Starts the frame-time monitor and the long-task observer.
 *
 * @param report - Called about every {@link REPORT_EVERY_MS} while the page is shown.
 * @param settings - The frame-time monitor's settings.
 * @returns Stops both.
 */
export function startMonitoring(report: (state: MonitorState) => void, settings: FrameSettings = FRAME_DEFAULTS): () => void {
  const frames = new FrameMonitor(settings);
  const supported = typeof PerformanceObserver !== 'undefined' && (PerformanceObserver.supportedEntryTypes ?? []).includes('longtask');
  const longTasks = supported ? new LongTaskLog() : null;
  const observer = longTasks
    ? new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks.add(entry.startTime, entry.duration);
      })
    : null;
  observer?.observe({ type: 'longtask', buffered: true });

  let lastReport = -Infinity;
  let handle = 0;
  const tick = (now: number) => {
    frames.frame(now);
    if (now - lastReport >= REPORT_EVERY_MS) {
      lastReport = now;
      report({ ...frames.summary(), longTasks: longTasks?.summary(performance.now()) ?? null });
    }
    handle = requestAnimationFrame(tick);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') frames.reset();
  };
  document.addEventListener('visibilitychange', onVisibility);
  handle = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(handle);
    document.removeEventListener('visibilitychange', onVisibility);
    observer?.disconnect();
  };
}

/** The WebGL extensions regl-scatterplot asks for (`GL_EXTENSIONS` in regl-scatterplot 1.16). */
export const SCATTER_EXTENSIONS = ['OES_texture_float', 'OES_element_index_uint', 'WEBGL_color_buffer_float', 'EXT_float_blend'] as const;

/** What the browser says about the device, read once on load. */
export interface Capabilities {
  /** Whether a WebGL (1) context started: the plot's renderer needs one. */
  webgl: boolean;
  /** Of {@link SCATTER_EXTENSIONS}, those missing. */
  missingExtensions: string[];
  /** The renderer string, unmasked where the browser allows; "none" without WebGL. */
  renderer: string;
  /** Software rendering (no graphics chip); null when the name cannot say. */
  software: boolean | null;
  /** `MAX_TEXTURE_SIZE`, pixels; null without WebGL. */
  maxTextureSize: number | null;
  /** `navigator.hardwareConcurrency`; null if missing. */
  cores: number | null;
  /** `navigator.deviceMemory`, GB (Chromium only, rounded, at most 8); null if missing. */
  memoryGB: number | null;
}

/**
 * Asks a throwaway canvas for WebGL as the plot does, reads it, and gives the context back.
 *
 * @returns The device's capabilities.
 */
export function readCapabilities(): Capabilities {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = Number.isFinite(nav.hardwareConcurrency) && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : null;
  const memoryGB = typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null;
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = document.createElement('canvas').getContext('webgl');
  } catch {
    gl = null;
  }
  if (gl === null) return { webgl: false, missingExtensions: [...SCATTER_EXTENSIONS], renderer: 'none', software: null, maxTextureSize: null, cores, memoryGB };
  const missingExtensions = SCATTER_EXTENSIONS.filter((name) => gl.getExtension(name) === null);
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { webgl: true, missingExtensions, renderer, software: softwareFromRenderer(renderer, debug !== null), maxTextureSize, cores, memoryGB };
}

/**
 * Plain notices for what is known to matter, worst first.
 *
 * @param c - The capabilities.
 * @returns Zero or more sentences.
 */
export function capabilityNotices(c: Capabilities): string[] {
  if (!c.webgl) {
    return [
      "This browser could not start WebGL, so the plot cannot be drawn. Turn on hardware (graphics) acceleration in the browser's settings, or try another browser.",
    ];
  }
  const notices: string[] = [];
  if (c.missingExtensions.length > 0) {
    notices.push(`This browser's WebGL lacks ${c.missingExtensions.join(', ')}, which the plot uses, so it may draw wrongly. Try another browser.`);
  }
  if (c.software === true) {
    notices.push(
      "The browser is drawing without the graphics chip (software rendering), so panning and zooming may be slow. Turning on hardware acceleration in the browser's settings may help.",
    );
  }
  if (c.cores !== null && defaultPoolSize(c.cores) === 1) {
    notices.push(`This device reports ${c.cores} processor ${c.cores === 1 ? 'core' : 'cores'}, so averages run on one background worker and may be slow.`);
  }
  if (c.memoryGB !== null && c.memoryGB <= 4) {
    notices.push(`This device reports about ${c.memoryGB} GB of memory, so very large selections may be slow or run short of memory.`);
  }
  return notices;
}

/**
 * One line about the device, for the strip's tooltip and bug reports.
 *
 * @param c - The capabilities.
 * @returns For example "WebGL: ANGLE (Intel…); largest texture 16384 px; 8 cores; 8 GB memory".
 */
export function describeDevice(c: Capabilities): string {
  const parts = [c.webgl ? `WebGL: ${c.renderer}${c.software === true ? ' (software)' : ''}` : 'WebGL: could not start'];
  if (c.maxTextureSize !== null) parts.push(`largest texture ${c.maxTextureSize} px`);
  parts.push(c.cores === null ? 'cores not reported' : `${c.cores} ${c.cores === 1 ? 'core' : 'cores'}`);
  parts.push(c.memoryGB === null ? 'memory not reported' : `${c.memoryGB} GB memory`);
  return parts.join('; ');
}

/**
 * The strip's frame and long-task words.
 *
 * @param m - The monitors' state, or null before the first report.
 * @returns The frame rate ("60 fps"), "slow rendering", and the long tasks ("2 long tasks in the last
 * 10 s, longest 230 ms"); each empty when there is nothing to say.
 */
export function monitorText(m: MonitorState | null): { fps: string; slow: string; longTasks: string } {
  if (m === null) return { fps: '', slow: '', longTasks: '' };
  const n = m.longTasks?.count ?? 0;
  return {
    fps: m.fps === null ? '' : `${m.fps} fps`,
    slow: m.slow ? 'slow rendering' : '',
    longTasks: n > 0 ? `${n} long ${n === 1 ? 'task' : 'tasks'} in the last 10 s, longest ${m.longTasks?.longestMs} ms` : '',
  };
}
