// U2, the Explorer, on the committed fixture bundle (web/fixtures/exp1-subset, 132 shapes): a lasso,
// then the average and its reference appear; the selection CSV round-trips; the camera is kept in the
// URL hash and restored from it.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U2).
// Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 8, §8 line 2): the
// rectangle selection selects exactly the shapes inside a rectangle, and the tool is kept in the hash.
// Updated 2026-12-26 (B's review of #130): the score's dimensions come from the fixture's manifest.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { parseSelectionCsv } from '../src/explorer/export';
import { checkWebGL2 } from './webgl';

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

const hasWebGL2 = (page: Page) => checkWebGL2(page);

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

/** Shift-drags a rectangle from one point to another, paced like the lasso. */
async function rectangle(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.down('Shift');
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * k) / 8, from[1] + ((to[1] - from[1]) * k) / 8);
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await page.keyboard.up('Shift');
}

/** The fixture's score dimensions 0 and 1, as the scatter plots them. */
async function fixtureXY(): Promise<{ x: number[]; y: number[] }> {
  const bytes = await readFile(join(FIXTURE, 'points', 'score.f64'));
  const score = new Float64Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 8);
  const manifest = JSON.parse(await readFile(join(FIXTURE, 'manifest.json'), 'utf8')) as { layers: { points: { score_dims: number } } };
  const dims = manifest.layers.points.score_dims;
  const n = score.length / dims;
  return { x: Array.from({ length: n }, (_, i) => score[i * dims]), y: Array.from({ length: n }, (_, i) => score[i * dims + 1]) };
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
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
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

test('a rectangle selection selects exactly the shapes inside it, and the tool is kept in the URL hash', async ({ page }) => {
  const errors = await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  await page.getByRole('radio', { name: 'Rectangle' }).check();
  await expect(page).toHaveURL(/[#&]sel=rect(&|$)/);
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  await rectangle(page, [box.x + box.width * 0.2, box.y + box.height * 0.15], [box.x + box.width * 0.65, box.y + box.height * 0.8]);
  const status = page.getByTestId('selection-status');
  await expect(status).toContainText(/\d+ selected/);
  const selected = Number((await status.textContent())!.match(/([\d,]+) selected/)![1].replace(/,/g, ''));
  expect(selected).toBeGreaterThan(1);
  expect(selected).toBeLessThan(132);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save selection CSV' }).click()]);
  const { indices } = parseSelectionCsv(await readFile(await download.path(), 'utf8'));
  expect(indices).toHaveLength(selected);
  // A rectangle's shapes are exactly those in their own bounding box: no other shape lies inside it
  // (a freehand lasso's generally wouldn't pass this).
  const { x, y } = await fixtureXY();
  const inSelection = new Set(Array.from(indices));
  const xs = Array.from(indices, (i) => x[i]);
  const ys = Array.from(indices, (i) => y[i]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const inside = x.flatMap((xi, i) => (!inSelection.has(i) && xi >= x0 && xi <= x1 && y[i] >= y0 && y[i] <= y1 ? [i] : []));
  expect(inside).toEqual([]);

  // Reopening the saved URL keeps the rectangle chosen; the lasso is the default.
  const url = new URL(page.url());
  await openFixture(page, url.pathname + url.search + url.hash);
  await expect(page.getByRole('radio', { name: 'Rectangle' })).toBeChecked();
  await page.getByRole('radio', { name: 'Lasso' }).check();
  await expect(page).not.toHaveURL(/sel=/);
  expect(errors).toEqual([]);
});

test('the camera goes into the URL hash, and reopening the saved URL restores it', async ({ page }) => {
  await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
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
