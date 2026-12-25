// U4 on Experiment 3, the checks that need no client (week-8 brief, day 1): the stack labels as in the
// files (with their gaps), the five (stack, cell) pairs listed by two entries, a track whose path
// MATLAB draws wrongly (plan §2, the C2 note), and the shape-space panel's timings with 37,818 points.
// Takes a screenshot of each for the client (to U4_SHOTS_OUT, or the test's output folder) and prints
// the timings. Development machine only: set SSE_EXP3_BUNDLE (the Experiment 3 bundle folder).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket U4).
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const exp3 = process.env.SSE_EXP3_BUNDLE;

interface Rec {
  id: number;
  stack: number;
  cells: number[];
  first_shape: number;
  n_frames: number;
}

/** The bundle's track index, read in Node, to compare the page with. */
function index(): Rec[] {
  return (JSON.parse(readFileSync(join(exp3!, 'tracks', 'index.json'), 'utf8')) as { tracks: Rec[] }).tracks;
}

/** Waits for two animation frames: the first after the DOM change, the second after it is painted. */
// Page code is passed as strings: the e2e tsconfig has no DOM types.
const painted = (page: Page) => page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))');

test.describe('U4 on Experiment 3', () => {
  test.skip(!exp3, 'set SSE_EXP3_BUNDLE to the Experiment 3 bundle folder');
  test.setTimeout(300_000);

  test('stacks, shared pairs, a C2 track and the panel timings', async ({ page }, info) => {
    const shots = process.env.U4_SHOTS_OUT ?? info.outputPath('shots');
    mkdirSync(shots, { recursive: true });
    const shot = (name: string) => page.screenshot({ path: join(shots, `${name}.jpg`), type: 'jpeg', quality: 75, scale: 'css' });
    await page.setViewportSize({ width: 1400, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const records = index();

    await page.goto('/');
    await page.getByLabel('Open bundle folder').setInputFiles(exp3!);
    await expect(page.getByRole('status').first()).toContainText('836 tracks', { timeout: 120_000 });
    await painted(page);

    // First showing: from the tab click to the shape-space panel (and its track) painted, 3 times
    // (the page is reloaded between them, so each is a first showing).
    const firsts: { index: number; panel: number; painted: number }[] = [];
    for (let run = 0; run < 3; run++) {
      if (run > 0) {
        await page.goto('/');
        await page.getByLabel('Open bundle folder').setInputFiles(exp3!);
        await expect(page.getByRole('status').first()).toContainText('836 tracks', { timeout: 120_000 });
        await painted(page);
      }
      firsts.push(
        await page.evaluate<{ index: number; panel: number; painted: number }>(`new Promise((resolve) => {
          const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes('Track Viewer'));
          const t0 = performance.now();
          let index = 0;
          tab.click();
          const poll = () => {
            if (index === 0 && document.querySelector('.track-viewer') !== null) index = performance.now() - t0;
            if (document.querySelector('[data-testid="track-shape-space"] [data-testid="track-path"]') !== null) {
              const panel = performance.now() - t0;
              requestAnimationFrame(() => requestAnimationFrame(() => resolve({ index, panel, painted: performance.now() - t0 })));
            } else requestAnimationFrame(poll);
          };
          poll();
        })`),
      );
    }

    // Every shape is drawn in the background (a canvas since 2026-12-25).
    await expect(page.getByTestId('track-all')).toHaveAttribute('data-dots', '37818');

    // A frame step: an arrow key, to the new frame painted. On entry 1 (55 frames), 20 steps.
    await expect(page.getByTestId('frame-label')).toHaveText('frame 1 of 55');
    await expect(page.getByTestId('current-contour')).toHaveAttribute('data-frame', '0');
    await page.getByTestId('track-contours').click();
    const steps = await page.evaluate<number[]>(`(async () => {
      const out = [];
      for (let k = 0; k < 20; k++) {
        const current = () => document.querySelector('[data-testid="current-contour"]').getAttribute('data-frame');
        const before = current();
        const t0 = performance.now();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        await new Promise((resolve) => {
          const poll = () => {
            if (current() !== before) requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
            else requestAnimationFrame(poll);
          };
          poll();
        });
        out.push(performance.now() - t0);
      }
      return out;
    })()`);
    await expect(page.getByTestId('frame-label')).toHaveText('frame 21 of 55');
    await shot('01-entry-1-frame-21');

    // The stack list: labels as in the files, in order, with their gaps (35 and 110 have no track).
    const stacks = [...new Set(records.map((r) => r.stack))].sort((p, q) => p - q);
    expect(stacks).toHaveLength(112);
    const stackList = page.getByRole('combobox', { name: 'Stack' });
    await expect(stackList.locator('option')).toHaveText(stacks.map(String));
    const shown = await stackList.locator('option').allTextContents();
    expect(shown).not.toContain('35');
    expect(shown).not.toContain('110');

    // The five (stack, cell) pairs with two entries: both offered, each named by its entry.
    const byPair = new Map<string, Rec[]>();
    for (const r of records) for (const c of r.cells) byPair.set(`${r.stack},${c}`, [...(byPair.get(`${r.stack},${c}`) ?? []), r]);
    const shared = [...byPair.entries()].filter(([, rs]) => rs.length > 1);
    expect(shared.map(([k]) => k)).toEqual(['6,6', '6,8', '18,14', '37,2', '49,4']);
    const cellList = page.getByRole('combobox', { name: 'Cell' });
    for (const [pair, rs] of shared) {
      const [stack] = pair.split(',');
      await stackList.selectOption(stack);
      const options = await cellList.locator('option').allTextContents();
      for (const r of rs) {
        const label = `${r.cells.join('+')} (entry ${r.id + 1}, ${r.n_frames} frames)`;
        expect(options).toContain(label);
        await cellList.selectOption({ label });
        await expect(page.getByTestId('frame-label')).toHaveText(`frame 1 of ${r.n_frames}`);
        await expect(page.getByTestId('track-contours')).toHaveAttribute('aria-label', `Contours of entry ${r.id + 1}, frame 1`);
        await expect(page).toHaveURL(new RegExp(`trk=${r.id},0`));
        await painted(page);
        await shot(`02-stack-${stack}-entry-${r.id + 1}`);
      }
    }

    // A track MATLAB draws wrongly (C2): MATLAB takes the shapes whose `cell_indices` equal the entry
    // number, which in Experiment 3 are another track's. Ours takes the track's own shapes: every shape
    // on the path is in this track, frames 0, 1, 2, … in order, so the path matches the contours.
    const track = new Uint32Array(readFileSync(join(exp3!, 'points', 'track.u32')).buffer.slice(0));
    const frames = new Uint16Array(readFileSync(join(exp3!, 'points', 'frame.u16')).buffer.slice(0));
    const c2 = records.find((r) => r.id === 99)!;
    for (let f = 0; f < c2.n_frames; f++) {
      expect(track[c2.first_shape + f]).toBe(c2.id);
      expect(frames[c2.first_shape + f]).toBe(f);
    }
    // MATLAB's shapes for entry 100: `cell_indices` (points/piece.u32) equal to 100. They are the 100
    // shapes of entry 94, not this track's 119 (MATLAB is right only for entries 1-7 here).
    const piece = new Uint32Array(readFileSync(join(exp3!, 'points', 'piece.u32')).buffer.slice(0));
    const matlab = [...piece.keys()].filter((i) => piece[i] === c2.id + 1);
    expect(matlab).toHaveLength(100);
    expect(new Set(matlab.map((i) => track[i]))).toEqual(new Set([93]));
    await stackList.selectOption(String(c2.stack));
    await cellList.selectOption(String(c2.id));
    await expect(page.getByTestId('frame-label')).toHaveText(`frame 1 of ${c2.n_frames}`);
    const vertices = (d: string | null) => (d ?? '').split(/[ML]/).filter((s) => s.length > 0).length;
    expect(vertices(await page.getByTestId('track-path').getAttribute('d'))).toBe(c2.n_frames);
    expect(vertices(await page.getByTestId('com-path').getAttribute('d'))).toBe(c2.n_frames);
    await page.getByRole('slider', { name: 'Frame' }).fill(String(Math.ceil(c2.n_frames / 2)));
    await painted(page);
    await shot(`03-c2-stack-${c2.stack}-entry-${c2.id + 1}`);

    const median = (xs: number[]) => [...xs].sort((p, q) => p - q)[xs.length >> 1];
    console.log(
      JSON.stringify({
        engine: info.project.name,
        firstShowing: firsts.map((f) => ({ index: Math.round(f.index), panel: Math.round(f.panel), painted: Math.round(f.painted) })),
        frameStep: { median: Math.round(median(steps)), max: Math.round(Math.max(...steps)), all: steps.map(Math.round) },
        shots,
      }),
    );
    expect(errors).toEqual([]);
  });
});
