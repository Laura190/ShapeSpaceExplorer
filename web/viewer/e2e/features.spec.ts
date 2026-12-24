// U5, feature colouring, on the committed fixture bundle (web/fixtures/exp1-subset, 132 shapes, all 19
// features): choose a feature, see its legend, change the clamp, and reopening the saved URL gives the
// same view; Orientation gets the cyclic map.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket U5).
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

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

const colourBy = (page: Page) => page.getByLabel('Colour by');

test('every feature is listed; choosing one shows its legend; the clamp and the feature survive a reload', async ({ page }) => {
  const errors = await openFixture(page);
  const options = await colourBy(page).locator('optgroup[label="Features"] option').allTextContents();
  expect(options).toHaveLength(19);
  expect(options).toContain('Solidity');
  expect(options).toContain('Area (px²)');
  expect(options).toContain('Orientation (°)');

  await colourBy(page).selectOption('feature:Solidity');
  const legend = page.getByTestId('feature-legend');
  await expect(legend).toHaveAttribute('data-state', 'ready');
  await expect(legend).toContainText('Solidity');
  await expect(page.getByTestId('colour-bar')).toBeVisible();
  await expect(page.getByTestId('missing-count')).toContainText('missing (0 shapes)');
  // Recolouring while the first draw runs must wait for it, not fail (it once left every point one colour).
  await page.waitForTimeout(500);
  await expect(page.getByRole('status')).not.toContainText('Drawing failed');
  const clampedDefault = await page.getByTestId('clamp-values').textContent();
  await expect(page.locator('.scatter')).toHaveAttribute('aria-label', /coloured by Solidity/);

  await page.getByLabel('Low percentile').fill('10');
  await page.getByLabel('Low percentile').dispatchEvent('change');
  await expect(page.getByTestId('clamp-values')).not.toHaveText(clampedDefault!);
  const clamped = await page.getByTestId('clamp-values').textContent();
  await expect.poll(() => page.evaluate<string>('location.hash')).toContain('colour=feature:Solidity');
  await expect.poll(() => page.evaluate<string>('location.hash')).toContain('clamp=10,99');
  const saved = await page.evaluate<string>('location.hash');

  // A fresh page at the saved URL, the same bundle: the same feature, clamp and legend.
  await page.goto('about:blank');
  await openFixture(page, `/${saved}`);
  await expect(colourBy(page)).toHaveValue('feature:Solidity');
  await expect(page.getByTestId('feature-legend')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('clamp-values')).toHaveText(clamped!);
  await expect(page.getByLabel('Low percentile')).toHaveValue('10');
  expect(await page.evaluate<string>('location.hash')).toBe(saved);
  expect(errors).toEqual([]);
});

test('Orientation gets the cyclic map: both ends are the same colour, and no clamp', async ({ page }) => {
  const errors = await openFixture(page);
  await colourBy(page).selectOption('feature:Orientation');
  await expect(page.getByTestId('feature-legend')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('cyclic-note')).toContainText('-90° and 90° are the same direction');
  await expect(page.getByLabel('Low percentile')).toHaveCount(0);
  // The bar's gradient starts and ends on the same colour.
  const background = await page.getByTestId('colour-bar').evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).backgroundImage);
  const colours = background.match(/rgb\([^)]*\)/g)!;
  expect(colours.length).toBeGreaterThan(10);
  expect(colours[0]).toBe(colours[colours.length - 1]);
  await page.waitForTimeout(500);
  await expect(page.getByRole('status')).not.toContainText('Drawing failed');
  expect(errors).toEqual([]);
});
