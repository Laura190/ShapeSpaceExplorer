/**
 * Limits and warnings (ticket R1; architecture plan 3.5 as revised by G4, local data only): what an
 * Explorer average will cost before it runs, the outline cache's budget, and when to ask first.
 *
 * @remarks
 * - **Projections come from measurements**, not guesses. Each constant below names its source. They
 *   were measured on the development machine (4 processors, so 3 workers), so on another device they
 *   are estimates: the dialog says "about".
 * - **Time** = the medoid (one worker, quadratic in the shapes it compares) + the stream (E5: every
 *   shape read once and aligned, spread over the pool's workers). Reading and aligning the overlay's
 *   outlines comes after the result is shown, so it isn't counted.
 * - **Memory** has two parts, and the dialog names both:
 *   - **kept for drawing:** the overlay's outlines, held in E2's cache, so they count against its
 *     budget ({@link outlineBudgetBytes});
 *   - **while it runs:** the stream's chunks in flight (at most the pool's size + 2, E5) and the
 *     medoid's coordinates. Freed when it ends; bounded, however many shapes are averaged (G4).
 * - **When to ask** ({@link needsAsking}): a projected time over {@link ASK_SECONDS}, or outlines kept
 *   for drawing over half the cache's budget (plan 3.5: "more than half the remaining RAM budget").
 *   Below that the average runs at once, as before.
 * - **A sample** ({@link sampleSizeFor}): the largest fixed-seed sample projected to take about
 *   {@link SAMPLE_SECONDS}: a quick look, while "Run it" stays the exact answer. (The largest sample within
 *   the 3 s threshold was 32,536 of Experiment 3's 37,818 shapes, saving under a second: not worth an
 *   approximation.) Its average and medoid are both over the sample, and it is labelled
 *   "approximate (N of M)" ({@link approximateLabel}) wherever it shows and in the exports.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1).
 */
import { MEDOID_EXACT_MAX, OVERLAY_MAX } from './selection-average';

const MIB = 2 ** 20;

/**
 * Seconds per shape for one worker to read and align a shape in E5's stream: Experiment 3's 37,818
 * shapes took 0.82 s on 3 workers in Chromium (`briefs/week-05/A-engineering-log.md`, the heap profile
 * table), so 0.82 × 3 / 37,818 ≈ 65 µs.
 */
export const STREAM_SECONDS_PER_SHAPE_WORKER = (0.82 * 3) / 37_818;

/**
 * Seconds per pair of shapes compared by E6's medoid in one worker: all 37,818 shapes of Experiment 3
 * took 2.8-3.1 s in all three engines (`briefs/week-03/A-engineering-log.md`, X0 decision 6). The
 * slowest, 3.1 s / 37,818² ≈ 2.2 ns a pair.
 */
export const MEDOID_SECONDS_PER_PAIR = 3.1 / 37_818 ** 2;

/** Bytes per value of the medoid's coordinates (`gatherXY`: two Float64 values a shape). */
const MEDOID_BYTES_PER_SHAPE = 2 * 8;

/**
 * Ask before an average projected to take longer than this, in seconds. All of Experiment 3 is about
 * 3.9 s on the development machine; 10,000 shapes about 0.4 s.
 */
export const ASK_SECONDS = 3;

/** The time a sample offered in the dialog is sized for, in seconds (about 17,000 shapes here). */
export const SAMPLE_SECONDS = 1;

/** E2's default budget, bytes (64 MiB), used where the device's memory is over 4 GB or not reported. */
export const DEFAULT_OUTLINE_BUDGET = 64 * MIB;

/** The plan's budget for devices reporting 4 GB or less (architecture 3.5): 50 MB. */
export const SMALL_DEVICE_OUTLINE_BUDGET = 50 * 10 ** 6;

/**
 * The outline cache's budget for this device (A's R2 note: `deviceMemory` is read by the capability
 * check). `navigator.deviceMemory` exists only in Chromium, rounded down to 0.25-8 GB; Firefox and
 * Safari don't report it, and get the default.
 *
 * @param memoryGB - `navigator.deviceMemory`, or `null` where it doesn't exist.
 * @returns The budget in bytes: 50 MB at 4 GB or less, otherwise 64 MiB.
 */
export function outlineBudgetBytes(memoryGB: number | null): number {
  return memoryGB !== null && memoryGB <= 4 ? SMALL_DEVICE_OUTLINE_BUDGET : DEFAULT_OUTLINE_BUDGET;
}

/**
 * `navigator.deviceMemory`, in GB, as the capability check reads it (`status/monitor.ts`).
 *
 * @param nav - The navigator (a test passes its own).
 * @returns The memory, or `null` where the browser doesn't report it (Firefox, Safari).
 */
export function deviceMemoryGB(nav: { deviceMemory?: unknown } | undefined = globalThis.navigator as { deviceMemory?: unknown } | undefined): number | null {
  const m = nav?.deviceMemory;
  return typeof m === 'number' && m > 0 ? m : null;
}

