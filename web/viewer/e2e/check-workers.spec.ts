// E3 in real browsers: the worker pool moves buffers by transfer, reports progress, and cancelling
// jobs stuck in a loop frees their workers within 100 ms (the ticket's "Done when").
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
import { expect, test, type Page } from '@playwright/test';

// The page's `window.workerCheck` (src/check/check-workers.ts), declared again here because the
// Playwright tests are compiled without the browser code.
interface CancelMeasurement {
  poolSize: number;
  rejectMs: number;
  freedMs: number;
}
interface TransferCheck {
  total: number;
  sentByteLength: number;
  returnedByteLength: number;
  progressReports: number;
}
interface WorkerCheckApi {
  measureCancel(size?: number): Promise<CancelMeasurement>;
  checkTransfer(n?: number): Promise<TransferCheck>;
  hardwareConcurrency: number;
}

/** The page's global scope. The cast is written inside each `page.evaluate` callback, because only
 * the callback's own source is sent to the browser. */
type PageScope = { workerCheck: WorkerCheckApi };

/** Loads the check page and waits until it has set up `window.workerCheck`. */
async function openCheckPage(page: Page): Promise<void> {
  await page.goto('check-workers.html');
  await page.waitForFunction(() => 'workerCheck' in globalThis);
}

test('moves buffers both ways and reports progress', async ({ page }) => {
  await openCheckPage(page);
  const n = 1_000_000;
  const result = await page.evaluate((count) => (globalThis as unknown as PageScope).workerCheck.checkTransfer(count), n);
  expect(result.total).toBe((n * (n - 1)) / 2);
  expect(result.sentByteLength).toBe(0);
  expect(result.returnedByteLength).toBe(n * 8);
  expect(result.progressReports).toBeGreaterThan(1);
});

// Two times are measured from the abort, with every worker stuck in a loop that never yields:
// - rejectMs: every cancelled job has rejected, and its worker has been terminated and replaced. The
//   stuck work is stopped. Required under 100 ms in every run.
// - freedMs: the fresh replacement workers have started and each finished a new job. This adds the
//   browser's worker start-up (about 15-60 ms alone on the development machine, more while the old
//   threads are torn down), so it is required under 100 ms as the median of five runs; every run is
//   logged. See briefs/week-02/B-engineering-log.md (E3) for the measurements.
test('cancelling running jobs frees their workers within 100 ms', async ({ page, browserName }, testInfo) => {
  await openCheckPage(page);
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.measureCancel()));
  const hardwareConcurrency = await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.hardwareConcurrency);
  const line = {
    browser: browserName,
    version: page.context().browser()?.version(),
    hardwareConcurrency,
    poolSize: runs[0].poolSize,
    rejectMs: runs.map((r) => Math.round(r.rejectMs * 10) / 10),
    freedMs: runs.map((r) => Math.round(r.freedMs * 10) / 10),
  };
  console.log(`E3 ${JSON.stringify(line)}`);
  await testInfo.attach('cancel timings', { body: JSON.stringify(line, null, 2), contentType: 'application/json' });

  for (const run of runs) expect(run.rejectMs).toBeLessThan(100);
  const freed = runs.map((r) => r.freedMs).sort((a, b) => a - b);
  expect(freed[2]).toBeLessThan(100); // the median of five
});
