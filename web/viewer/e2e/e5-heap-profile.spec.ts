// E5's "done when": an exact all-shape average of Experiment 3 (37,818 shapes) in real Web Workers in
// the browser, with flat memory (bounded, not growing with the selection; see the assertions). Samples the memory of Chromium's renderer process (the page and its
// workers, with the chunk buffers they hold off the JS heap) and the page's own JS heap, every 50 ms,
// for several selection sizes, and writes the profile (JSON and SVG) to the test's output folder, or to
// E5_PROFILE_OUT if set. Development machine only: set SSE_EXP3_BUNDLE; Linux (reads /proc).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-23 (ticket E5).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type CDPSession } from '@playwright/test';

const exp3 = process.env.SSE_EXP3_BUNDLE;

// The page's `window.averageCheck` (src/check/check-average.ts), declared again here because the
// spec is compiled apart from the page.
interface AverageCheckApi {
  open(): Promise<{ shapes: number; chunks: number; shapesBytes: number }>;
  average(count?: number, poolSize?: number, passes?: number): Promise<{
    count: number;
    poolSize: number;
    ms: number;
    bytesRead: number;
    chunks: number;
    reference: number;
    re: number[];
    im: number[];
  }>;
}
type PageScope = { averageCheck: AverageCheckApi };
// Selection sizes, and passes: the last run averages all shapes three times on one pool (443 MiB read),
// which tells memory freed late (a plateau) from a leak (growth with the bytes read).
const RUNS = [
  { count: 1000, passes: 1 },
  { count: 5000, passes: 1 },
  { count: 10000, passes: 1 },
  { count: 20000, passes: 1 },
  { count: 37818, passes: 1 },
  { count: 37818, passes: 3 },
];
const MIB = 2 ** 20;

interface Sample {
  t: number;
  rss: number;
  heap: number;
}

/** Resident memory, in bytes, of all of the browser's renderer processes. */
async function rendererRss(browserCdp: CDPSession): Promise<number> {
  const { processInfo } = (await browserCdp.send('SystemInfo.getProcessInfo')) as { processInfo: { type: string; id: number }[] };
  let total = 0;
  for (const proc of processInfo.filter((p) => p.type === 'renderer')) {
    try {
      const status = readFileSync(`/proc/${proc.id}/status`, 'utf8');
      total += Number(/VmRSS:\s+(\d+) kB/.exec(status)?.[1] ?? 0) * 1024;
    } catch {
      // the process has ended
    }
  }
  return total;
}

/** A line chart, as SVG, of memory over time for each selection size. */
function chart(runs: { count: number; passes: number; samples: Sample[]; baseline: number }[], outlineBytes: number): string {
  const w = 760; // the plot; the legend is in a column to its right
  const legend = 190;
  const h = 360;
  const left = 60;
  const bottom = 40;
  const maxT = Math.max(...runs.flatMap((r) => r.samples.map((s) => s.t)));
  const maxY = Math.max(outlineBytes, ...runs.flatMap((r) => r.samples.map((s) => s.rss - r.baseline))) / MIB;
  const x = (t: number): number => left + ((w - left - 20) * t) / maxT;
  const y = (mib: number): number => h - bottom - ((h - bottom - 20) * mib) / maxY;
  const colours = ['#9aa5b1', '#7b8794', '#3e7cb1', '#1f5f8b', '#2e8b57', '#c0392b'];
  const lines = runs.map((r, k) => {
    const points = r.samples.map((s) => `${x(s.t).toFixed(1)},${y((s.rss - r.baseline) / MIB).toFixed(1)}`).join(' ');
    return `<polyline fill="none" stroke="${colours[k % colours.length]}" stroke-width="2" points="${points}"/>` +
      `<text x="${w + 8}" y="${40 + 18 * k}" font-size="12" fill="${colours[k % colours.length]}">${r.count.toLocaleString('en')} shapes${r.passes > 1 ? ` × ${r.passes} passes` : ''}</text>`;
  });
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const mib = f * maxY;
    return `<line x1="${left}" x2="${w - 20}" y1="${y(mib)}" y2="${y(mib)}" stroke="#eee"/><text x="${left - 6}" y="${y(mib) + 4}" text-anchor="end" font-size="11">${mib.toFixed(0)}</text>`;
  });
  const outlines = `<line x1="${left}" x2="${w - 20}" y1="${y(outlineBytes / MIB)}" y2="${y(outlineBytes / MIB)}" stroke="#c0392b" stroke-dasharray="4 4"/>` +
    `<text x="${left + 6}" y="${y(outlineBytes / MIB) - 6}" font-size="11" fill="#c0392b">all 37,818 outlines held at once (Float32): ${(outlineBytes / MIB).toFixed(0)} MiB</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w + legend}" height="${h}" font-family="system-ui, sans-serif">` +
    `<rect width="${w + legend}" height="${h}" fill="white"/>${ticks.join('')}${outlines}${lines.join('')}` +
    `<text x="${(w + left) / 2}" y="${h - 8}" text-anchor="middle" font-size="12">time since the average started (ms, up to ${maxT.toFixed(0)})</text>` +
    `<text x="14" y="${(h - bottom) / 2}" font-size="12" transform="rotate(-90 14 ${(h - bottom) / 2})" text-anchor="middle">renderer memory above baseline (MiB)</text>` +
    `<text x="${left}" y="14" font-size="13" font-weight="600">E5: exact average of Experiment 3 in Chromium's Web Workers</text></svg>`;
}

