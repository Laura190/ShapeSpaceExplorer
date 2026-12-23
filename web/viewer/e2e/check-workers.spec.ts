// E3 in real browsers: the worker pool moves buffers by transfer, reports progress, and cancelling
// jobs stuck in a loop frees their workers within 100 ms (the ticket's "Done when"; the median of
// five, as the project owner decided on 2026-12-22).
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket E3).
// Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (week 3): a second cancel
// while the spares reload, and a pool of 8 forced on a machine with fewer cores (week-2 review, problem 5);
// the E6 medoid in a worker.
import { expect, test, type Page, type TestInfo } from '@playwright/test';

// The page's `window.workerCheck` (src/check/check-workers.ts), declared again here because the
// Playwright tests are compiled without the browser code.
interface CancelMeasurement {
  poolSize: number;
  rejectMs: number;
  freedMs: number;
  sparesReady: number;
  spareTarget: number;
}
interface TransferCheck {
  total: number;
  sentByteLength: number;
  returnedByteLength: number;
  progressReports: number;
}
interface SecondCancelMeasurement extends CancelMeasurement {
  gapMs: number;
}
interface MedoidTiming {
  n: number;
  ms: number;
  progressReports: number;
  position: number;
  matchesMainThread: boolean | null;
}
interface WorkerCheckApi {
  timeMedoid(n: number, seed?: number): Promise<MedoidTiming>;
  cancelMedoid(n?: number): Promise<{ errorName: string; rejectMs: number; progressAtAbort: number }>;
  measureCancel(size?: number, spares?: number): Promise<CancelMeasurement>;
  measureSecondCancel(size?: number, spares?: number, delayMs?: number): Promise<SecondCancelMeasurement>;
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

/** E3's target, in milliseconds. */
const TARGET_MS = 100;

/** The least time between two cancels on one pool: E5 and U3 coalesce restarts to keep to it. */
const SECOND_CANCEL_GAP_MS = 100;

// Two times are measured from the abort, with every worker stuck in a loop that never yields, in five
// runs (project owner, 2026-12-22; briefs/week-02/B-engineering-log.md, E3):
// - rejectMs: every cancelled job has rejected, and its worker has been terminated and replaced by a
//   warm spare. Under TARGET_MS in every run.
// - freedMs: the replacement workers have each finished a new job. Under TARGET_MS as the median of the
//   five runs, since a browser now and then takes longer to settle after terminating threads.
/** Rounds to 0.1 ms for the log. */
const tenths = (ms: number): number => Math.round(ms * 10) / 10;

/**
 * Logs five measurements (a line starting `E3 ` for the engineering log, and an attachment), then checks
 * them: every rejection under TARGET_MS, and the median "freed" time under TARGET_MS. Every spare must
 * have been ready before each measurement. With `oversubscribed` (more threads than the machine can
 * run), only the median rejection is checked, and not the freed time.
 */
async function reportAndCheck(
  label: string,
  runs: (CancelMeasurement & { gapMs?: number })[],
  page: Page,
  browserName: string,
  testInfo: TestInfo,
  oversubscribed = false,
): Promise<void> {
  const hardwareConcurrency = await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.hardwareConcurrency);
  const line = {
    case: label,
    browser: browserName,
    version: page.context().browser()?.version(),
    hardwareConcurrency,
    poolSize: runs[0].poolSize,
    rejectMs: runs.map((r) => tenths(r.rejectMs)),
    freedMs: runs.map((r) => tenths(r.freedMs)),
    ...(runs[0].gapMs === undefined ? {} : { gapMs: runs.map((r) => tenths(r.gapMs ?? 0)) }),
    sparesReady: runs.map((r) => `${r.sparesReady}/${r.spareTarget}`),
  };
  console.log(`E3 ${JSON.stringify(line)}`);
  await testInfo.attach(`${label} timings`, { body: JSON.stringify(line, null, 2), contentType: 'application/json' });
  for (const run of runs) expect(run.sparesReady).toBe(run.spareTarget);
  if (oversubscribed) {
    expect(runs.map((r) => r.rejectMs).sort((a, b) => a - b)[2]).toBeLessThan(TARGET_MS);
    return;
  }
  for (const run of runs) expect(run.rejectMs).toBeLessThan(TARGET_MS);
  const freed = runs.map((r) => r.freedMs).sort((a, b) => a - b);
  expect(freed[2]).toBeLessThan(TARGET_MS); // the median of five
}

