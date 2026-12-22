/**
 * Unit tests for the worker pool and the worker runtime (ticket E3).
 *
 * Vitest runs in Node, which has no Web Workers, so each fake worker runs {@link serveTasks} on the
 * same thread, with messages delivered asynchronously as a real worker's are. Real workers, and the
 * 100 ms cancellation requirement, are tested in Playwright (`e2e/check-workers.spec.ts`).
 *
 * Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { WorkerJobError, WorkerPool, WorkerStartError, defaultPoolSize, type WorkerLike } from './pool';
import type { JobMessage, ReplyMessage } from './protocol';
import { serveTasks, type TaskHandler, type WorkerScope } from './worker-runtime';

/** Resolves after pending timers have run. */
const tick = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A worker on the same thread, running `handlers` through the real worker runtime. */
class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<ReplyMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  terminated = false;
  /** Jobs this worker received. */
  readonly received: JobMessage[] = [];
  private readonly scope: WorkerScope;

  /**
   * @param handlers - The tasks the worker serves.
   * @param loads - False for a worker whose script cannot load: it never says "ready" and crashes 1 ms
   * after it starts.
   */
  constructor(handlers: Record<string, TaskHandler>, loads = true) {
    if (!loads) {
      this.scope = { onmessage: null, postMessage: () => undefined };
      setTimeout(() => {
        if (!this.terminated) this.crash('failed to load');
      }, 1);
      return;
    }
    this.scope = {
      onmessage: null,
      postMessage: (message) =>
        setTimeout(() => {
          if (!this.terminated) this.onmessage?.({ data: message } as MessageEvent<ReplyMessage>);
        }, 0),
    };
    serveTasks(handlers, this.scope);
  }

  postMessage(message: JobMessage, transfer: Transferable[]): void {
    // Like a real transfer: the sender's buffers are detached.
    const moved = structuredClone(message, { transfer });
    this.received.push(moved);
    setTimeout(() => {
      if (!this.terminated) this.scope.onmessage?.({ data: moved } as MessageEvent<JobMessage>);
    }, 0);
  }

  terminate(): void {
    this.terminated = true;
  }

  /** Simulates a reply that cannot be deserialised on the main thread. */
  messageError(): void {
    this.onmessageerror?.({} as MessageEvent);
  }

  /** Simulates an uncaught error in the worker. */
  crash(message: string): void {
    this.onerror?.({ message, preventDefault: () => undefined } as ErrorEvent);
  }
}

const HANDLERS: Record<string, TaskHandler> = {
  double: (payload) => (payload as number) * 2,
  /** Sums a Float64Array's buffer, reporting progress, and returns the sum and the buffer. */
  sum: (payload, ctx) => {
    const values = new Float64Array(payload as ArrayBuffer);
    ctx.progress(0.5);
    ctx.progress(1);
    ctx.transfer(values.buffer);
    return { total: values.reduce((a, b) => a + b, 0), buffer: values.buffer };
  },
  /** Never finishes: stands in for a long loop. */
  hang: () => new Promise(() => undefined),
  fail: () => {
    throw new TypeError('bad input');
  },
};

let pools: WorkerPool[] = [];
afterEach(() => {
  pools.forEach((p) => p.terminate());
  pools = [];
});

/**
 * Makes a pool of fake workers.
 *
 * @param size - Number of workers.
 * @param spares - Spare workers; 0 by default, so the other tests can count workers simply.
 * @returns The pool, and every worker it has made, in order of creation.
 */
function makePool(size: number, spares = 0): { pool: WorkerPool; workers: FakeWorker[] } {
  const workers: FakeWorker[] = [];
  const pool = new WorkerPool({
    size,
    spares,
    createWorker: () => {
      const worker = new FakeWorker(HANDLERS);
      workers.push(worker);
      return worker;
    },
  });
  pools.push(pool);
  return { pool, workers };
}

describe('defaultPoolSize', () => {
  it('is hardwareConcurrency − 1, at least 1 and at most 8', () => {
    expect(defaultPoolSize(1)).toBe(1);
    expect(defaultPoolSize(2)).toBe(1);
    expect(defaultPoolSize(4)).toBe(3);
    expect(defaultPoolSize(9)).toBe(8);
    expect(defaultPoolSize(64)).toBe(8);
    expect(defaultPoolSize(Number.NaN)).toBe(1); // unknown: assume 2 processors
  });
});