test('E5: an exact average of all of Experiment 3 in Web Workers, with flat memory', async ({ page, browser, browserName }) => {
  test.skip(!exp3, 'set SSE_EXP3_BUNDLE to the Experiment 3 bundle folder (development machine only)');
  test.skip(browserName !== 'chromium' || process.platform !== 'linux', 'memory is read from /proc for Chromium');
  test.setTimeout(300_000);

  await page.goto('/check-average.html');
  await page.waitForFunction(() => 'averageCheck' in globalThis);
  await page.locator('#folder').setInputFiles(exp3!);
  const bundle = await page.evaluate(() => (globalThis as unknown as PageScope).averageCheck.open());
  expect(bundle.shapes).toBe(37818);
  const outlineBytes = bundle.shapes * 512 * 2 * 4;

  const browserCdp = await browser.newBrowserCDPSession();
  const pageCdp = await page.context().newCDPSession(page);
  await pageCdp.send('Performance.enable');
  const heap = async (): Promise<number> => {
    const { metrics } = await pageCdp.send('Performance.getMetrics');
    return metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
  };

  const runs = [];
  for (const { count, passes } of RUNS) {
    await pageCdp.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(500);
    const baseline = await rendererRss(browserCdp);
    const baseHeap = await heap();
    const samples: Sample[] = [];
    const started = Date.now();
    let done = false;
    const sampling = (async () => {
      while (!done) {
        samples.push({ t: Date.now() - started, rss: await rendererRss(browserCdp), heap: await heap() });
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    })();
    const run = await page.evaluate(([n, p]) => (globalThis as unknown as PageScope).averageCheck.average(n, undefined, p), [count, passes]);
    done = true;
    await sampling;
    samples.push({ t: Date.now() - started, rss: await rendererRss(browserCdp), heap: await heap() });
    const peak = Math.max(...samples.map((s) => s.rss)) - baseline;
    const peakHeap = Math.max(...samples.map((s) => s.heap)) - baseHeap;
    runs.push({ count, passes, baseline, baseHeap, peak, peakHeap, samples, ms: run.ms, bytesRead: run.bytesRead, chunks: run.chunks, poolSize: run.poolSize, reference: run.reference, mean: { re: run.re, im: run.im } });
    console.log(
      `${count.toLocaleString('en')} shapes × ${passes}: ${(run.ms / 1000).toFixed(2)} s, ${run.poolSize} workers, ` +
        `read ${(run.bytesRead / MIB).toFixed(1)} of ${(bundle.shapesBytes / MIB).toFixed(1)} MiB; peak renderer +${(peak / MIB).toFixed(1)} MiB ` +
        `(baseline ${(baseline / MIB).toFixed(0)} MiB), page heap +${(peakHeap / MIB).toFixed(1)} MiB; outlines ${((count * 4096) / MIB).toFixed(0)} MiB`,
    );
    expect(run.count).toBe(count);
  }

  const out = process.env.E5_PROFILE_OUT ?? test.info().outputPath();
  mkdirSync(out, { recursive: true });
  const svg = chart(runs, outlineBytes);
  writeFileSync(join(out, 'e5-heap-profile.json'), JSON.stringify({ bundle, userAgent: await page.evaluate(() => navigator.userAgent), runs }, null, 1));
  writeFileSync(join(out, 'e5-heap-profile.svg'), svg);
  await page.setContent(svg);
  await page.locator('svg').screenshot({ path: join(out, 'e5-heap-profile.png') });

  const once = runs.find((r) => r.count === bundle.shapes && r.passes === 1)!;
  const thrice = runs.find((r) => r.passes === 3)!;
  expect(once.bytesRead).toBe(bundle.shapesBytes); // every chunk read once, whole
  // The page's own JS heap stays flat whatever the selection: the chunk bytes are moved to workers.
  for (const r of runs) expect(r.peakHeap, `${r.count} × ${r.passes}`).toBeLessThan(16 * MIB);
  // The renderer (page + workers + chunk buffers off the heap) holds finished chunks until V8 collects
  // them, so a first pass climbs before the first collection (+150 to +210 MiB measured, 2026-12-23).
  // That is late freeing, not a leak: three passes read 3 × 148 MiB but never hold most of it, and after
  // the first collection memory saw-tooths well below the outlines' size.
  expect(thrice.peak).toBeLessThan(0.6 * thrice.bytesRead);
  const late = thrice.samples.slice(Math.floor(thrice.samples.length / 2)).map((x) => x.rss - thrice.baseline).sort((x, y) => x - y);
  expect(late[Math.floor(late.length / 2)]).toBeLessThan(0.75 * outlineBytes);
});
