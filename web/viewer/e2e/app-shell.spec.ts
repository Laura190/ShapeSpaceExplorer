// U1, the app shell, on the committed fixture bundle (web/fixtures/exp1-subset: 132 shapes, 12 stacks,
// 18 tracks). Also closes #65 (F6's follow-up): the fixture opens in every browser, with no request
// for bundle data.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23 (ticket U1).
// Updated 2026-12-23 by Claude (Opus 5.5, claude-opus-5-5) as B: the lasso is paced (`lasso()`), as regl-scatterplot drops points closer than 10 ms.
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkWebGL2 } from './webgl';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');
const LOADED = '132 shapes in 12 stacks, 18 tracks';

/** Loads the app at `path`, then records every request made from that point on, and page errors. */
async function openApp(page: Page, path = '/') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  const requests: string[] = [];
  // The app's own built code (the engine's worker script, fetched when a bundle with outlines opens and
  // the shared pool starts) is not bundle data. *Added 2026-12-24 by Claude (Opus 5.5,
  // claude-opus-5-5) as B, for A's store/engine.ts.*
  page.on('request', (r) => {
    if (!/\/assets\/[^/]+\.js$/.test(new URL(r.url()).pathname)) requests.push(r.url());
  });
  return { errors, requests };
}

async function openFixture(page: Page) {
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status')).toContainText(LOADED);
}

/** Strings, because the e2e tsconfig has no DOM types (it runs in Node). */
const hasWebGL2 = (page: Page) => checkWebGL2(page);

const tab = (page: Page, name: string) => page.getByRole('tab', { name });

/**
 * Shift-drags a lasso round almost the whole box, paced like a hand.
 *
 * regl-scatterplot keeps at most one lasso point per `lassoMinDelay` (10 ms) and drops the moves in
 * between. Unpaced, Playwright's moves can all land inside a few windows, leaving a lasso of one or two
 * points that selects nothing: the intermittent WebKit failure A found on master (runs 51446399411 and
 * 51448578210). So each move waits 25 ms, and every corner is kept. *Fixed 2026-12-23 by Claude (Opus 5.5,
 * claude-opus-5-5) as B.*
 */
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