/** What {@link projectAverage} needs to know about the bundle and the device. */
export interface CostContext {
  /** Workers in the engine's pool. */
  poolSize: number;
  /** Bytes of one outline in memory (`points_per_outline` × 2 × 4: 4 KiB for 512 points). */
  outlineBytes: number;
  /** Bytes of the bundle's largest outline chunk (4 MiB for 1,024 shapes of 512 points). */
  chunkBytes: number;
  /** Chunks in the bundle (the stream holds no more than this many at once). */
  chunks: number;
  /** The outline cache's budget, bytes. */
  budgetBytes: number;
}

/** What an average of `n` shapes is projected to cost. */
export interface Projection {
  /** Shapes averaged. */
  n: number;
  /** Seconds, medoid and stream together; and each part. */
  seconds: number;
  medoidSeconds: number;
  streamSeconds: number;
  /** Bytes kept for drawing (the overlay's outlines, in the cache). */
  keptBytes: number;
  /** Bytes in use while it runs (the stream's chunks in flight and the medoid's coordinates). */
  workingBytes: number;
  /** The cache's budget, bytes. */
  budgetBytes: number;
}

/**
 * Projects the cost of averaging `n` shapes as the Explorer does (`averageSelection`, then the overlay).
 *
 * @param n - The selection's size.
 * @param c - The bundle and the device.
 * @returns The projection.
 * @throws `RangeError` if `n` is negative or `poolSize` is below 1.
 */
export function projectAverage(n: number, c: CostContext): Projection {
  if (!(n >= 0)) throw new RangeError(`A selection size can't be ${n}`);
  if (!(c.poolSize >= 1)) throw new RangeError(`A pool needs at least one worker, not ${c.poolSize}`);
  const compared = Math.min(n, MEDOID_EXACT_MAX); // above it, the medoid is over a sample of this size
  const medoidSeconds = compared * compared * MEDOID_SECONDS_PER_PAIR;
  const streamSeconds = (n * STREAM_SECONDS_PER_SHAPE_WORKER) / c.poolSize;
  // At most pool + 2 chunks in flight (E5's window), and no more than the chunks there are or the shapes
  // asked for. An upper bound: a chunk with few selected shapes is read slot by slot.
  const window = Math.min(c.poolSize + 2, c.chunks, n);
  return {
    n,
    seconds: medoidSeconds + streamSeconds,
    medoidSeconds,
    streamSeconds,
    keptBytes: Math.min(n, OVERLAY_MAX) * c.outlineBytes,
    workingBytes: window * c.chunkBytes + compared * MEDOID_BYTES_PER_SHAPE,
    budgetBytes: c.budgetBytes,
  };
}

/** The thresholds; tests lower them. */
export interface AskLimits {
  /** Ask above this many projected seconds. */
  seconds: number;
}

/** The viewer's thresholds. */
export const DEFAULT_LIMITS: AskLimits = { seconds: ASK_SECONDS };

/**
 * Whether to ask before running.
 *
 * @param p - The projection.
 * @param limits - The thresholds.
 * @returns True if the projected time is over the threshold, or the outlines kept for drawing would
 * take more than half the cache's budget.
 */
export function needsAsking(p: Projection, limits: AskLimits = DEFAULT_LIMITS): boolean {
  return p.seconds > limits.seconds || p.keptBytes > p.budgetBytes / 2;
}

/**
 * The largest sample projected to take no longer than `seconds` (at least 1, at most `n - 1`), found by
 * halving the interval: the projection only grows with the size.
 *
 * @param n - The selection's size, at least 2.
 * @param c - The bundle and the device.
 * @param seconds - The time to fit in (default {@link SAMPLE_SECONDS}).
 * @returns The sample size.
 */
export function sampleSizeFor(n: number, c: CostContext, seconds: number = SAMPLE_SECONDS): number {
  let lo = 1;
  let hi = Math.max(1, n - 1);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (projectAverage(mid, c).seconds <= seconds) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const fmt = new Intl.NumberFormat('en-GB');

/**
 * The label of a sampled result.
 *
 * @param count - Shapes in the sample.
 * @param of - Shapes selected.
 * @returns For example "approximate (5,000 of 37,818)".
 */
export function approximateLabel(count: number, of: number): string {
  return `approximate (${fmt.format(count)} of ${fmt.format(of)})`;
}

/**
 * Seconds as the dialog shows them, with the unit (plan §8: every warning names its unit).
 *
 * @param s - Seconds.
 * @returns "0.4 s", "3.9 s", "12 s", "2.5 min".
 */
export function formatSeconds(s: number): string {
  if (s < 10) return `${s.toFixed(1)} s`;
  if (s < 120) return `${Math.round(s)} s`;
  return `${(s / 60).toFixed(1)} min`;
}

/**
 * Bytes as megabytes (10⁶ bytes), with the unit.
 *
 * @param bytes - Bytes.
 * @returns "0.6 MB", "24 MB".
 */
export function formatMB(bytes: number): string {
  const mb = bytes / 10 ** 6;
  return mb < 10 ? `${mb.toFixed(1)} MB` : `${Math.round(mb)} MB`;
}
