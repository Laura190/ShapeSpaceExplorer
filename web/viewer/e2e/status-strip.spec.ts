// R2: the status strip and the capability notice, on the committed fixture bundle (web/fixtures/exp1-subset).
// The strip says what the viewer is doing, the frame rate, "slow rendering" when frames are slow for a
// second or more, and long tasks where the browser reports them (Chromium). The capability check's notice
// appears when WebGL cannot start.
// None of these needs the plot drawn, so none skips without WebGL2.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-24 (ticket R2).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { productionPackages, type Lockfile } from '../scripts/third-party-notices';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');
const LOADED = '132 shapes in 12 stacks, 18 tracks';

async function openFixture(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status')).toContainText(LOADED);
  return errors;
}

test('the strip says Idle, gives a frame rate, and describes the device in its tooltip', async ({ page }) => {
  const errors = await openFixture(page);
  const strip = page.getByTestId('status-strip');
  await expect(strip.getByTestId('activity')).toHaveText('Idle');
  await expect(strip.getByTestId('fps')).toHaveText(/^\d+ fps$/);
  await expect(strip).toHaveAttribute('title', /cores|cores not reported/);
  await expect(strip.getByTestId('slow-rendering')).toHaveText('');
  expect(errors).toEqual([]);
});

test('the strip names a job while it runs: the Space Slicer averaging its strips', async ({ page }) => {
  const errors = await openFixture(page);
  // The job is short on the fixture, so record every text the activity shows rather than catch one.
  await page.evaluate(`(() => {
    const el = document.querySelector('[data-testid="activity"]');
    window.__sseSeen = [el.textContent];
    new MutationObserver(() => window.__sseSeen.push(el.textContent)).observe(el, { characterData: true, childList: true, subtree: true });
  })()`);
  await page.getByRole('tab', { name: 'Space Slicer' }).click();
  await expect(page.getByTestId('strip-status')).toContainText(/Strips averaged in/);
  const seen = await page.evaluate<string[]>('window.__sseSeen');
  expect(seen).toContain('Computing: Averaging the strips');
  await expect(page.getByTestId('activity')).toHaveText('Idle');
  expect(errors).toEqual([]);
});

test('slow frames for a second or more show "slow rendering", which clears when they end', async ({ page }) => {
  await openFixture(page);
  const slow = page.getByTestId('slow-rendering');
  // Every frame busy for 80 ms, for 3 s: about 12 frames a second.
  await page.evaluate(`(() => {
    const until = performance.now() + 3000;
    const busy = () => {
      const end = performance.now() + 80;
      while (performance.now() < end) {}
      if (performance.now() < until) requestAnimationFrame(busy);
    };
    requestAnimationFrame(busy);
  })()`);
  await expect(slow).toHaveText('slow rendering', { timeout: 5000 });
  await expect(page.getByTestId('fps')).toHaveText(/^([1-9]|1\d|20) fps$/);
  await expect(slow).toHaveText('', { timeout: 6000 });
});

test('a long task is reported where the browser supports it (Chromium)', async ({ page }) => {
  await openFixture(page);
  const supported = await page.evaluate<boolean>("(PerformanceObserver.supportedEntryTypes || []).includes('longtask')");
  test.skip(!supported, 'this browser does not report long tasks');
  await page.evaluate('(() => { const end = performance.now() + 300; while (performance.now() < end) {} })()');
  await expect(page.getByTestId('long-tasks')).toHaveText(/^\d+ long tasks? in the last 10 s, longest \d+ ms$/);
});

test('without WebGL the header says the plot cannot be drawn', async ({ page }) => {
  await page.addInitScript(`(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(String(type)) ? null : original.call(this, type, ...rest);
    };
  })()`);
  await page.goto('/');
  await expect(page.getByTestId('capability-notice')).toContainText('could not start WebGL, so the plot cannot be drawn');
  await expect(page.getByTestId('status-strip')).toHaveAttribute('title', /WebGL: could not start/);
});

// P5 (A, week 9): the build line names the version and commit, and links the third-party notices the
// build writes, with an entry for every package installed for production. Added 2026-12-26 by Claude
// (Opus 5.5, claude-opus-5-5), working as A.
test('the strip gives the version and commit, and links notices naming every production package', async ({ page, request }) => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
  const lock = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package-lock.json'), 'utf8')) as Lockfile;
  await page.goto('/');
  const build = page.getByTestId('build');
  await expect(build).toHaveText(new RegExp(`^Viewer ${pkg.version.replace(/\./g, '\\.')} \\(commit ([0-9a-f]{12}|unknown)\\) · Licences$`));
  const href = await build.getByRole('link', { name: 'Licences' }).getAttribute('href');
  const response = await request.get(new URL(href ?? '', page.url()).toString());
  expect(response.status()).toBe(200);
  const notices = await response.text();
  for (const p of productionPackages(lock)) expect(notices, p.name).toContain(`${p.name} ${p.version} (${p.licence})`);
});
