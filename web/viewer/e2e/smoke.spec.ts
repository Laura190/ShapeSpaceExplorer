// Smoke test: the production build loads in each browser without errors (ticket F2).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21.
import { expect, test } from '@playwright/test';

test('the viewer page loads without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ShapeSpaceExplorer viewer');
  expect(errors).toEqual([]);
});
