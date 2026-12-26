// R1's small-device path without a small device: `navigator.deviceMemory` is faked by an init script, so
// the page believes it runs on a 4 GB machine (or an 8 GB one, the control). No 4 GB machine can be tested
// (project owner, 2026-12-26), so this is how that path is tested from now on.
//
// At 4 GB or less, R1 gives the outline cache a 50 MB budget instead of 64 MiB (`outlineBudgetBytes`,
// read once when the engine is made), R1's dialog states that budget, and A's capability check (R2) adds a
// notice. Only Chromium-based browsers report `deviceMemory`; the fake defines it in every engine, so the
// test runs wherever the scatter plot draws (it checks our code's path, which is the same in each).
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (week 9).
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

/** Opens the fixture as on a machine reporting `gb` GB, with every average asking first. */
async function openAs(page: Page, gb: number) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(`Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => ${gb} });
window.__SSE_LIMITS__ = { seconds: 0 };`);
  await page.goto('/');
  expect(await page.evaluate('navigator.deviceMemory')).toBe(gb);
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  test.skip(!(await page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null")), 'no WebGL2 in this browser here');
  await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 15_000 });
  return errors;
}

/** Shift-drags a lasso round almost the whole plot, paced (as limits.spec.ts). */
async function lasso(page: Page) {
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  const [x0, y0, x1, y1] = [box.x + 5, box.y + 5, box.x + box.width - 5, box.y + box.height - 5];
  const corners = [[x1, y0], [x1, y1], [x0, y1], [x0, y0 + 1]];
  let [x, y] = [x0, y0];
  await page.keyboard.down('Shift');
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [cx, cy] of corners) {
    for (let k = 1; k <= 6; k++) {
      await page.mouse.move(x + ((cx - x) * k) / 6, y + ((cy - y) * k) / 6);
      await page.waitForTimeout(25);
    }
    [x, y] = [cx, cy];
  }
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('selection-status')).toContainText(/\d+ selected/);
}

/** The outline cache's budget, from `window.sseViewer` (`src/status/diagnostics.ts`). */
const cacheBudget = (page: Page) => page.evaluate<number | null>('window.sseViewer?.outlineCache()?.budgetBytes ?? null');

test('at 4 GB: a 50 MB outline budget, stated in R1\'s dialog, and the capability notice', async ({ page }) => {
  const errors = await openAs(page, 4);
  await expect(page.getByTestId('capability-notice')).toContainText('This device reports about 4 GB of memory');
  await lasso(page);
  await expect(page.getByTestId('cost-dialog')).toBeVisible();
  await expect(page.getByTestId('cost-memory')).toContainText(/of a 50 MB budget/);
  expect(await cacheBudget(page)).toBe(50 * 10 ** 6);
  // The average still runs, and the cache keeps within the smaller budget.
  await page.getByTestId('cost-dialog').getByRole('button', { name: 'Run it' }).click();
  await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'done', { timeout: 30_000 });
  const cache = await page.evaluate<{ bytes: number; budgetBytes: number }>('window.sseViewer.outlineCache()');
  expect(cache.bytes).toBeLessThanOrEqual(cache.budgetBytes);
  expect(errors).toEqual([]);
});

test('at 8 GB (the smallest machine tested): the default 64 MiB budget, and no memory notice', async ({ page }) => {
  const errors = await openAs(page, 8);
  await lasso(page);
  await expect(page.getByTestId('cost-memory')).toContainText(/of a 67 MB budget/);
  expect(await cacheBudget(page)).toBe(64 * 2 ** 20);
  await expect(page.getByText(/This device reports about \d+ GB of memory/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
