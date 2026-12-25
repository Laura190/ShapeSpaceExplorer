// R1 on Experiment 3 (development machine only: set SSE_EXP3_BUNDLE): select every shape, read the
// dialog's projected time and memory, run it, and time the real run, to check the projections. Prints
// the figures as JSON.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-25 (ticket R1).
import { expect, test } from '@playwright/test';

const exp3 = process.env.SSE_EXP3_BUNDLE;

test.describe('R1 on Experiment 3', () => {
  test.skip(!exp3, 'set SSE_EXP3_BUNDLE to the Experiment 3 bundle folder');
  test.setTimeout(300_000);

  test('all 37,818 shapes: the dialog\'s figures against the real run', async ({ page }, info) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto('/');
    await page.getByLabel('Open bundle folder').setInputFiles(exp3!);
    await expect(page.getByRole('status').first()).toContainText(/drawn in \d+ ms/, { timeout: 120_000 });
    test.skip(!(await page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null")), 'no WebGL2 here');
    await page.getByTestId('average-panel').waitFor();

    // A lasso round the whole plot (paced, as explorer.spec.ts).
    const lasso = async (): Promise<void> => {
      const box = (await page.locator('.scatter canvas').boundingBox())!;
      const [x0, y0, x1, y1] = [box.x + 2, box.y + 2, box.x + box.width - 2, box.y + box.height - 2];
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
      await expect(page.getByTestId('selection-status')).toContainText('37,818 selected');
    };
    await lasso();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const time = await page.getByTestId('cost-time').textContent();
    const memory = await page.getByTestId('cost-memory').textContent();
    const sample = await dialog.getByRole('button', { name: /Use a sample/ }).textContent();
    await page.screenshot({ path: info.outputPath('r1-dialog-exp3.png') });
    const cores = await page.evaluate<number>('navigator.hardwareConcurrency');
    const deviceMemory = await page.evaluate<number | null>('navigator.deviceMemory ?? null');

    // Run it, timed; then the sample, timed (the dialog is asked again by clearing and selecting again).
    // Each part timed in the page: from the click to the stream starting ("Averaging", so the medoid's
    // part) and to the result shown.
    const timed = async (button: string | RegExp): Promise<{ medoid: number; total: number }> => {
      await page.evaluate(`(() => {
        const t = { t0: 0, average: 0, done: 0 };
        window.__r1Times = t;
        const mo = new MutationObserver(() => {
          const p = document.querySelector('[data-testid="average-panel"]');
          if (p === null || t.t0 === 0) return;
          if (t.average === 0 && p.dataset.state === 'running' && p.textContent.includes('Averaging')) t.average = performance.now();
          if (t.done === 0 && p.dataset.state === 'done') { t.done = performance.now(); mo.disconnect(); }
        });
        mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        document.addEventListener('click', () => { t.t0 = performance.now(); }, { capture: true, once: true });
      })()`);
      await page.getByRole('dialog').getByRole('button', { name: button }).click();
      await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'done', { timeout: 120_000 });
      const t = await page.evaluate<{ t0: number; average: number; done: number }>('window.__r1Times');
      return { medoid: Math.round(t.average - t.t0) / 1000, total: Math.round(t.done - t.t0) / 1000 };
    };
    const ranSeconds = await timed('Run it');
    await expect(page.getByTestId('overlay-note')).toContainText('Showing 1,000 of 37,818', { timeout: 60_000 });
    await page.getByTestId('selection-status').getByRole('button').click(); // clear
    await expect(page.getByTestId('average-panel')).toHaveAttribute('data-state', 'empty');
    await lasso();
    const sampleSeconds = await timed(/Use a sample/);
    await expect(page.getByTestId('approximate')).toContainText('of 37,818)');
    console.log(JSON.stringify({ engine: info.project.name, cores, deviceMemory, time, memory, sample, ranSeconds, sampleSeconds }));
  });
});
