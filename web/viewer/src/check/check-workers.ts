/**
 * The E3 worker check page (`check-workers.html`): runs real workers through the pool and measures
 * how fast cancelling frees them.
 *
 * @remarks
 * The page's button runs the checks and shows the results. Playwright (`e2e/check-workers.spec.ts`)
 * calls the same functions through `window.workerCheck`.
 *
 * @packageDocumentation
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 * Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (week 3): a second cancel
 * while the spares reload, a forced pool size, and the E6 medoid timings.
 */
import { createEngineWorker, runMedoid } from '../engine/medoid-job';
import { medoid } from '../engine/medoid';
import { WorkerPool, type WorkerLike } from '../workers/pool';

/** Result of {@link measureCancel}. Times are in milliseconds from the abort. */
export interface CancelMeasurement {
  /** Workers in the pool (all of them were busy). */
  poolSize: number;
  /** Until every cancelled job's promise had rejected. */
  rejectMs: number;
  /** Until a new job on every worker had finished: the workers are free again. */
  freedMs: number;
  /** Spares ready when the measurement started, out of `spareTarget` (the warm-up waits up to 5 s). */
  sparesReady: number;
  /** Spares the pool aims to keep. */
  spareTarget: number;
}

/** Result of {@link checkTransfer}. */
export interface TransferCheck {
  /** The sum the worker computed (expected: `n (n − 1) / 2` for 0 … n − 1). */
  total: number;
  /** Size of the sent buffer on the main thread after sending (0: it was moved). */
  sentByteLength: number;
  /** Size of the buffer the worker sent back. */
  returnedByteLength: number;
  /** Progress values reported. */
  progressReports: number;
}

/** Result of {@link timeMedoid}. */
export interface MedoidTiming {
  /** Number of points. */
  n: number;
  /** From sending the job to its result, in milliseconds (the worker had already started). */
  ms: number;
  /** Progress values reported. */
  progressReports: number;
  /** The medoid's position. */
  position: number;
  /** True if the main thread finds the same position and sum (checked only up to 5,000 points). */
  matchesMainThread: boolean | null;
}

/** The functions the page offers to Playwright. */
export interface WorkerCheckApi {
  timeMedoid: typeof timeMedoid;
  cancelMedoid: typeof cancelMedoid;
  measureCancel: typeof measureCancel;
  measureSecondCancel: typeof measureSecondCancel;
  measureStartup: typeof measureStartup;
  checkTransfer: typeof checkTransfer;
  hardwareConcurrency: number;
}

declare global {
  interface Window {
    workerCheck?: WorkerCheckApi;
  }
}

/** Makes one test worker, bundled by Vite as a module worker. */
const createWorker = (): WorkerLike =>
  new Worker(new URL('./test.worker.ts', import.meta.url), { type: 'module' });

/** Result of {@link measureSecondCancel}. Times are in milliseconds. */
export interface SecondCancelMeasurement extends CancelMeasurement {
  /** From the first abort to the second: the spares started by the first cancel had this long to load. */
  gapMs: number;
}

/**
 * Starts a never-yielding job on every worker and resolves once all of them are running.
 *
 * @param pool - The pool; all its workers must be free.
 * @param signal - Cancels the jobs.
 * @returns The jobs' promises, each settling to its error (a cancelled job rejects).
 */
async function spinAll(pool: WorkerPool, signal: AbortSignal): Promise<Promise<unknown>[]> {
  const started: Promise<void>[] = [];
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < pool.size; i++) {
    let markStarted!: () => void;
    started.push(new Promise<void>((resolve) => (markStarted = resolve)));
    jobs.push(pool.run({ task: 'spin', payload: 30_000 }, { signal, onProgress: () => markStarted() }).catch((error: unknown) => error));
  }
  await Promise.all(started); // every worker is now stuck in its loop
  return jobs;
}

/**
 * Aborts `controller` and times until every job has rejected with `AbortError`.
 *
 * @param controller - Controls the jobs' signal.
 * @param jobs - From {@link spinAll}.
 * @returns The time of the abort, and milliseconds until the last rejection.
 * @throws `Error` if a job settled with anything but `AbortError`.
 */
async function abortAll(controller: AbortController, jobs: Promise<unknown>[]): Promise<{ t0: number; rejectMs: number }> {
  const t0 = performance.now();
  controller.abort();
  const errors = await Promise.all(jobs);
  const rejectMs = performance.now() - t0;
  if (!errors.every((e) => e instanceof DOMException && e.name === 'AbortError')) {
    throw new Error(`Cancelled jobs did not all reject with AbortError: ${String(errors)}`);
  }
  return { t0, rejectMs };
}

