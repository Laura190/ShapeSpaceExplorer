// U6: the group editor and legend, on the committed fixture bundle (web/fixtures/exp1-subset:
// siKif1C stacks 1-45, 74 shapes; siControl stacks 46-88, 58 shapes).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U6).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

async function openFixture(page: Page) {
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText('132 shapes');
}

test('edits, applies, saves, forgets, exports and imports groups; the legend follows', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await openFixture(page);

  // Coloured by group from the start (the bundle has groups), with MATLAB's legend.
  const legend = page.getByRole('list', { name: 'Group colours' });
  await expect(legend).toContainText('siKif1C (74 shapes)');
  await expect(legend).toContainText('siControl (58 shapes)');
  await expect(legend).not.toContainText('no group');

  await page.getByRole('button', { name: 'Edit groups…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Groups' });
  await expect(dialog).toContainText("From the bundle's groups.json");
  await expect(dialog.getByLabel('Group 1 stacks')).toHaveValue('1-45');
  await expect(dialog.getByLabel('Group 2 stacks')).toHaveValue('46-88');

  // A clash is shown next to its field, and nothing can be applied.
  const second = dialog.getByLabel('Group 2 stacks');
  await second.fill('40-88');
  await expect(dialog).toContainText('Stack 40 is already in "siKif1C"');
  await expect(second).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled();

  // Fixed: applied, and the legend shows "no group" for stacks 61-88.
  await second.fill('46-60');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toContainText('Applied for this visit');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(legend).toContainText('no group');

  // Exported groups.json is what the converter reads.
  await page.getByRole('button', { name: 'Edit groups…' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Export groups.json' }).click()]);
  expect(download.suggestedFilename()).toBe('groups.json');
  const exported = await readFile((await download.path()), 'utf8');
  expect(JSON.parse(exported)).toEqual({ groups: [{ name: 'siKif1C', stacks: range(1, 45) }, { name: 'siControl', stacks: range(46, 60) }] });

  // Saved: a new visit to the same bundle opens with them.
  await dialog.getByRole('button', { name: 'Save in this browser' }).click();
  await expect(dialog).toContainText('Saved in this browser for this dataset');
  await page.reload();
  await openFixture(page);
  await expect(legend).toContainText('no group');
  await page.getByRole('button', { name: 'Edit groups…' }).click();
  await expect(dialog).toContainText('Saved in this browser.');
  await expect(dialog.getByLabel('Group 2 stacks')).toHaveValue('46-60');

  // Forgotten: back to the bundle's groups.
  await dialog.getByRole('button', { name: 'Forget saved groups' }).click();
  await expect(dialog.getByLabel('Group 2 stacks')).toHaveValue('46-88');
  await expect(legend).not.toContainText('no group');

  // Imported into the editor; nothing changes until applied.
  await dialog.getByLabel('Import groups.json').setInputFiles({
    name: 'mine.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"groups":[{"name":"A","stacks":[1,2,3]}]}'),
  });
  await expect(dialog.getByLabel('Group 1 name')).toHaveValue('A');
  await expect(dialog.getByLabel('Group 2 name')).toHaveCount(0);
  await expect(legend).toContainText('siControl');
  expect(errors).toEqual([]);
});

function range(lo: number, hi: number): number[] {
  return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
}
