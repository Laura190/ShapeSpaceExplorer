// U4: the Track Viewer on the committed fixture bundle (web/fixtures/exp1-subset: 18 whole tracks). Choose
// a track by stack and cell, step with the keys and the buttons, play to the end, keep it in the URL.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-24 (ticket U4).
// Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25: "Open its track" from the
// Explorer, by a click on one WebGL point (the camera centred on an isolated point, from the URL hash).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { checkWebGL2 } from './webgl';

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

/** The fixture's most isolated point (in the scatter's normalised coordinates), and its track and frame. */
function isolatedShape() {
  const manifest = JSON.parse(readFileSync(join(FIXTURE, 'manifest.json'), 'utf8')) as { counts: { shapes: number }; layers: { points: { score_dims: number } } };
  const n = manifest.counts.shapes;
  const dims = manifest.layers.points.score_dims;
  const read = (name: string) => readFileSync(join(FIXTURE, 'points', name));
  const raw = read('score.f64');
  const score = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8);
  // As `normalisePositions` (src/data/bundle.ts, not imported: it brings DOM types into the e2e build):
  // the bounding box of dimensions 1 and 2 mapped to [-1, 1] on its longer side, centred.
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    [x0, x1] = [Math.min(x0, score[i * dims]), Math.max(x1, score[i * dims])];
    [y0, y1] = [Math.min(y0, score[i * dims + 1]), Math.max(y1, score[i * dims + 1])];
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2;
  const x = Array.from({ length: n }, (_, i) => (score[i * dims] - (x0 + x1) / 2) / half);
  const y = Array.from({ length: n }, (_, i) => (score[i * dims + 1] - (y0 + y1) / 2) / half);
  let best = { shape: -1, gap: 0 };
  for (let i = 0; i < n; i++) {
    let gap = Infinity;
    for (let j = 0; j < n; j++) if (j !== i) gap = Math.min(gap, Math.hypot(x[i] - x[j], y[i] - y[j]));
    if (gap > best.gap) best = { shape: i, gap };
  }
  const tracks = (JSON.parse(readFileSync(join(FIXTURE, 'tracks', 'index.json'), 'utf8')) as { tracks: { id: number; stack: number; cells: number[]; first_shape: number; n_frames: number }[] }).tracks;
  const record = tracks.find((r) => best.shape >= r.first_shape && best.shape < r.first_shape + r.n_frames)!;
  return { ...best, x: x[best.shape], y: y[best.shape], record, frame: best.shape - record.first_shape };
}

test('"Open its track": one point clicked in the Explorer opens its track at its frame', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText('18 tracks');
  test.skip(!(await checkWebGL2(page)), 'no WebGL2 in this browser here (CI fails instead: e2e/webgl.ts)');

  // The camera centred on the most isolated point, zoomed so that its nearest neighbour is a quarter of
  // the view away: a click at the canvas's centre can pick only that point. `cam` is bound to the
  // dataset, so it goes in a hash that names it (as the page writes it), and the folder is opened again.
  const target = isolatedShape();
  const zoom = 0.5 / target.gap;
  const hash = await page.evaluate<string>('location.hash');
  const key = /[#&]b=([^&]+)/.exec(hash)![1];
  await page.goto('about:blank'); // a new document: a goto that changes only the hash would not reload
  await page.goto(`/#v=1&b=${key}&cam=${target.x},${target.y},${zoom}`);
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 15_000 });
  const box = (await page.locator('.scatter canvas').boundingBox())!;
  // The mouse goes to the centre first, then clicks there without moving. Clicking straight from the
  // page's corner failed 1 run in 20 under load: the move was taken as a pan (the camera's centre was
  // off by the corner-to-centre distance, its zoom unchanged; week-8 log, U4).
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(cx, cy);
  await page.mouse.click(cx, cy);
  const status = page.getByTestId('selection-status');
  await expect(status).toContainText(/\b1 selected/);
  // The camera was not moved: it is still centred on the point (the page writes it to the hash, rounded).
  const centre = async () => (/cam=([-\d.]+),([-\d.]+),/.exec(await page.evaluate<string>('location.hash')) ?? []).slice(1).map(Number);
  await expect.poll(async () => Math.max(...(await centre()).map((v, k) => Math.abs(v - [target.x, target.y][k])))).toBeLessThan(1e-3);

  const { record, frame } = target;
  const open = page.getByRole('button', { name: `Open its track (stack ${record.stack}, cell ${record.cells.join('+')}, frame ${frame + 1})` });
  await open.click();
  await expect(page.getByRole('tab', { name: 'Track Viewer' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'Stack' })).toHaveValue(String(record.stack));
  await expect(page.getByRole('combobox', { name: 'Cell' })).toHaveValue(String(record.id));
  await expect(page.getByTestId('frame-label')).toHaveText(`frame ${frame + 1} of ${record.n_frames}`);
  await expect(page.getByTestId('current-contour')).toHaveAttribute('data-frame', String(frame));
  await expect(page).toHaveURL(new RegExp(`trk=${record.id},${frame}`));
  expect(errors).toEqual([]);
});
