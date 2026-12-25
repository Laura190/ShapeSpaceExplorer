// R5, accessibility basics, on the committed fixture bundle (web/fixtures/exp1-subset): the tabs by
// keyboard (the ARIA tabs pattern), the Track Viewer's arrow keys beside them, sliders and number boxes,
// the group editor's focus and Escape, the colour-blind-safe palette, and axe-core on each tab with no
// critical issue.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R5).
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const FIXTURE = join(import.meta.dirname, '..', '..', 'fixtures', 'exp1-subset');

async function openFixture(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByLabel('Open bundle folder').setInputFiles(FIXTURE);
  await expect(page.getByRole('status').first()).toContainText('18 tracks');
  return errors;
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name });

test('the tabs follow the ARIA tabs pattern: arrows, Home and End move and show', async ({ page }) => {
  const errors = await openFixture(page);
  await tab(page, 'Explorer').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Space Slicer')).toBeFocused();
  await expect(tab(page, 'Space Slicer')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-slicer')).toBeVisible();
  await page.keyboard.press('End');
  await expect(tab(page, 'Track Viewer')).toBeFocused();
  await expect(tab(page, 'Track Viewer')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight'); // wraps round
  await expect(tab(page, 'Explorer')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'Track Viewer')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(tab(page, 'Explorer')).toHaveAttribute('aria-selected', 'true');
  // Only the selected tab is in the Tab order.
  await expect(page.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the Track Viewer's arrow keys don't fight the tabs'", async ({ page }) => {
  const errors = await openFixture(page);
  await tab(page, 'Track Viewer').click();
  const label = page.getByTestId('frame-label');
  await expect(label).toHaveText('frame 1 of 10');
  // In the panel, the arrows step frames.
  await page.getByTestId('track-contours').click();
  await page.keyboard.press('ArrowRight');
  await expect(label).toHaveText('frame 2 of 10');
  // On the tab bar, they change tab and leave the frame alone.
  await tab(page, 'Track Viewer').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'Space Slicer')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Track Viewer')).toHaveAttribute('aria-selected', 'true');
  await expect(label).toHaveText('frame 2 of 10');
  // The frame slider takes the arrow keys itself, one frame each.
  await page.getByRole('slider', { name: 'Frame' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(label).toHaveText('frame 3 of 10');
  await page.keyboard.press('End');
  await expect(label).toHaveText('frame 10 of 10');
  // The lists change track by keyboard.
  await page.getByRole('combobox', { name: 'Stack' }).selectOption('28');
  await expect(label).toHaveText('frame 1 of 7');
  expect(errors).toEqual([]);
});

test('sliders and number boxes work from the keyboard', async ({ page }) => {
  const errors = await openFixture(page);
  await tab(page, 'Space Slicer').click();
  const xSlider = page.getByRole('slider', { name: /x slices \(slider\)/i });
  await xSlider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/xs=6/);
  const ySlices = page.getByRole('spinbutton', { name: /y slices/i });
  await ySlices.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/ys=6/);
  await ySlices.fill('3');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/ys=3/);
  expect(errors).toEqual([]);
});

test('the group editor: focus moves in, Escape closes it, focus comes back, and the palette can be Okabe-Ito', async ({ page }) => {
  const errors = await openFixture(page);
  // A selection first: Escape in the dialog must not clear it (regl-scatterplot deselects on Escape's keyup).
  const webgl2 = await page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null");
  if (webgl2) {
    await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 15_000 });
    await lassoAlmostAll(page);
    await expect(page.getByText(/\d+ selected/).first()).toBeVisible();
  }
  const selected = webgl2 ? await page.getByText(/\d+ selected/).first().textContent() : null;
  const edit = page.getByRole('button', { name: 'Edit groups…' });
  await edit.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Groups' });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate<boolean>("document.activeElement !== null && document.activeElement.closest('dialog') !== null")).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();
  if (webgl2) {
    await page.waitForTimeout(200);
    await expect(page.getByText(/\d+ selected/).first()).toHaveText(selected!);
  }

  // Colour by group; the legend names the palette; Okabe-Ito is chosen with the keyboard and kept in the URL.
  await page.getByRole('combobox', { name: 'Colour by' }).selectOption('group');
  const legend = page.locator('#panel-explorer ul.legend');
  if ((await legend.count()) === 0) test.skip(true, 'the fixture has no groups here');
  await expect(legend).toHaveAttribute('data-palette', 'matlab');
  await page.locator('#panel-explorer').getByRole('combobox', { name: 'Palette' }).selectOption('okabe-ito');
  await expect(legend).toHaveAttribute('data-palette', 'okabe-ito');
  await expect(legend).toHaveAttribute('aria-label', 'Group colours: Colour-blind safe (Okabe-Ito)');
  await expect(legend.locator('.swatch').first()).toHaveCSS('background-color', 'rgb(230, 159, 0)');
  await expect(page).toHaveURL(/pal=okabe-ito/);
  expect(errors).toEqual([]);
});

for (const name of ['Explorer', 'Space Slicer', 'Track Viewer']) {
  test(`axe-core finds no critical issue on the ${name} tab`, async ({ page }, info) => {
    const errors = await openFixture(page);
    await tab(page, name).click();
    if (name === 'Track Viewer') await expect(page.getByTestId('current-contour')).toBeVisible();
    if (name === 'Space Slicer') await expect(page.getByRole('status').first()).toBeVisible();
    await page.waitForTimeout(500); // let the panel settle
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const summary = results.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.help} at ${v.nodes.map((n) => n.html.slice(0, 120)).join(' ; ')}`);
    await info.attach(`axe-${name}.json`, { body: JSON.stringify(results.violations, null, 2), contentType: 'application/json' });
    console.log(`axe ${info.project.name} ${name}: ${summary.length === 0 ? 'no violations' : summary.join(' | ')}`);
    expect(results.violations.filter((v) => v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** axe-core's critical issues on the page as it is, with every issue in the log. */
async function criticalIssues(page: Page, what: string, project: string): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = results.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) at ${v.nodes.map((n) => n.html.slice(0, 120)).join(' ; ')}`);
  console.log(`axe ${project} ${what}: ${summary.length === 0 ? 'no violations' : summary.join(' | ')}`);
  return results.violations.filter((v) => v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test('axe-core finds no critical issue with the group editor open', async ({ page }, info) => {
  const errors = await openFixture(page);
  await page.getByRole('button', { name: 'Edit groups…' }).click();
  await expect(page.getByRole('dialog', { name: 'Groups' })).toBeVisible();
  expect(await criticalIssues(page, 'group editor', info.project.name)).toEqual([]);
  expect(errors).toEqual([]);
});

test("axe-core finds no critical issue with R1's cost dialog open", async ({ page }, info) => {
  await page.addInitScript('window.__SSE_LIMITS__ = { seconds: 0 }');
  const errors = await openFixture(page);
  test.skip(!(await page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null")), 'no WebGL2 in this browser here');
  await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 15_000 });
  await lassoAlmostAll(page);
  await expect(page.getByTestId('cost-dialog')).toBeVisible();
  expect(await criticalIssues(page, 'cost dialog', info.project.name)).toEqual([]);
  expect(errors).toEqual([]);
});

/** A shift-drag lasso round almost the whole plot, paced so every browser sees the path (as explorer.spec.ts). */
async function lassoAlmostAll(page: Page): Promise<void> {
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
}