/**
 * Runs a `ping` on every worker; resolves when all have answered.
 *
 * @param pool - The pool.
 */
async function pingAll(pool: WorkerPool): Promise<void> {
  await Promise.all(Array.from({ length: pool.size }, () => pool.run({ task: 'ping' })));
}

/**
 * Warms a new pool up: every worker has loaded its module and answered once, and every spare has loaded
 * too, as in a pool that has been running for a while. Gives up waiting for the spares after 5 s; the
 * measurements then report how many were ready (`sparesReady`).
 *
 * @param size - Pool size, or the default.
 * @param spares - Spare workers, or the default.
 * @returns The pool.
 */
async function warmPool(size?: number, spares?: number): Promise<WorkerPool> {
  const pool = new WorkerPool({ createWorker, size, spares });
  await pingAll(pool);
  const deadline = performance.now() + 5_000;
  while (pool.readySpares < pool.spareTarget && performance.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return pool;
}

/**
 * Fills every worker with a job that never yields, cancels them all, and times how long until the
 * workers can run new jobs.
 *
 * @param size - Pool size; defaults to `hardwareConcurrency − 1` (at least 1, at most 8). A larger size
 * than the machine has processors can be forced (the brief's pool of 8 on a 4-core machine).
 * @param spares - Spare workers; defaults to the pool's default (one per slot).
 * @returns The timings.
 */
export async function measureCancel(size?: number, spares?: number): Promise<CancelMeasurement> {
  const pool = await warmPool(size, spares);
  const spareCounts = { sparesReady: pool.readySpares, spareTarget: pool.spareTarget };
  try {
    const controller = new AbortController();
    const jobs = await spinAll(pool, controller.signal);
    const { t0, rejectMs } = await abortAll(controller, jobs);
    await pingAll(pool);
    const freedMs = performance.now() - t0;
    return { poolSize: pool.size, rejectMs, freedMs, ...spareCounts };
  } finally {
    pool.terminate();
  }
}

/**
 * Cancels every worker twice in quick succession: the second cancel comes while the spares started to
 * replace the first cancel's workers are still loading (week-2 review, problem 5). Times the second.
 *
 * @remarks
 * After the first cancel the slots hold the old (loaded) spares, and the pool starts new spares in the
 * background. The new jobs are started at once, and aborted as soon as every one is running, so the
 * replacements for the second cancel are spares that have had only `gapMs` to load.
 *
 * @param size - Pool size, or the default.
 * @param spares - Spare workers, or the default.
 * @param delayMs - Extra wait between the first cancel and starting the second batch of jobs (0: none).
 * With 250 ms or more the spares have loaded and the second cancel is as fast as the first.
 * @returns The second cancel's timings, and the time between the two aborts.
 */
export async function measureSecondCancel(size?: number, spares?: number, delayMs = 0): Promise<SecondCancelMeasurement> {
  const pool = await warmPool(size, spares);
  const spareCounts = { sparesReady: pool.readySpares, spareTarget: pool.spareTarget };
  try {
    const first = new AbortController();
    const firstJobs = await spinAll(pool, first.signal);
    const { t0: firstAbort } = await abortAll(first, firstJobs);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));

    const second = new AbortController();
    const secondJobs = await spinAll(pool, second.signal);
    const { t0, rejectMs } = await abortAll(second, secondJobs);
    await pingAll(pool);
    const freedMs = performance.now() - t0;
    return { poolSize: pool.size, rejectMs, freedMs, gapMs: t0 - firstAbort, ...spareCounts };
  } finally {
    pool.terminate();
  }
}

/**
 * Times the medoid (ticket E6) of `n` pseudo-random points in an engine worker, with progress: the
 * timings for Q12 ("approximate beyond about 20,000 shapes").
 *
 * @param n - Number of points.
 * @param seed - Seed for the points, so every engine gets the same ones.
 * @returns The time, the progress reports and the result.
 */