test('opens the committed fixture bundle, with no request for bundle data (#65)', async ({ page }) => {
  const { errors, requests } = await openApp(page);
  await openFixture(page);
  if (await hasWebGL2(page)) await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  else test.info().annotations.push({ type: 'no WebGL2', description: 'drawing not tested in this browser here' });
  // replaceState writes the hash; that is not a request.
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('tabs, and reopening the bundle with the saved URL restores the view', async ({ page }) => {
  await openApp(page);
  await openFixture(page);
  await expect(tab(page, 'Explorer')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'Space Slicer').click();
  await expect(tab(page, 'Space Slicer')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Space Slicer' })).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: 'Explorer' })).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash).toMatch(/^#v=1&b=[0-9a-f]{8}&tab=slicer/);
  const saved = page.url();
  // No data and no names in the URL.
  expect(saved).not.toMatch(/exp1|subset|experiment|Kif|Control/i);

  // A new visit with the saved URL: the folder is opened again, and the view comes back.
  const { errors } = await openApp(page, saved);
  await openFixture(page);
  await expect(tab(page, 'Space Slicer')).toHaveAttribute('aria-selected', 'true');
  expect(new URL(page.url()).hash).toBe(new URL(saved).hash);
  await expect(page.getByRole('note')).toHaveCount(0);

  // Arrow keys move between tabs.
  await tab(page, 'Space Slicer').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Track Viewer')).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('ignores a link made for another dataset, with a note', async ({ page }) => {
  await openApp(page, '/#v=1&b=00000000&tab=slicer');
  await openFixture(page);
  await expect(page.getByRole('note')).toContainText('different dataset');
  await expect(tab(page, 'Explorer')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => new URL(page.url()).hash).toMatch(/^#v=1&b=[0-9a-f]{8}&tab=explorer$/);
  expect(new URL(page.url()).hash).not.toContain('00000000');
});

test('switching tabs keeps the selection, and the scatter is drawn again at full size', async ({ page }) => {
  await openApp(page);
  await openFixture(page);
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
  const canvas = page.locator('.scatter canvas');
  const box = (await canvas.boundingBox())!;
  const size = () => canvas.evaluate((c) => [(c as unknown as { width: number }).width, (c as unknown as { height: number }).height]);
  const before = await size();

  // Shift-drag draws a lasso round almost the whole plot.
  await lasso(page, box);
  const status = page.getByTestId('selection-status');
  await expect(status).toContainText(/\d+ selected/);
  const selected = await status.textContent();
  await page.mouse.move(box.x + box.width + 50, box.y - 20); // no hover highlight in the pictures
  const drawn = await canvas.screenshot();

  await tab(page, 'Space Slicer').click();
  await expect(status).toHaveText(selected!);
  await tab(page, 'Explorer').click();
  await expect(status).toHaveText(selected!);
  // Hidden, the box was 0 × 0; the canvas kept its size, and is drawn at that size again.
  await expect.poll(size).toEqual(before);
  expect(before[0]).toBeGreaterThan(1);
  // And the same picture: the points and the selection drawn again, not a blank or stale buffer.
  await expect.poll(async () => (await canvas.screenshot()).equals(drawn)).toBe(true);
});

// A's review of 67e5a74: with #tab=slicer the Explorer is created hidden, so its first size is the 1 × 1
// fallback; only the ResizeObserver on the first show gives it a real one.
test('a scatter created in a hidden tab is drawn at full size the first time it is shown', async ({ page }) => {
  await openApp(page, '/#tab=slicer');
  await openFixture(page);
  await expect(tab(page, 'Space Slicer')).toHaveAttribute('aria-selected', 'true');
  test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  await tab(page, 'Explorer').click();
  const canvas = page.locator('.scatter canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const ratio = await page.evaluate<number>('devicePixelRatio');
  const size = () => canvas.evaluate((c) => [(c as unknown as { width: number }).width, (c as unknown as { height: number }).height]);
  // regl-scatterplot sizes the drawing buffer to the box times the pixel ratio, from its own measurement.
  // Within 1 px: Firefox lays out in fractions of a pixel, and the library's reading and Playwright's can
  // fall either side of a whole pixel (519 against floor(518.98) = 518 under Xvfb; B, week 9, R4). A
  // hidden-tab 1 × 1 buffer, the bug this test is for, is hundreds of pixels off.
  const near = ([w, h]: number[]) => Math.abs(w - Math.floor(box.width) * ratio) <= ratio && Math.abs(h - Math.floor(box.height) * ratio) <= ratio;
  await expect.poll(async () => near(await size())).toBe(true);
  // The first picture equals the one after another round trip: drawn fully the first time.
  await page.mouse.move(0, 0);
  const first = await canvas.screenshot();
  await tab(page, 'Space Slicer').click();
  await tab(page, 'Explorer').click();
  await expect.poll(async () => (await canvas.screenshot()).equals(first)).toBe(true);
  expect(first.length).toBeGreaterThan(5_000); // not a blank white canvas (a few hundred bytes as PNG)
});

test('runs in a secure context, as the dataset key and recent folders need', async ({ page, browserName }) => {
  await openApp(page);
  const env = await page.evaluate<Record<string, boolean>>(
    "({ secure: isSecureContext, subtle: !!globalThis.crypto?.subtle, idb: !!globalThis.indexedDB, picker: 'showDirectoryPicker' in window })",
  );
  expect(env).toEqual({ secure: true, subtle: true, idb: true, picker: browserName === 'chromium' });
});

// B's finding 3 on #48 (added 2026-12-24 by Claude, Opus 5.5, claude-opus-5-5, as A): a drop of single
// files says so beside the loaded bundle's status, not in its place, and can be dismissed.
test('a drop of single files leaves the loaded bundle\'s status line, and the message can be dismissed', async ({ page }) => {
  await openApp(page);
  await openFixture(page);
  // A string, as the e2e tsconfig has no DOM types.
  await page.evaluate(`(() => {
    const data = new DataTransfer();
    data.items.add(new File(['not a bundle'], 'notes.txt', { type: 'text/plain' }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  })()`);
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Drop a folder, not single files');
  await expect(page.getByRole('status').first()).toContainText(LOADED);
  await alert.getByRole('button', { name: 'Dismiss' }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole('status').first()).toContainText(LOADED);
});