// Timing tests get no retries, even in CI: a retry would hide a test that fails one run in three
// (A's review of #43, 2026-12-23).
test.describe('cancel timings', () => {
  test.describe.configure({ retries: 0 });

  test(`cancelling running jobs frees their workers within ${TARGET_MS} ms`, async ({ page, browserName }, testInfo) => {
    await openCheckPage(page);
    const runs = [];
    for (let i = 0; i < 5; i++) runs.push(await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.measureCancel()));
    await reportAndCheck('default pool', runs, page, browserName, testInfo);
  });

  // The spares that replace the first cancel's workers are started then, and need 15-60 ms or more to
  // load. A second cancel soon after gets spares that may not have loaded yet. This is the app's normal
  // case: E5 and E6 jobs are cancelled and restarted by code whenever the user drags the slicer or
  // changes a selection (A's review of #43). With no gap, Chromium missed the target in 4 of 10 runs
  // under CI's load. So the project owner set a rule on 2026-12-23: E5 and U3 coalesce restarts so that
  // cancels on one pool are at least SECOND_CANCEL_GAP_MS apart, and this test waits that long.
  test(`a second cancel ${SECOND_CANCEL_GAP_MS} ms after the first frees the workers within ${TARGET_MS} ms`, async ({ page, browserName }, testInfo) => {
    await openCheckPage(page);
    const runs = [];
    for (let i = 0; i < 5; i++) {
      runs.push(
        await page.evaluate((gap) => (globalThis as unknown as PageScope).workerCheck.measureSecondCancel(undefined, undefined, gap), SECOND_CANCEL_GAP_MS),
      );
    }
    await reportAndCheck('second cancel', runs, page, browserName, testInfo);
  });

  // defaultPoolSize gives 8 workers only with 9 or more logical processors. The size is forced here, so
  // it is measured on every machine. With fewer processors, 8 spinning workers, 8 spares and their
  // refills share too few cores: on the 4-core development machine Chromium took 65-186 ms (median) to
  // free them, and Firefox's slowest rejection was 97-103 ms (briefs/week-03/B-engineering-log.md). So
  // below 9 processors only the median rejection is checked (at most 66 ms in 60 runs), and the "freed"
  // target is checked only where a pool of 8 is what the app would really run. No machine used so far
  // (development, CI) has 9 or more, so that target is unverified.
  test(`a pool of 8 frees its workers within ${TARGET_MS} ms`, async ({ page, browserName }, testInfo) => {
    await openCheckPage(page);
    const runs = [];
    for (let i = 0; i < 5; i++) runs.push(await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.measureCancel(8)));
    expect(runs[0].poolSize).toBe(8);
    const hardwareConcurrency = await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.hardwareConcurrency);
    const oversubscribed = hardwareConcurrency < 9;
    if (oversubscribed) {
      testInfo.annotations.push({
        type: 'oversubscribed',
        description: `${hardwareConcurrency} logical processors: median rejection checked; freed time not (applies from 9)`,
      });
    }
    await reportAndCheck('pool of 8', runs, page, browserName, testInfo, oversubscribed);
  });
});

// E6: the medoid is O(n²). Timed at the brief's three sizes for Q12 (a sampled, "approximate" medoid
// beyond about 20,000 shapes). The 37,818-point run is Experiment 3's size.
test('the medoid runs in a worker with progress; timings at 5,000, 20,000 and 37,818 points', async ({ page, browserName }, testInfo) => {
  test.setTimeout(120_000);
  await openCheckPage(page);
  const timings: MedoidTiming[] = [];
  for (const n of [5_000, 20_000, 37_818]) {
    timings.push(await page.evaluate((count) => (globalThis as unknown as PageScope).workerCheck.timeMedoid(count), n));
  }
  const line = { case: 'medoid', browser: browserName, version: page.context().browser()?.version(), ms: timings.map((t) => Math.round(t.ms)) };
  console.log(`E6 ${JSON.stringify(line)}`);
  await testInfo.attach('medoid timings', { body: JSON.stringify(timings, null, 2), contentType: 'application/json' });
  expect(timings[0].matchesMainThread).toBe(true);
  for (const t of timings) expect(t.progressReports).toBeGreaterThan(1);
});

// Cancelling a medoid in the middle of its double loop: the worker never yields, so this checks that
// cancel-by-terminate reaches E6's code end to end (A's review of #44).
test(`a medoid cancelled mid-loop rejects with AbortError within ${TARGET_MS} ms`, async ({ page }) => {
  await openCheckPage(page);
  const result = await page.evaluate(() => (globalThis as unknown as PageScope).workerCheck.cancelMedoid());
  expect(result.errorName).toBe('AbortError');
  expect(result.progressAtAbort).toBeGreaterThan(0);
  expect(result.progressAtAbort).toBeLessThan(1);
  expect(result.rejectMs).toBeLessThan(TARGET_MS);
});
