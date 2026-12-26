// R2, WebGL context loss: the Explorer's scatter loses its WebGL context (forced with the
// WEBGL_lose_context extension) and comes back without a reload, with the same points, colours, camera
// and selection.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket R2).
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkWebGL2 } from './webgl';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');
const LOADED = '132 shapes in 12 stacks, 18 tracks';

/**
 * Before the page's scripts run: record every WebGL context created, so the test can lose them.
 * regl-scatterplot draws on its own offscreen canvas, not on the one in the page.
 */
const RECORD_CONTEXTS = `
  window.__sseGl = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (context !== null && String(type).startsWith('webgl') && !window.__sseGl.includes(context)) window.__sseGl.push(context);
    return context;
  };
`;

/**
 * Strongly coloured pixels in a screenshot of the scatter's canvas (the points drawn): how many, and
 * their mean position in pixels (which moves if the camera does). A 4-pixel border
 * is left out: when the canvas sits at a fractional position, the element screenshot's last row lies
 * outside the canvas and can come out black (seen in WebKit after the redraw; not in a page screenshot).
 */
async function inkedPixels(page: Page): Promise<{ n: number; x: number; y: number }> {
  const png = (await page.locator('.scatter canvas').screenshot()).toString('base64');
  return page.evaluate<{ n: number; x: number; y: number }>(`(async () => {
    const img = new Image();
    img.src = 'data:image/png;base64,${png}';
    await img.decode();
    const g = new OffscreenCanvas(img.width, img.height).getContext('2d');
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(4, 4, img.width - 8, img.height - 8);
    const w = img.width - 8;
    let n = 0, x = 0, y = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.min(data[i], data[i + 1], data[i + 2]) >= 128) continue;
      n++;
      x += (i / 4) % w;
      y += Math.floor(i / 4 / w);
    }
    return { n, x: x / n, y: y / n };
  })()`);
}

/**
 * Loses every live WebGL context with WEBGL_lose_context, and restores them after `afterMs` if
 * `restore`. Returns how many it lost.
 */
async function loseContexts(page: Page, restore: boolean, afterMs = 100): Promise<number> {
  return page.evaluate<number>(`(() => {
    const live = window.__sseGl.filter((gl) => !gl.isContextLost());
    for (const gl of live) {
      const ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
      if (${restore}) setTimeout(() => ext.restoreContext(), ${afterMs});
    }
    return live.length;
  })()`);
}

async function openFixture(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // No WebGL2 here: skipped locally, a failure in CI (e2e/webgl.ts). Checked on the blank page, before contexts are recorded.
  test.skip(!(await checkWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
  await page.addInitScript(RECORD_CONTEXTS);
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status')).toContainText(LOADED);
  await expect(page.getByRole('status')).toContainText('drawn in');
  return errors;
}

test('a lost WebGL context is restored without a reload: same points, colouring and camera', async ({ page }) => {
  const errors = await openFixture(page);
  await page.getByLabel('Colour by').selectOption('feature:Solidity');
  await expect(page.getByTestId('feature-legend')).toHaveAttribute('data-state', 'ready');
  // Zoom in, so a camera reset would show.
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.45);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => page.evaluate<string>('location.hash')).toMatch(/cam=/);
  await page.waitForTimeout(300);
  const before = await inkedPixels(page);
  expect(before.n).toBeGreaterThan(200);
  const navigations: string[] = [];
  page.on('framenavigated', (f) => navigations.push(f.url()));

  expect(await loseContexts(page, true)).toBeGreaterThan(0);
  await expect(page.getByRole('status')).toContainText(/graphics.*lost/i);
  await expect(page.getByRole('status')).toContainText(/redrawn in \d+ ms after the graphics context was lost/, { timeout: 10_000 });
  await page.waitForTimeout(300);
  const after = await inkedPixels(page);
  expect(Math.abs(after.n - before.n)).toBeLessThan(before.n * 0.02);
  expect(Math.abs(after.x - before.x)).toBeLessThan(3);
  expect(Math.abs(after.y - before.y)).toBeLessThan(3);
  // Still the same page, the same bundle and the same colour choice.
  expect(navigations).toEqual([]);
  await expect(page.getByLabel('Colour by')).toHaveValue('feature:Solidity');
  await expect(page.locator('.scatter')).toHaveAttribute('aria-label', /coloured by Solidity/);
  expect(errors).toEqual([]);

  // The restored plot is a working plot: a second loss is recovered too.
  expect(await loseContexts(page, true)).toBeGreaterThan(0);
  await expect(page.getByRole('status')).toContainText(/graphics.*lost/i);
  await expect(page.getByRole('status')).toContainText(/redrawn in \d+ ms after the graphics context was lost/, { timeout: 10_000 });
  expect(errors).toEqual([]);
});

test('if the browser never restores the context, the plot is rebuilt on a new canvas', async ({ page }) => {
  const errors = await openFixture(page);
  const before = await inkedPixels(page);
  expect(await loseContexts(page, false)).toBeGreaterThan(0);
  await expect(page.getByRole('status')).toContainText(/graphics.*lost/i);
  await expect(page.getByRole('status')).toContainText(/redrawn in \d+ ms after the graphics context was lost/, { timeout: 10_000 });
  await page.waitForTimeout(300);
  const after = await inkedPixels(page);
  expect(Math.abs(after.n - before.n)).toBeLessThan(before.n * 0.02);
  expect(Math.abs(after.x - before.x)).toBeLessThan(3);
  expect(Math.abs(after.y - before.y)).toBeLessThan(3);
  expect(errors).toEqual([]);
});