export async function timeMedoid(n: number, seed = 1): Promise<MedoidTiming> {
  let state = seed >>> 0;
  const next = (): number => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return (state / 2 ** 32 - 0.5) * 4e-6; // Experiment 1's scores are about 1e-6
  };
  const x = Float64Array.from({ length: n }, next);
  const y = Float64Array.from({ length: n }, next);
  const expected = n <= 5_000 ? medoid(x, y) : null;

  const pool = new WorkerPool({ createWorker: createEngineWorker, size: 1, spares: 0 });
  try {
    await pool.run({ task: 'medoid', payload: { x: new ArrayBuffer(0), y: new ArrayBuffer(0) } }); // start the worker
    let progressReports = 0;
    const t0 = performance.now();
    const result = await runMedoid(pool, x, y, { onProgress: () => progressReports++ });
    const ms = performance.now() - t0;
    const matchesMainThread =
      expected === null ? null : expected.position === result.position && expected.distanceSum === result.distanceSum;
    return { n, ms, progressReports, position: result.position, matchesMainThread };
  } finally {
    pool.terminate();
  }
}

/**
 * Starts a medoid on `n` points in a worker, cancels it once it has reported progress (so it is in the
 * middle of its double loop), and times the rejection. Added by B on 2026-12-23 (A's review of #44).
 *
 * @param n - Number of points; large enough that the medoid takes seconds.
 * @returns The error's name, the time from the abort to the rejection, and the progress before it.
 */
export async function cancelMedoid(n = 37_818): Promise<{ errorName: string; rejectMs: number; progressAtAbort: number }> {
  const x = Float64Array.from({ length: n }, (_, k) => Math.sin(k));
  const y = Float64Array.from({ length: n }, (_, k) => Math.cos(3 * k));
  const pool = new WorkerPool({ createWorker: createEngineWorker, size: 1, spares: 0 });
  try {
    const controller = new AbortController();
    let progressAtAbort = 0;
    let t0 = 0;
    const job = runMedoid(pool, x, y, {
      signal: controller.signal,
      onProgress: (fraction) => {
        if (t0 !== 0) return;
        progressAtAbort = fraction;
        t0 = performance.now();
        controller.abort();
      },
    });
    try {
      await job;
      return { errorName: 'none', rejectMs: NaN, progressAtAbort };
    } catch (error) {
      return { errorName: (error as Error).name, rejectMs: performance.now() - t0, progressAtAbort };
    }
  } finally {
    pool.terminate();
  }
}

/**
 * Sends a Float64Array to a worker by transfer, and checks the sum, the progress reports and that the
 * buffer moved both ways.
 *
 * @param n - Number of values (0 … n − 1).
 * @returns What happened.
 */
export async function checkTransfer(n = 1_000_000): Promise<TransferCheck> {
  const pool = new WorkerPool({ createWorker, size: 1 });
  try {
    const values = Float64Array.from({ length: n }, (_, i) => i);
    let progressReports = 0;
    const result = await pool.run<{ total: number; buffer: ArrayBuffer }>(
      { task: 'sum', payload: values.buffer, transfer: [values.buffer] },
      { onProgress: () => progressReports++ },
    );
    return {
      total: result.total,
      sentByteLength: values.buffer.byteLength,
      returnedByteLength: result.buffer.byteLength,
      progressReports,
    };
  } finally {
    pool.terminate();
  }
}

/**
 * Times how long new workers take to start and answer a first job, with nothing else running: the
 * least that replacing a cancelled worker can cost.
 *
 * @param size - Number of workers to start at once.
 * @returns Milliseconds from creating the pool to every worker's first answer.
 */
export async function measureStartup(size?: number): Promise<number> {
  const t0 = performance.now();
  const pool = new WorkerPool({ createWorker, size, spares: 0 });
  try {
    await Promise.all(Array.from({ length: pool.size }, () => pool.run({ task: 'ping' })));
    return performance.now() - t0;
  } finally {
    pool.terminate();
  }
}

window.workerCheck = { timeMedoid, cancelMedoid, measureCancel, measureSecondCancel, measureStartup, checkTransfer, hardwareConcurrency: navigator.hardwareConcurrency };

const button = document.querySelector<HTMLButtonElement>('#run');
const output = document.querySelector<HTMLElement>('#output');
button?.addEventListener('click', () => {
  if (output === null) return;
  output.textContent = 'Running…';
  void (async () => {
    try {
      const transfer = await checkTransfer();
      const cancel = await measureCancel();
      output.textContent = JSON.stringify({ userAgent: navigator.userAgent, transfer, cancel }, null, 2);
    } catch (error) {
      output.textContent = `Failed: ${String(error)}`;
    }
  })();
});
