// R3, the error paths, each on a copy of the committed fixture (web/fixtures/exp1-subset) broken in the
// test, as C's contract test does: no broken bundle is committed.
// - a file that can no longer be read after the folder was opened (deleted, or its permission removed):
//   a feature column, the outline chunks, a tracks block. The message names the file and says to open
//   the folder again; the view stays usable and nothing is half drawn;
// - a newer and an older format_version, each named with the viewer's;
// - missing optional layers (tracks, features): disabled with the reason as the tooltip, not an error;
// - a damaged file caught by its sha256: a feature column and an outline chunk;
// - a conversion that did not finish (C's review): sse-convert's marker and no manifest.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (ticket R3).
import { chmod, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkWebGL2 } from './webgl';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');
const LOADED = '132 shapes in 12 stacks';
const OPEN_AGAIN = 'Open the bundle folder again';

let tmp: string;
/** This test's copy of the fixture. */
let dir: string;
test.beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'sse-r3-e2e-'));
  dir = join(tmp, 'exp1-subset');
  await cp(FIXTURE, dir, { recursive: true });
});
test.afterEach(async () => {
  await chmod(join(dir, 'features', 'Area.f32'), 0o644).catch(() => undefined);
  await rm(tmp, { recursive: true, force: true });
});

/** The parts of a manifest the tests change. */
interface EditableManifest {
  format_version: number;
  counts: Record<string, number>;
  layers: Record<string, unknown> & { points: { files: Record<string, unknown> } };
}

/** Rewrites the copy's manifest. */
async function editManifest(edit: (m: EditableManifest) => void): Promise<void> {
  const path = join(dir, 'manifest.json');
  const m = JSON.parse(await readFile(path, 'utf8')) as EditableManifest;
  edit(m);
  await writeFile(path, JSON.stringify(m, null, 2));
}

/** Flips one byte of a file of the copy, keeping its size. */
async function damage(path: string, at: number): Promise<void> {
  const bytes = await readFile(join(dir, path));
  bytes[at] ^= 0xff;
  await writeFile(join(dir, path), bytes);
}

/** Opens the copy; returns the page errors seen from then on. */
async function openCopy(page: Page, loaded: string | RegExp = LOADED): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(dir);
  await expect(page.getByRole('status')).toContainText(loaded);
  return errors;
}

const hasWebGL2 = (page: Page) => checkWebGL2(page);
const colourBy = (page: Page) => page.getByLabel('Colour by');

/** Shift-drags a lasso round almost the whole plot, paced (see app-shell.spec.ts). */
async function lassoAll(page: Page): Promise<void> {
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  const [x0, y0, x1, y1] = [box.x + 5, box.y + 5, box.x + box.width - 5, box.y + box.height - 5];
  let [x, y] = [x0, y0];
  await page.keyboard.down('Shift');
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [cx, cy] of [[x1, y0], [x1, y1], [x0, y1], [x0, y0 + 1]]) {
    for (let k = 1; k <= 6; k++) {
      await page.mouse.move(x + ((cx - x) * k) / 6, y + ((cy - y) * k) / 6);
      await page.waitForTimeout(25);
    }
    [x, y] = [cx, cy];
  }
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('selection-status')).toContainText(/\d+ selected/);
}

/** The view is still usable: another feature colours the points. */
async function stillUsable(page: Page): Promise<void> {
  await colourBy(page).selectOption('feature:Solidity');
  await expect(page.getByTestId('feature-legend')).toHaveAttribute('data-state', 'ready');
}

test.describe('a file that can no longer be read after the folder was opened', () => {
  test('a deleted feature column: named, with what to do; another feature still works', async ({ page }) => {
    const errors = await openCopy(page);
    await rm(join(dir, 'features', 'Area.f32'));
    await colourBy(page).selectOption('feature:Area');
    const legend = page.getByTestId('feature-legend');
    await expect(legend).toContainText('features/Area.f32 can no longer be read');
    await expect(legend).toContainText(OPEN_AGAIN);
    await stillUsable(page);
    expect(errors).toEqual([]);
  });

  test('a feature column whose permission was removed: the same message', async ({ page }) => {
    test.skip(process.platform === 'win32', 'chmod does not remove read permission on Windows');
    const errors = await openCopy(page);
    await chmod(join(dir, 'features', 'Area.f32'), 0o000);
    await colourBy(page).selectOption('feature:Area');
    await expect(page.getByTestId('feature-legend')).toContainText('features/Area.f32 can no longer be read');
    await stillUsable(page);
    expect(errors).toEqual([]);
  });

  test('deleted outline chunks: the average says which file, draws nothing, and the plot stays usable', async ({ page }) => {
    const errors = await openCopy(page);
    test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
    await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
    for (const k of [0, 1, 2]) await rm(join(dir, 'shapes', `chunk-000${k}.f32`));
    await lassoAll(page);
    const panel = page.getByTestId('average-panel');
    await expect(panel).toHaveAttribute('data-state', 'error');
    await expect(panel).toContainText(/shapes\/chunk-000\d\.f32 can no longer be read/);
    await expect(panel).toContainText(OPEN_AGAIN);
    await expect(panel.locator('svg')).toHaveCount(0);
    await stillUsable(page);
    expect(errors).toEqual([]);
  });

  test('a deleted tracks block: the Track Viewer says which file; the track picker stays', async ({ page }) => {
    const errors = await openCopy(page);
    await rm(join(dir, 'tracks', 'raw-0000.bin'));
    await page.getByRole('tab', { name: 'Track Viewer' }).click();
    const panel = page.getByRole('tabpanel', { name: 'Track Viewer' });
    await expect(panel).toContainText('tracks/raw-0000.bin can no longer be read');
    await expect(panel).toContainText(OPEN_AGAIN);
    await expect(page.getByTestId('current-contour')).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: 'Stack' })).toBeEnabled();
    expect(errors).toEqual([]);
  });
});

