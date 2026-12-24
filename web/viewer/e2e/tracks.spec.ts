// U4: the Track Viewer on the committed fixture bundle (web/fixtures/exp1-subset: 18 whole tracks). Choose
// a track by stack and cell, step with the keys and the buttons, play to the end, keep it in the URL.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

async function openTracks(page: Page) {
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText('18 tracks');
  await page.getByRole('tab', { name: 'Track Viewer' }).click();
}

test('choose a track by stack and cell, step with the keys, play to the end', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openTracks(page);
  const label = page.getByTestId('frame-label');

  // The first track (stack 1, entry 2, 10 frames), its path and contours drawn.
  await expect(label).toHaveText('frame 1 of 10');
  await expect(page.getByTestId('track-path')).toHaveAttribute('d', /^M.*L/);
  await expect(page.getByTestId('current-contour')).toHaveAttribute('data-frame', '0');

  // Stack 28 has three tracks; the merged cell 6+7 is entry 50, with 11 frames.
  await page.getByRole('combobox', { name: 'Stack' }).selectOption('28');
  const cell = page.getByRole('combobox', { name: 'Cell' });
  await expect(cell.locator('option')).toHaveText(['1 (entry 47, 7 frames)', '3 (entry 48, 5 frames)', '6+7 (entry 50, 11 frames)']);
  await cell.selectOption({ label: '6+7 (entry 50, 11 frames)' });
  await expect(label).toHaveText('frame 1 of 11');
  await expect(page).toHaveURL(/trk=49,0/);

  // The arrow keys, from anywhere in the tab (not in a list).
  await page.getByTestId('track-contours').click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(label).toHaveText('frame 3 of 11');
  await expect(page.getByTestId('current-contour')).toHaveAttribute('data-frame', '2');
  await page.keyboard.press('ArrowLeft');
  await expect(label).toHaveText('frame 2 of 11');
  await expect(page).toHaveURL(/trk=49,1/);

  // The buttons and the slider.
  await page.getByRole('button', { name: 'Next frame' }).click();
  await expect(label).toHaveText('frame 3 of 11');
  await page.getByRole('slider', { name: 'Frame' }).fill('10');
  await expect(label).toHaveText('frame 10 of 11');

  // Play runs to the last frame and stops there.
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(label).toHaveText('frame 11 of 11', { timeout: 5_000 });
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next frame' })).toBeDisabled();

  // The track and frame survive a reload (the folder is opened again; `trk` is in the hash).
  await page.reload();
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByTestId('frame-label')).toHaveText('frame 11 of 11');
  await expect(page.getByRole('combobox', { name: 'Stack' })).toHaveValue('28');

  expect(errors).toEqual([]);
});
