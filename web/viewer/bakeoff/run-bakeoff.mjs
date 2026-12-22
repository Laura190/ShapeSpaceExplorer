// V1 bake-off driver (throwaway): starts Vite on the viewer, opens each bake-off page RUNS times
// (default 3) per browser configuration, collects window.__bakeoff and writes JSON plus screenshots.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-22 (ticket V1).
// Usage (from web/viewer, headed runs need a display): PAGES=regl,deck node bakeoff/run-bakeoff.mjs <out.json> [configs...]
/* global process, document, window -- Node script; the page callbacks run in the browser. */
import { writeFile } from 'node:fs/promises';
import { chromium, firefox } from '@playwright/test';
import { createServer } from 'vite';

const out = process.argv[2];
const wanted = process.argv.slice(3);
const configs = [
  { name: 'chromium-headed', type: chromium, headless: false, args: ['--ignore-gpu-blocklist'] },
  { name: 'chromium-headed-default', type: chromium, headless: false, args: [] },
  { name: 'firefox-headed', type: firefox, headless: false, args: [] },
  { name: 'chromium-headless', type: chromium, headless: true, args: [] },
].filter((c) => wanted.length === 0 || wanted.includes(c.name));

const server = await createServer({ root: process.cwd(), server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const results = [];
try {
  for (const c of configs) {
    const browser = await c.type.launch({ headless: c.headless, args: c.args });
    if (c.type === chromium) {
      const page = await browser.newPage();
      let text = 'chrome://gpu not available';
      try {
        await page.goto('chrome://gpu');
        await page.waitForTimeout(1500);
        text = await page.evaluate(() => document.body.innerText);
      } catch { /* the headless shell has no chrome://gpu */ }
      const status = text.split('\n').filter((l) => /^(WebGL|WebGL2|Canvas|Compositing|Rasterization)\b.*:/i.test(l)).slice(0, 8);
      results.push({ config: c.name, chrome_gpu: status });
      await page.close();
    }
    const pages = (process.env.PAGES ?? 'regl,deck').split(',');
    for (const lib of pages) {
      for (let run = 1; run <= Number(process.env.RUNS ?? 3); run++) {
        const page = await browser.newPage({ viewport: { width: 1300, height: 860 } });
        const [file, query = ''] = lib.split('?');
        await page.goto(`http://localhost:5199/bakeoff/${file}.html?${query}`);
        await page.waitForFunction(() => window.__bakeoff !== undefined, null, { timeout: 120_000 });
        const r = await page.evaluate(() => window.__bakeoff);
        if (run === 1) await page.screenshot({ path: `${out}.${c.name}.${lib.replace(/[?=&]/g, '_')}.png` });
        results.push({ config: c.name, lib, run, ...r });
        process.stdout.write(`${c.name} ${lib} ${run}: ${JSON.stringify({ fd: r.first_draw_ms, pan: r.pan, lasso: r.lasso, rc: r.recolour_ms, gpu: r.gpu?.renderer, err: r.error })}\n`);
        await page.close();
      }
    }
    await browser.close();
  }
} finally {
  await server.close();
  await writeFile(out, JSON.stringify(results, null, 2));
}
