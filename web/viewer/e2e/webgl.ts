// Whether the browser here has WebGL2, for the specs that need the Explorer's plot.
//
// In CI every browser has it: Chromium and WebKit in software, and Firefox under Xvfb (Mesa's llvmpipe;
// ci.yml runs Firefox's job with `xvfb-run`). So in CI a missing WebGL2 fails the test instead of
// skipping it, and the lasso, rectangle, R1 and axe checks can't quietly stop running in a browser
// again. Locally (headless Firefox has no WebGL2 without a display), it returns false, and each spec
// skips or tests the "could not start WebGL" path as before.
//
// So in CI the specs' own no-WebGL branches no longer run. That path is still covered in CI, in every
// browser, by status-strip.spec.ts ("without WebGL the header says the plot cannot be drawn", which
// makes getContext return null for WebGL), and by the unit tests src/status/monitor.test.ts (the
// capability notice) and src/check/frame-rate.test.ts ("says so when WebGL could not start").
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (week 9, R4; A's condition 7).
import type { Page } from '@playwright/test';

/**
 * @param page - A page that has loaded the app (or any page).
 * @returns Whether `canvas.getContext('webgl2')` gives a context.
 * @throws {Error} In CI (`CI` set), when there is no WebGL2.
 */
export async function checkWebGL2(page: Page): Promise<boolean> {
  const ok = await page.evaluate<boolean>("document.createElement('canvas').getContext('webgl2') !== null");
  if (!ok && process.env.CI) {
    throw new Error('No WebGL2 in this browser in CI. Every CI browser should have it; Firefox needs xvfb-run (ci.yml).');
  }
  return ok;
}