describe('WorkerPool', () => {
  it('starts its workers up front and refuses a size below 1', () => {
    const { pool, workers } = makePool(3);
    expect(pool.size).toBe(3);
    expect(workers).toHaveLength(3);
    expect(() => new WorkerPool({ size: 0, createWorker: () => new FakeWorker(HANDLERS) })).toThrow(RangeError);
  });

  it('runs jobs and returns their results', async () => {
    const { pool } = makePool(2);
    expect(await Promise.all([1, 2, 3, 4, 5].map((n) => pool.run<number>({ task: 'double', payload: n })))).toEqual([
      2, 4, 6, 8, 10,
    ]);
  });

  it('queues jobs beyond the number of workers, first in first out', async () => {
    const { pool, workers } = makePool(2);
    const runs = [1, 2, 3, 4, 5].map((n) => pool.run({ task: 'double', payload: n }));
    expect(pool.running).toBe(2);
    expect(pool.queued).toBe(3);
    await Promise.all(runs);
    expect(pool.running).toBe(0);
    expect(workers.flatMap((w) => w.received.map((j) => j.payload))).toEqual(expect.arrayContaining([1, 2, 3, 4, 5]));
    expect(workers[0].received[0].payload).toBe(1);
    expect(workers[1].received[0].payload).toBe(2);
  });

  it('moves transferred buffers instead of copying, both ways, and reports progress', async () => {
    const { pool } = makePool(1);
    const values = new Float64Array([1, 2, 3.5]);
    const progress: number[] = [];
    const result = await pool.run<{ total: number; buffer: ArrayBuffer }>(
      { task: 'sum', payload: values.buffer, transfer: [values.buffer] },
      { onProgress: (v) => progress.push(v) },
    );
    expect(values.buffer.byteLength).toBe(0); // detached on this side
    expect(result.total).toBe(6.5);
    expect(result.buffer.byteLength).toBe(24); // and moved back
    expect(progress).toEqual([0.5, 1]);
  });

  it('rejects with WorkerJobError when the handler throws, and keeps the worker', async () => {
    const { pool, workers } = makePool(1);
    const error: unknown = await pool.run({ task: 'fail' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WorkerJobError);
    expect(error).toMatchObject({ name: 'TypeError', task: 'fail', message: 'fail: bad input' });
    await expect(pool.run({ task: 'nope' })).rejects.toThrow('No handler for task "nope"');
    expect(workers).toHaveLength(1);
    expect(await pool.run({ task: 'double', payload: 4 })).toBe(8);
  });

  it('cancels a queued job without touching any worker', async () => {
    const { pool, workers } = makePool(1);
    const running = pool.run({ task: 'double', payload: 1 });
    const controller = new AbortController();
    const queued = pool.run({ task: 'double', payload: 2 }, { signal: controller.signal });
    controller.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    expect(pool.queued).toBe(0);
    expect(await running).toBe(2);
    expect(workers).toHaveLength(1);
    expect(workers[0].received.map((j) => j.payload)).toEqual([1]);
  });

  it('cancels a running job by terminating its worker and starting a fresh one', async () => {
    const { pool, workers } = makePool(1);
    const controller = new AbortController();
    const hanging = pool.run({ task: 'hang' }, { signal: controller.signal });
    const next = pool.run<number>({ task: 'double', payload: 21 });
    await tick();
    controller.abort(new Error('stop'));
    await expect(hanging).rejects.toThrow('stop');
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(await next).toBe(42); // the queued job runs on the fresh worker
  });

  it('rejects at once for a signal that is already aborted', async () => {
    const { pool, workers } = makePool(1);
    const controller = new AbortController();
    controller.abort();
    await expect(pool.run({ task: 'double', payload: 1 }, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(workers[0].received).toEqual([]);
  });

  it('replaces a crashed worker and rejects only its job', async () => {
    const { pool, workers } = makePool(2);
    const a = pool.run({ task: 'hang' });
    const b = pool.run<number>({ task: 'double', payload: 3 });
    await tick();
    workers[0].crash('out of memory');
    await expect(a).rejects.toThrow('Worker crashed: out of memory');
    expect(await b).toBe(6);
    expect(workers).toHaveLength(3);
    expect(await pool.run({ task: 'double', payload: 5 })).toBe(10);
  });

  it('ignores a late reply from a cancelled job', async () => {
    const { pool, workers } = makePool(1);
    const controller = new AbortController();
    const job = pool.run({ task: 'double', payload: 1 }, { signal: controller.signal });
    controller.abort(); // before the worker's reply arrives
    await expect(job).rejects.toMatchObject({ name: 'AbortError' });
    await tick(5);
    expect(workers[0].terminated).toBe(true);
    expect(pool.running).toBe(0);
  });

  it('terminate() stops every worker and rejects running and queued jobs', async () => {
    const { pool, workers } = makePool(1);
    const running = pool.run({ task: 'hang' });
    const queued = pool.run({ task: 'double', payload: 1 });
    pool.terminate();
    await expect(running).rejects.toThrow('terminated');
    await expect(queued).rejects.toThrow('terminated');
    expect(workers.every((w) => w.terminated)).toBe(true);
    await expect(pool.run({ task: 'double', payload: 1 })).rejects.toThrow('terminated');
  });
});

describe('WorkerPool spares', () => {
  it('keeps one spare per slot by default, and refuses a negative count', () => {
    const workers: FakeWorker[] = [];
    const pool = new WorkerPool({
      size: 2,
      createWorker: () => {
        const worker = new FakeWorker(HANDLERS);
        workers.push(worker);
        return worker;
      },
    });
    pools.push(pool);
    expect(pool.spareTarget).toBe(2);
    expect(pool.spares).toBe(2);
    expect(workers).toHaveLength(4);
    expect(() => new WorkerPool({ size: 1, spares: -1, createWorker: () => new FakeWorker(HANDLERS) })).toThrow(RangeError);
  });

  it('puts a spare in place of a cancelled worker, then starts a new spare', async () => {
    const { pool, workers } = makePool(1, 1);
    const [active, spare] = workers;
    const controller = new AbortController();
    const hanging = pool.run({ task: 'hang' }, { signal: controller.signal });
    await tick();
    controller.abort();
    await expect(hanging).rejects.toMatchObject({ name: 'AbortError' });
    expect(active.terminated).toBe(true);
    expect(workers).toHaveLength(3); // the refill
    expect(pool.spares).toBe(1);
    expect(await pool.run({ task: 'double', payload: 4 })).toBe(8);
    expect(spare.received.map((j) => j.payload)).toEqual([4]); // the spare ran the next job
    expect(workers[2].received).toEqual([]); // the new spare waits
  });

  it('refills the spare between two replacements', async () => {
    const { pool, workers } = makePool(2, 1);
    const controller = new AbortController();
    const jobs = [0, 1].map(() => pool.run({ task: 'hang' }, { signal: controller.signal }).catch(() => undefined));
    await tick();
    controller.abort(); // both slots need a replacement; one spare
    await Promise.all(jobs);
    expect(pool.spares).toBe(1);
    expect(await Promise.all([pool.run({ task: 'double', payload: 1 }), pool.run({ task: 'double', payload: 2 })])).toEqual([2, 4]);
    expect(workers.filter((w) => w.terminated)).toHaveLength(2);
  });

  it('starts a new worker in place of a cancelled one when there are no spares', async () => {
    const { pool, workers } = makePool(1, 0);
    const controller = new AbortController();
    const job = pool.run({ task: 'hang' }, { signal: controller.signal });
    await tick();
    controller.abort();
    await expect(job).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers).toHaveLength(2); // created on demand
    expect(pool.spares).toBe(0);
    expect(await pool.run({ task: 'double', payload: 2 })).toBe(4);
    expect(workers[1].received.map((j) => j.payload)).toEqual([2]);
  });

  it('drops a spare that crashes after it is ready, and terminate() stops the spares', async () => {
    const { pool, workers } = makePool(1, 2);
    await tick(); // the spares say "ready"
    workers[1].crash('out of memory');
    expect(workers[1].terminated).toBe(true);
    expect(pool.spares).toBe(1);
    pool.terminate();
    expect(workers.every((w) => w.terminated)).toBe(true);
    expect(pool.spares).toBe(0);
  });
});

describe('WorkerPool failures (A\'s review)', () => {
  it('rejects a job whose payload cannot be cloned, and keeps the slot free', async () => {
    const { pool } = makePool(1);
    await expect(pool.run({ task: 'double', payload: () => 1 })).rejects.toMatchObject({ name: 'DataCloneError' });
    expect(pool.running).toBe(0);
    expect(await pool.run<number>({ task: 'double', payload: 3 })).toBe(6);
  });

  it('rejects the second of two queued jobs that transfer the same buffer, and runs the rest', async () => {
    const { pool } = makePool(1);
    const buffer = new Float64Array([1, 2]).buffer;
    const first = pool.run<{ total: number }>({ task: 'sum', payload: buffer, transfer: [buffer] });
    const second = pool.run({ task: 'sum', payload: buffer, transfer: [buffer] }); // detached by then
    const third = pool.run<number>({ task: 'double', payload: 4 });
    expect((await first).total).toBe(3);
    await expect(second).rejects.toMatchObject({ name: 'DataCloneError' });
    expect(await third).toBe(8);
  });

  it('stops, instead of starting workers without end, when a worker script cannot load', async () => {
    let created = 0;
    const pool = new WorkerPool({
      size: 2,
      createWorker: () => {
        created++;
        return new FakeWorker(HANDLERS, false);
      },
    });
    pools.push(pool);
    const running = pool.run({ task: 'double', payload: 1 });
    const queued = [2, 3, 4].map((n) => pool.run({ task: 'double', payload: n }));
    await expect(running).rejects.toBeInstanceOf(WorkerStartError);
    for (const job of queued) await expect(job).rejects.toBeInstanceOf(WorkerStartError);
    await tick(50);
    expect(created).toBe(4); // 2 workers and 2 spares, never more
    await expect(pool.run({ task: 'double', payload: 1 })).rejects.toThrow('cannot start (failed to load)');
  });

  it('still replaces a ready worker that crashes during a job', async () => {
    const { pool, workers } = makePool(1);
    await tick();
    const job = pool.run({ task: 'hang' });
    await tick();
    workers[0].crash('stack overflow');
    await expect(job).rejects.toThrow('Worker crashed: stack overflow');
    expect(await pool.run({ task: 'double', payload: 1 })).toBe(2);
  });

  it('treats a reply that cannot be read (messageerror) as a crash', async () => {
    const { pool, workers } = makePool(1);
    const job = pool.run({ task: 'hang' });
    await tick();
    workers[0].messageError();
    await expect(job).rejects.toThrow('could not be read');
    expect(workers[0].terminated).toBe(true);
    expect(await pool.run({ task: 'double', payload: 6 })).toBe(12);
  });
});
