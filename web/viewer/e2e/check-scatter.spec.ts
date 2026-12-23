// The drawing check page (X0 decision 2): open a bundle through the folder input, run a short test,
// and get the Results to copy box, in each browser. Bundles come from the shared generator.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (week 4).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { makeTestBundle } from '../scripts/make-test-bundle.mjs';

let dir: string;
test.beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sse-e2e-'));
});
test.afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

test('runs the pan test on request and reports frame rate and graphics, with no requests', async ({ page }) => {
  const folder = join(dir, 'test-200');
  await makeTestBundle(folder, { points: 200, stacks: 4 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/check-scatter.html?seconds=1');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  const start = page.getByRole('button', { name: 'Start the 1-second test' });
  await expect(start).toBeDisabled();
  await page.getByLabel('Folder upload button').setInputFiles(folder);

  const webgl2 = Boolean(await page.evaluate("document.createElement('canvas').getContext('webgl2') !== null"));
  const box = page.locator('#report');
  if (!webgl2) {
    // No plot to pan: the box still comes back, saying why.
    test.info().annotations.push({ type: 'no WebGL2', description: 'pan test not run in this browser here' });
    await expect(box).toContainText('Drawing error:', { timeout: 10_000 });
  } else {
    await expect(start).toBeEnabled({ timeout: 10_000 });
    // Nothing runs until the button is clicked.
    await expect(box).toHaveCount(0);
    await start.click();
    await expect(box).toContainText(/Median frame rate: [\d.]+ fps/, { timeout: 10_000 });
    await expect(box).toContainText(/Slowest 5% of frames: [\d.]+ fps/);
    await expect(box).toContainText(/Time to draw: \d+ ms/);
    await expect(box).toContainText(/Acceleration: (hardware|SOFTWARE|unknown)/);
    await expect(box).toContainText('(200 shapes)');
    await expect(start).toBeEnabled();
  }
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('offers the folder picker button only where showDirectoryPicker exists', async ({ page, browserName }) => {
  await page.goto('/check-scatter.html');
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toHaveCount(browserName === 'chromium' ? 1 : 0);
});
