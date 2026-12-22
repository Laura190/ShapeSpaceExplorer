// L1 in real browsers: the check page opens a folder through `<input webkitdirectory>`, lists it,
// checks it against its manifest, reads one 4 MiB chunk lazily, and makes no network request.
//
// Playwright cannot drive the system folder picker or a drag from the desktop, so those two paths
// are unit-tested with fakes (src/data/local-folder.test.ts) and checked by hand.
//
// Set L1_FOLDER to a folder on disk (for example C's Experiment 3 bundle) to run the same check on
// it as well, and print its timings: used for the capability table in the L1 PR.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (ticket L1).
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const CHUNK_BYTES = 4 * 1024 * 1024;

/** The parts of the page's report the tests look at (see `PageReport` in src/check/check-folder.ts). */
interface Report {
  method: string;
  files: number;
  listMs: number;
  bundleRoot: string | null;
  manifest: { listed: number; missing: string[]; wrongSize: string[] } | null;
  read: { path: string; bytes: number; readMs: number; sha256Matches: boolean | null } | null;
  requestsWhileChecking: number;
  userAgent: string;
}

/**
 * Writes a small folder shaped like a bundle: a manifest with sizes and sha256, one points file and
 * three full outline chunks. Only enough to exercise L1; A's `make-test-bundle.mjs` writes a fully
 * valid bundle.
 *
 * @param dir - Where to write it; a new temporary folder by default.
 * @returns The folder.
 */
function writeTinyBundle(dir = mkdtempSync(join(tmpdir(), 'l1-bundle-'))): string {
  mkdirSync(dir, { recursive: true });
  const ref = (path: string, data: Buffer): { path: string; bytes: number; sha256: string } => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), data);
    return { path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  };
  const manifest = {
    format: 'sse-bundle',
    format_version: 1,
    layers: {
      points: { files: { score: ref('points/score.f64', randomBytes(3 * 1024 * 5 * 8)) } },
      shapes: {
        chunks: [0, 1, 2].map((id) => ({
          id,
          outlines: ref(`shapes/chunk-000${id}.f32`, randomBytes(CHUNK_BYTES)),
        })),
      },
    },
  };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

/**
 * Opens `folder` on the check page through the folder input, and returns the page's report and the
 * requests the browser made after the page had loaded.
 */
async function checkThroughInput(page: Page, folder: string): Promise<{ report: Report; requests: string[] }> {
  await page.goto('check-folder.html');
  await page.waitForLoadState('load');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.locator('#folder-input').setInputFiles(folder);
  await expect(page.locator('#status')).toHaveText('Done.', { timeout: 120_000 });
  const report = JSON.parse((await page.locator('#report').textContent()) ?? '') as Report;
  return { report, requests };
}

test.describe('folder check page', () => {
  let bundle: string;
  test.beforeAll(() => {
    bundle = writeTinyBundle();
  });
  test.afterAll(() => {
    rmSync(bundle, { recursive: true, force: true });
  });

  test('opens a bundle folder through the folder input, without network requests', async ({ page }) => {
    const { report, requests } = await checkThroughInput(page, bundle);

    expect(report.method).toBe('directory-input');
    expect(report.files).toBe(5);
    expect(report.manifest).toEqual({ listed: 4, missing: [], wrongSize: [] });
    expect(report.read).toMatchObject({ path: 'shapes/chunk-0000.f32', bytes: CHUNK_BYTES, sha256Matches: true });
    expect(requests).toEqual([]);
    expect(report.requestsWhileChecking).toBe(0);
  });

  test('finds a bundle one folder down, and the same folder can be chosen twice', async ({ page }) => {
    const parent = mkdtempSync(join(tmpdir(), 'l1-parent-'));
    try {
      writeTinyBundle(join(parent, 'exp3'));
      writeFileSync(join(parent, 'README.txt'), 'not part of the bundle');
      const { report } = await checkThroughInput(page, parent);
      expect(report.bundleRoot).toBe('exp3');
      expect(report.files).toBe(5);
      expect(report.manifest).toEqual({ listed: 4, missing: [], wrongSize: [] });
      expect(report.read).toMatchObject({ sha256Matches: true });

      await page.evaluate("document.querySelector('#status').textContent = ''"); // DOM types are not in the e2e tsconfig
      await page.locator('#folder-input').setInputFiles(parent);
      await expect(page.locator('#status')).toHaveText('Done.');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  test('offers the folder picker only where showDirectoryPicker exists', async ({ page, browserName }) => {
    await page.goto('check-folder.html');
    await expect(page.locator('#pick')).toHaveCount(browserName === 'chromium' ? 1 : 0);
    await expect(page.locator('#folder-input')).toHaveCount(1);
  });
});

test('checks the folder in L1_FOLDER and prints its timings', async ({ page, browserName }, testInfo) => {
  const folder = process.env.L1_FOLDER;
  test.skip(folder === undefined || folder === '', 'set L1_FOLDER to a folder to measure');
  test.setTimeout(300_000);

  const { report, requests } = await checkThroughInput(page, folder!);
  const line = {
    browser: browserName,
    version: page.context().browser()?.version(),
    files: report.files,
    listMs: Math.round(report.listMs),
    read: report.read?.path,
    readMs: report.read === null ? null : Math.round(report.read.readMs * 10) / 10,
    sha256Matches: report.read?.sha256Matches,
    manifest: report.manifest,
    requests: requests.length,
  };
  console.log(`L1 ${JSON.stringify(line)}`);
  await testInfo.attach('report', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

  expect(requests).toEqual([]);
  if (report.manifest !== null) {
    expect(report.manifest.missing).toEqual([]);
    expect(report.manifest.wrongSize).toEqual([]);
  }
  if (report.read?.sha256Matches !== null && report.read?.sha256Matches !== undefined) {
    expect(report.read.sha256Matches).toBe(true);
  }
});
