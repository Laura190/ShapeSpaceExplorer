// V1: open a bundle folder through the folder input and draw its points, in each browser.
// Bundles come from the shared generator (no real data in CI). The real Experiment 3 bundle is
// opened too when SSE_EXP3_BUNDLE names its folder (development machine only).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
// Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5), working as A (ticket E1): parent folder,
// reopening, and the folder picker button.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { makeTestBundle } from '../scripts/make-test-bundle.mjs';

let dir: string;
test.beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sse-e2e-'));
});
test.afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/**
 * Expects the points drawn, or, in a browser without WebGL2 (headless Firefox on some machines),
 * the viewer's own message saying so; the test is then annotated so a run shows what it covered.
 */
async function expectDrawnOrNoWebGL(page: Page, timeout = 10_000) {
  const status = page.getByRole('status');
  // A string, because the e2e tsconfig has no DOM types (it runs in Node).
  const webgl2 = Boolean(await page.evaluate("document.createElement('canvas').getContext('webgl2') !== null"));
  if (webgl2) {
    await expect(status).toContainText(/drawn in \d+ ms/, { timeout });
    await expect(page.locator('.scatter canvas')).toBeVisible();
  } else {
    test.info().annotations.push({ type: 'no WebGL2', description: 'drawing not tested in this browser here' });
    await expect(status).toContainText('could not start WebGL', { timeout });
  }
}

/** Loads the app, then records every request made from that point on, and page errors. */
async function openApp(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  return { errors, requests };
}

test('opens a bundle folder and draws its points, without any network request', async ({ page }) => {
  const folder = join(dir, 'test-50');
  await makeTestBundle(folder);
  const { errors, requests } = await openApp(page);

  await page.getByLabel('Open bundle folder').setInputFiles(folder);

  const status = page.getByRole('status');
  await expect(status).toContainText('50 shapes in 5 stacks');
  await expectDrawnOrNoWebGL(page);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('finds the bundle in a parent folder, and a second folder replaces the first (E1)', async ({ page }) => {
  await makeTestBundle(join(dir, 'parent', 'exp-a'), { points: 30, stacks: 3 });
  await makeTestBundle(join(dir, 'exp-b'), { points: 70, stacks: 7 });
  const { errors, requests } = await openApp(page);
  const input = page.getByLabel('Open bundle folder');
  const status = page.getByRole('status');

  await input.setInputFiles(join(dir, 'parent'));
  await expect(status).toContainText('30 shapes in 3 stacks');
  await input.setInputFiles(join(dir, 'exp-b'));
  await expect(status).toContainText('70 shapes in 7 stacks');
  await expectDrawnOrNoWebGL(page);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('offers the folder picker button only where showDirectoryPicker exists (E1)', async ({ page, browserName }) => {
  await openApp(page);
  // Chromium has showDirectoryPicker; Firefox and WebKit do not, and keep the folder input.
  await expect(page.getByRole('button', { name: 'Choose bundle folder…' })).toHaveCount(browserName === 'chromium' ? 1 : 0);
  await expect(page.getByLabel('Open bundle folder')).toBeVisible();
});

test('refuses a bundle in a newer format, saying why', async ({ page }) => {
  const folder = join(dir, 'v2');
  await makeTestBundle(folder, { broken: 'version' });
  await openApp(page);

  await page.getByLabel('Open bundle folder').setInputFiles(folder);

  await expect(page.getByRole('status')).toHaveText(/format version 2, but this viewer reads version 1/);
  await expect(page.locator('.scatter')).toHaveCount(0);
});

test('opens the real Experiment 3 bundle', async ({ page }) => {
  const exp3 = process.env.SSE_EXP3_BUNDLE;
  test.skip(!exp3, 'set SSE_EXP3_BUNDLE to the Experiment 3 bundle folder (development machine only)');
  test.setTimeout(120_000);
  const { errors, requests } = await openApp(page);

  await page.getByLabel('Open bundle folder').setInputFiles(exp3!);

  const status = page.getByRole('status');
  await expect(status).toContainText('37,818 shapes in 112 stacks', { timeout: 60_000 });
  await expectDrawnOrNoWebGL(page, 60_000);
  console.log(`Experiment 3 (${test.info().project.name}): ${await status.textContent()}`);
  await page.screenshot({ path: test.info().outputPath('exp3.png') });
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
