// U2, the Explorer, on the committed fixture bundle (web/fixtures/exp1-subset, 132 shapes): a lasso,
// then the average and its reference appear; the selection CSV round-trips; the camera is kept in the
// URL hash and restored from it.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { parseSelectionCsv } from '../src/explorer/export';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');
const LOADED = '132 shapes in 12 stacks, 18 tracks';

async function openFixture(page: Page, path = '/') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status')).toContainText(LOADED);
  return errors;
}

const hasWebGL2 = (page: Page) => page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null");

/** Shift-drags a lasso round almost the whole box, paced (regl-scatterplot keeps one point per 10 ms; see app-shell.spec.ts). */
async function lasso(page: Page, box: { x: number; y: number; width: number; height: number }) {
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
}

test('nothing selected: the panel shows a hint, not an error', async ({ page }) => {
  const errors = await openFixture(page);
  const panel = page.getByTestId('average-panel');
  await expect(panel).toHaveAttribute('data-state', 'empty');
  await expect(panel).toContainText('Select shapes on the plot');
  expect(errors).toEqual([]);
});

test('a lasso, then the average and its reference appear, and the CSV round-trips', async ({ page }) => {
  const errors = await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here');
  await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  await lasso(page, box);
  const status = page.getByTestId('selection-status');
  await expect(status).toContainText(/\d+ selected/);
  const selected = Number((await status.textContent())!.match(/([\d,]+) selected/)![1].replace(/,/g, ''));
  expect(selected).toBeGreaterThan(0);

  const panel = page.getByTestId('average-panel');
  await expect(panel).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(page.getByTestId('average-summary')).toContainText(`Average of ${selected} shapes`);
  const reference = Number(await page.getByTestId('reference-index').textContent());
  expect(reference).toBeGreaterThanOrEqual(1);
  expect(reference).toBeLessThanOrEqual(132);
  await expect(panel.locator('path[data-shape="average"]')).toHaveCount(1);
  await expect(panel.locator('path[data-shape="reference"]')).toHaveCount(1);
  await expect(page.getByTestId('overlay-note')).toContainText(`Showing all ${selected} outlines`);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save selection CSV' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const parsed = parseSelectionCsv(await readFile(await download.path(), 'utf8'));
  expect(parsed.indices).toHaveLength(selected);
  expect(parsed.dataset).toEqual({ id: 'sse-experiment-1-subset', revision: '1' });
  // The reference is one of the selected shapes.
  expect(Array.from(parsed.indices)).toContain(reference - 1);

  const [svg] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save SVG' }).click()]);
  expect(await readFile(await svg.path(), 'utf8')).toContain('data-shape="average"');
  expect(errors).toEqual([]);
});

test('the camera goes into the URL hash, and reopening the saved URL restores it', async ({ page }) => {
  await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here');
  await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate<string>('location.hash')).toMatch(/cam=[-\d.]+,[-\d.]+,[\d.]+/);
  const saved = await page.evaluate<string>('location.href');
  const cam = /cam=([^&]+)/.exec(saved)![1];

  // A fresh page at the saved URL, the same bundle: the camera is applied, and written back unchanged.
  await openFixture(page, saved.slice(saved.indexOf('/', 8)));
  await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  await page.waitForTimeout(400); // longer than the camera's report delay
  expect(await page.evaluate<string>('location.hash')).toContain(`cam=${cam}`);
});
