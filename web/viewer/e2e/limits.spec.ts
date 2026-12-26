// R1 on the committed fixture bundle (web/fixtures/exp1-subset), with the threshold lowered to 0 s so
// any lasso asks first: the dialog states time in seconds and memory in MB; Escape cancels and focus
// comes back, and the selection is kept; "Use a sample" gives an average labelled "approximate (N of M)" on the page and in the
// SVG and CSV exports; "Run it" gives an exact one, unlabelled.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkWebGL2 } from './webgl';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

/** Opens the fixture with every average asking first. */
async function openFixture(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript('window.__SSE_LIMITS__ = { seconds: 0 }');
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  // No lasso without the scatter plot: skipped locally without WebGL2, a failure in CI (e2e/webgl.ts).
  test.skip(!(await checkWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 15_000 });
  return errors;
}

/** Shift-drags a lasso round almost the whole plot, paced (as explorer.spec.ts). */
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
  const status = page.getByTestId('selection-status');
  await expect(status).toContainText(/\d+ selected/);
  return Number((await status.textContent())!.match(/([\d,]+) selected/)![1].replace(/,/g, ''));
}

const hasWebGL2 = (page: Page) => checkWebGL2(page);

test('a costly selection asks first; Escape cancels; a sample is labelled approximate, in the exports too', async ({ page }) => {
  const errors = await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  const selected = await lasso(page);
  expect(selected).toBeGreaterThan(2);

  // The dialog: both figures, each with its unit; focus is inside it, on "Use a sample".
  const dialog = page.getByRole('dialog', { name: `Average ${selected} shapes?` });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('cost-time')).toContainText(/about \d+\.\d s on this device/);
  await expect(page.getByTestId('cost-memory')).toContainText(/outline data: about [\d.]+ MB while it runs, then [\d.]+ MB kept for drawing, of a \d+ MB budget/);
  const sampleButton = dialog.getByRole('button', { name: /Use a sample of \d+ \(fixed seed/ });
  await expect(sampleButton).toBeFocused();
  await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'asking');

  // Escape is "Cancel": nothing runs, the dialog closes, focus leaves it, and the panel offers it again.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'declined');
  // The Escape didn't also clear the selection (regl-scatterplot deselects on an Escape keyup).
  await page.waitForTimeout(200);
  await expect(page.getByTestId('selection-status')).toContainText(`${selected} selected`);
  await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'declined');
  expect(await page.evaluate<boolean>("document.activeElement === null || document.activeElement.closest('dialog') === null")).toBe(true);
  await page.getByRole('button', { name: 'Choose again…' }).click();
  await expect(dialog).toBeVisible();

  // "Use a sample": the sample's size is in the button; the result is labelled.
  const size = Number((await sampleButton.textContent())!.match(/sample of ([\d,]+)/)![1].replace(/,/g, ''));
  expect(size).toBeGreaterThanOrEqual(1);
  expect(size).toBeLessThan(selected);
  await sampleButton.click();
  await expect(dialog).toBeHidden();
  const panel = page.getByTestId('average-panel');
  await expect(panel).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  const label = `approximate (${size} of ${selected})`;
  await expect(page.getByTestId('approximate')).toHaveText(label);
  await expect(page.getByTestId('average-summary')).toContainText(`Average of a sample of ${size} of ${selected} shapes`);

  // The exports say so: the SVG (title and visible note, so the PNG too) and the CSV's header.
  const [svg] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save SVG' }).click()]);
  expect(svg.suggestedFilename()).toMatch(new RegExp(`-${size}-of-${selected}-shapes-approximate-average\\.svg$`));
  const svgText = await readFile(await svg.path(), 'utf8');
  expect(svgText).toContain(`<text data-note=""`);
  expect(svgText).toContain(`Average ${label}, fixed seed 1</text>`);
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save selection CSV' }).click()]);
  expect(await readFile(await csv.path(), 'utf8')).toContain(`# average: ${label}: over a fixed-seed sample (Mulberry32, seed 1) of the shapes listed`);
  expect(errors).toEqual([]);
});

test('"Run it" averages every selected shape, with no label', async ({ page }) => {
  const errors = await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  const selected = await lasso(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Run it' }).click();
  await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(page.getByTestId('average-summary')).toContainText(`Average of ${selected} shapes`);
  await expect(page.getByTestId('approximate')).toHaveCount(0);
  expect(errors).toEqual([]);
});
