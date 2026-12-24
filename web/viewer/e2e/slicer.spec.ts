// U3: the Space Slicer on the committed fixture bundle (web/fixtures/exp1-subset: 132 shapes; siKif1C
// 74, siControl 58). Change the counts, see the strips redraw, download both CSVs.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U3).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

async function openSlicer(page: Page) {
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText('132 shapes');
  await page.getByRole('tab', { name: 'Space Slicer' }).click();
}

/** A strip once its shapes are drawn for `n` slices. */
async function stripDone(strip: Locator, n: number) {
  await expect(strip).toHaveAttribute('data-state', 'done', { timeout: 20_000 });
  await expect(strip.locator('[data-slice]')).toHaveCount(n);
}

/** The shape count of each slice of a strip. */
const counts = (strip: Locator): Promise<number[]> => strip.locator('[data-slice]').evaluateAll((gs) => gs.map((g) => Number(g.getAttribute('data-count'))));

test('slices, strips that redraw on new counts, and both CSV downloads', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openSlicer(page);

  const xStrip = page.getByTestId('x-strip');
  const yStrip = page.getByTestId('y-strip');
  // 5 × 5 by default, as Run_SpaceSlicer; every shape in one slice of each axis.
  await stripDone(xStrip, 5);
  await stripDone(yStrip, 5);
  expect((await counts(xStrip)).reduce((a, b) => a + b)).toBe(132);
  expect((await counts(yStrip)).reduce((a, b) => a + b)).toBe(132);
  await expect(xStrip.locator('path')).toHaveCount((await counts(xStrip)).filter((c) => c > 0).length);
  await expect(page.getByTestId('slice-bounds').locator('line.bound-x')).toHaveCount(4);
  await expect(page.getByTestId('slice-bounds').locator('line.bound-y')).toHaveCount(4);
  await expect(page.getByTestId('strip-status')).toContainText('Strips averaged');
  await expect(page.getByTestId('square-histograms').locator('svg[data-square]')).toHaveCount(25);

  // New counts: bounds and squares at once, then the strips again; the hash follows.
  await page.getByRole('spinbutton', { name: 'x slices' }).fill('8');
  await page.getByRole('spinbutton', { name: 'x slices' }).press('Enter');
  await expect(page.getByTestId('slice-bounds').locator('line.bound-x')).toHaveCount(7);
  await stripDone(xStrip, 8);
  await stripDone(yStrip, 5);
  await expect(page).toHaveURL(/xs=8/);

  // A dragged slider: many values, and the strips end on the last.
  const ySlider = page.getByRole('slider', { name: 'y slices (slider)' });
  await ySlider.focus();
  for (let k = 0; k < 6; k++) await ySlider.press('ArrowRight');
  await stripDone(yStrip, 11);
  await expect(page.getByRole('spinbutton', { name: 'y slices' })).toHaveValue('11');

  // At 50 × 50 on 132 shapes some slices are empty: shown as "empty", not as an error.
  for (const name of ['x slices', 'y slices']) {
    await page.getByRole('spinbutton', { name }).fill('50');
    await page.getByRole('spinbutton', { name }).press('Enter');
  }
  await stripDone(xStrip, 50);
  await expect(xStrip.locator('text.strip-empty').first()).toBeVisible();
  await expect(page.getByTestId('strip-status')).not.toContainText('could not');

  // Back to 5 × 5 and download both tables.
  for (const name of ['x slices', 'y slices']) {
    await page.getByRole('spinbutton', { name }).fill('5');
    await page.getByRole('spinbutton', { name }).press('Enter');
  }
  await stripDone(xStrip, 5);
  const squareDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download square counts (CSV)' }).click();
  const square = await squareDownload;
  expect(square.suggestedFilename()).toBe('4_Table_Square_Histograms.csv');
  const squareText = await readFile(await square.path(), 'utf8');
  const squareLines = squareText.split('\n');
  expect(squareLines[0]).toBe(' , Squares');
  expect(squareLines).toHaveLength(1 + 25 + 1); // header, 25 squares, final newline
  expect(squareLines[1]).toMatch(/^y_1_x_1,\d+,$/);
  expect(squareLines.slice(1, 26).reduce((a, l) => a + Number(l.split(',')[1]), 0)).toBe(132);

  const groupDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download group counts (CSV)' }).click();
  const group = await groupDownload;
  expect(group.suggestedFilename()).toBe('4_Table_Group_Histograms.csv');
  const groupLines = (await readFile(await group.path(), 'utf8')).split('\n');
  expect(groupLines[0]).toBe(' , siKif1C, siControl');
  const totals = groupLines.slice(1, 26).reduce(
    (t, l) => {
      const [, a, b] = l.split(',');
      return [t[0] + Number(a), t[1] + Number(b)];
    },
    [0, 0],
  );
  expect(totals).toEqual([74, 58]);

  expect(errors).toEqual([]);
});
