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
 */
import { WorkerPool, type WorkerLike } from '../workers/pool';

/** Result of {@link measureCancel}. Times are in milliseconds from the abort. */
export interface CancelMeasurement {
  /** Workers in the pool (all of them were busy). */
  poolSize: number;
  /** Until every cancelled job's promise had rejected. */
  rejectMs: number;
  /** Until a new job on every worker had finished: the workers are free again. */
  freedMs: number;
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

/** The functions the page offers to Playwright. */
export interface WorkerCheckApi {
  measureCancel: typeof measureCancel;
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

/**
 * Fills every worker with a job that never yields, cancels them all, and times how long until the
 * workers can run new jobs.
 *
 * @param size - Pool size; defaults to `hardwareConcurrency − 1` (at least 1, at most 8).
 * @param spares - Spare workers; defaults to the pool's default (one per slot).
 * @returns The timings.
 */
export async function measureCancel(size?: number, spares?: number): Promise<CancelMeasurement> {
  const pool = new WorkerPool({ createWorker, size, spares });
  try {
    // Warm up: every worker has loaded its module and answered once. Then wait a moment so the spares,
    // which take no jobs, have loaded too, as they would have in a pool that has been running.
    await Promise.all(Array.from({ length: pool.size }, () => pool.run({ task: 'ping' })));
    await new Promise((resolve) => setTimeout(resolve, 250));

    const controller = new AbortController();
    const started: Promise<void>[] = [];
    const jobs: Promise<unknown>[] = [];
    for (let i = 0; i < pool.size; i++) {
      let markStarted!: () => void;
      started.push(new Promise<void>((resolve) => (markStarted = resolve)));
      jobs.push(
        pool
          .run({ task: 'spin', payload: 30_000 }, { signal: controller.signal, onProgress: () => markStarted() })
          .catch((error: unknown) => error),
      );
    }
    await Promise.all(started); // every worker is now stuck in its loop

    const t0 = performance.now();
    controller.abort();
    const errors = await Promise.all(jobs);
    const rejectMs = performance.now() - t0;
    if (!errors.every((e) => e instanceof DOMException && e.name === 'AbortError')) {
      throw new Error(`Cancelled jobs did not all reject with AbortError: ${String(errors)}`);
    }
    await Promise.all(Array.from({ length: pool.size }, () => pool.run({ task: 'ping' })));
    const freedMs = performance.now() - t0;
    return { poolSize: pool.size, rejectMs, freedMs };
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

window.workerCheck = { measureCancel, measureStartup, checkTransfer, hardwareConcurrency: navigator.hardwareConcurrency };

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