test.describe('wrong bundle version', () => {
  for (const [version, word] of [[2, 'newer'], [0, 'older']] as const) {
    test(`${word === 'older' ? 'an' : 'a'} ${word} format_version (${version}) is refused, naming both versions`, async ({ page }) => {
      await editManifest((m) => (m.format_version = version));
      const errors = await openCopy(page, `format version ${version}, but this viewer reads version 1`);
      await expect(page.getByRole('status')).toHaveClass(/error/);
      await expect(page.locator('.scatter')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

// C's review of #123: a run killed while writing leaves <out>.tmp with sse-convert's marker and no manifest.
test('a conversion that did not finish is named as one, with what to do', async ({ page }) => {
  await rm(join(dir, 'manifest.json'));
  await writeFile(join(dir, '.sse-convert-incomplete'), 'sse-convert is writing this folder\n');
  const errors = await openCopy(page, 'is a conversion that did not finish');
  await expect(page.getByRole('status')).toContainText('Run sse-convert again with the same output folder');
  await expect(page.getByRole('status')).toHaveClass(/error/);
  expect(errors).toEqual([]);
});

test.describe('missing optional layers', () => {
  test('no tracks: the Track Viewer tab is disabled with the reason as its tooltip, not an error', async ({ page }) => {
    await editManifest((m) => {
      delete m.layers.tracks;
      delete m.layers.points.files.track;
      delete m.layers.points.files.frame;
      delete m.counts.tracks;
    });
    await rm(join(dir, 'tracks'), { recursive: true });
    const errors = await openCopy(page);
    const tab = page.getByRole('tab', { name: 'Track Viewer' });
    await expect(tab).toBeDisabled();
    await expect(tab).toHaveAttribute('title', 'This bundle has no tracks layer');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('status')).not.toHaveClass(/error/);
    expect(errors).toEqual([]);
  });

  test('no features: the colour-by menu says so, disabled, with the reason as its tooltip', async ({ page }) => {
    await editManifest((m) => delete m.layers.features);
    await rm(join(dir, 'features'), { recursive: true });
    const errors = await openCopy(page);
    const none = colourBy(page).locator('option', { hasText: 'Features: none in this bundle' });
    await expect(none).toBeDisabled();
    await expect(none).toHaveAttribute('title', /no features layer/);
    await expect(colourBy(page).locator('optgroup[label="Features"]')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('a damaged file caught by its sha256', () => {
  test('a feature column: named as damaged; other features still work', async ({ page }) => {
    await damage('features/Area.f32', 10);
    const errors = await openCopy(page);
    await colourBy(page).selectOption('feature:Area');
    await expect(page.getByTestId('feature-legend')).toContainText('features/Area.f32 is damaged: its contents do not match the checksum');
    await stillUsable(page);
    expect(errors).toEqual([]);
  });

  test('an outline chunk: the average names it, and draws nothing', async ({ page }) => {
    // Damaged far from the first slot: the whole chunk is checked, whatever part of it is read.
    await damage('shapes/chunk-0001.f32', 200_000);
    const errors = await openCopy(page);
    test.skip(!(await hasWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');
    await expect(page.getByRole('status')).toContainText(/drawn in \d+ ms/);
    await lassoAll(page);
    const panel = page.getByTestId('average-panel');
    await expect(panel).toHaveAttribute('data-state', 'error');
    await expect(panel).toContainText('shapes/chunk-0001.f32 is damaged');
    await expect(panel.locator('svg')).toHaveCount(0);
    await stillUsable(page);
    expect(errors).toEqual([]);
  });
});
