// `npm run perf -- --bundle <folder>`: the scripted Experiment 3 run of plan §7.1 ("Scale and
// performance", weekly from M3). It builds the app, serves it with `vite preview`, drives it in a
// Playwright browser as a person would, prints a table and writes JSON.
//
// Measured, each as wall time in the page from the action to what the person sees:
//   1. opening the bundle (folder input) until the points are drawn; the app's own read and draw times;
//   2. the frame rate while panning the scatter (requestAnimationFrame in the page, and R2's strip);
//   3. the average of every shape: a lasso round the whole plot, until the average is drawn, then until
//      the overlay is drawn (week 9: its read, alignment, SVG text and draw are reported apart). Twice: the first run also checks every outline chunk's sha256 (R3). If R1's
//      cost dialog asks first, "Run it" is chosen, its projected time is recorded beside the measured one,
//      and the times are taken from that click;
//   4. choosing a feature, the first time and again after another;
//   5. the Space Slicer's strips at 5 × 5;
//   6. the Track Viewer's first showing, until the first track's contour is drawn.
// Memory, sampled every 100 ms through the run (plan §8's memory line):
//   - the resident memory (RSS) of the browser's page processes, read from /proc (Linux), which holds
//     the page, its workers and the chunk buffers they hold off the JS heap. This works for WebKit,
//     which can't report its heap to the page; for Chromium it counts the renderer processes;
//   - the outline cache's bytes against its budget (`window.sseViewer`, `src/status/diagnostics.ts`).
// Load: other work on the machine slows every step alike (B's review of #124: the same machine ran
// 1.5-2.5× faster when nobody else was testing). The 1-minute load average is recorded before the run,
// through it and at the end, and a warning is printed when it was over 1 before the run started.
//
// Options:
//   --bundle <folder>    the bundle (required; Experiment 3: $SSE_EXAMPLE_DATA/bundles/exp3)
//   --browser <name>     webkit (default), chromium or firefox: whichever Playwright has installed
//   --out <file.json>    where to write the results (default test-results/perf-<browser>-<date>.json,
//                        which git ignores)
//   --no-build           serve the existing dist/ instead of building first
//   --url <address>      drive an app that is already served, such as the Pages deployment
//                        (https://laura190.github.io/ShapeSpaceExplorer/viewer/), instead of building and
//                        serving the local one. Everything else is the same. The requests the page makes
//                        while it loads (the app's own files) are listed in the output; any request after
//                        that still fails the run
//   --headed             show the browser
// It needs the data, so it isn't in CI. Exit 0 when every step ran, 1 when one failed (its row says
// why), the page threw, or a request was made after the app loaded; 2 for bad options.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-25 (week 8, Experiment 3
// performance pass).
// Updated 2026-12-26 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 9): --url, to time the
// deployed app (plan §8 line 1), and the requests made while the app loads.
// Updated 2026-12-25 by Claude (Opus 5.5, claude-opus-5-5), working as A (B's review of #124): the load
// average, the JSON under test-results/, and R1's cost dialog answered with "Run it".
import console from 'node:console';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import process, { argv } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build, preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const MIB = 2 ** 20;
/** The 1-minute load average before anything starts (other work on the machine). */
const loadBefore = os.loadavg()[0];

let options;
try {
  ({ values: options } = parseArgs({
    args: argv.slice(2),
    options: {
      bundle: { type: 'string' },
      browser: { type: 'string', default: 'webkit' },
      out: { type: 'string' },
      'no-build': { type: 'boolean', default: false },
      url: { type: 'string' },
      headed: { type: 'boolean', default: false },
    },
  }));
  if (!options.bundle) throw new Error('--bundle <folder> is required');
  if (!['webkit', 'chromium', 'firefox'].includes(options.browser)) throw new Error('--browser must be webkit, chromium or firefox');
  if (options.url !== undefined) {
    let parsed;
    try {
      parsed = new URL(options.url);
    } catch {
      throw new Error(`--url: "${options.url}" is not a web address`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('--url must be an http or https address');
    if (options['no-build']) throw new Error('--url and --no-build both say what to serve; give one');
  }
} catch (error) {
  console.error(`perf: ${error.message}`);
  process.exit(2);
}

const bundle = resolve(options.bundle);
const manifest = JSON.parse(readFileSync(resolve(bundle, 'manifest.json'), 'utf8'));
const shapes = manifest.counts.shapes;

// ---------------------------------------------------------------------------------------------
// Memory: RSS of the browser's page processes, by walking the process tree from the browser's pid.

/** Every process's parent and name, from /proc. */
function processTable() {
  const table = new Map();
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const stat = readFileSync(`/proc/${name}/stat`, 'utf8');
      const close = stat.lastIndexOf(')');
      const comm = stat.slice(stat.indexOf('(') + 1, close);
      const ppid = Number(stat.slice(close + 2).split(' ')[1]);
      table.set(Number(name), { ppid, comm });
    } catch {
      // the process ended
    }
  }
  return table;
}

/** Resident bytes of a process, or 0 if it has ended. */
function rss(pid) {
  try {
    return Number(/VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) * 1024;
  } catch {
    return 0;
  }
}

/** The page processes below `rootPid`: WebKit's web processes (WebKitWebProcess, or WPEWebProcess in Playwright's Linux build), Chromium's renderers, Firefox's content processes. */
function pageProcesses(rootPid) {
  const table = processTable();
  const below = new Set([rootPid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [pid, { ppid }] of table) {
      if (!below.has(pid) && below.has(ppid)) {
        below.add(pid);
        grew = true;
      }
    }
  }
  const pids = [];
  for (const pid of below) {
    const { comm } = table.get(pid) ?? { comm: '' };
    let cmd;
    try {
      cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    } catch {
      continue; // the process ended
    }
    if (/WebProces/.test(comm) || /--type=renderer/.test(cmd) || /-contentproc/.test(cmd)) pids.push(pid);
  }
  return pids;
}

// ---------------------------------------------------------------------------------------------

/** Timed steps, in order: { step, ms, detail } or { step, error }. */
const rows = [];
/** Memory samples: { t, phase, rss, cacheBytes }. */
const samples = [];
let phase = 'start';
const t0 = performance.now();

async function step(name, run) {
  phase = name;
  process.stdout.write(`perf: ${name}… `);
  try {
    const result = await run();
    rows.push({ step: name, ...result });
    console.log(`${Math.round(result.ms)} ms`);
  } catch (error) {
    rows.push({ step: name, error: String(error?.message ?? error).split('\n')[0] });
    console.log(`failed: ${rows.at(-1).error}`);
  }
}

/** The local build's preview server, or null when --url names an app that is already served. */
let server = null;
let url = options.url;
if (url === undefined) {
  if (!options['no-build']) {
    console.log('perf: building the app…');
    await build({ root, logLevel: 'warn' });
  }
  server = await preview({ root, preview: { port: 4175, strictPort: false }, logLevel: 'warn' });
  url = server.resolvedUrls.local[0];
}
const appOrigin = new URL(url).origin;
const target = options.url === undefined ? `local production build (${url})` : url;
console.log(`perf: timing ${target}`);

const playwright = await import('@playwright/test');
const browserType = playwright[options.browser];
const browserServer = await browserType.launchServer({ headless: !options.headed });
const browser = await browserType.connect(browserServer.wsEndpoint());
const rootPid = browserServer.process().pid;
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
// Plan §8: no request may carry bundle data off the machine. Every request after the app has loaded is
// recorded, except the app's own built scripts from the app's own origin (the engine's worker, fetched
// when a bundle opens). The origin matters with --url (B's review of #140): a script on another host
// with the same path shape is recorded.
const requests = [];
/** The requests made while the app loads, before the folder is opened: the app's own files. */
const loadRequests = [];
let recordRequests = false;
page.on('request', (r) => {
  if (!recordRequests) loadRequests.push(`${r.method()} ${r.url()}`);
  else {
    const u = new URL(r.url());
    if (u.origin !== appOrigin || !/\/assets\/[^/]+\.js$/.test(u.pathname)) requests.push(`${r.method()} ${r.url()}`);
  }
});

let sampling = true;
const sampler = (async () => {
  while (sampling) {
    const pids = pageProcesses(rootPid);
    const total = pids.reduce((sum, pid) => sum + rss(pid), 0);
    const cache = await page.evaluate('window.sseViewer?.outlineCache() ?? null').catch(() => null);
    samples.push({ t: Math.round(performance.now() - t0), phase, rss: total, cacheBytes: cache?.bytes ?? null, budgetBytes: cache?.budgetBytes ?? null, load1: os.loadavg()[0] });
    await new Promise((r) => setTimeout(r, 100));
  }
})();

/** The page's clock, ms. */
const pageNow = () => page.evaluate('performance.now()');

/**
 * Waits until `condition` (an expression evaluated in the page each animation frame) is true, and
 * returns the page's clock at that frame. Times are taken in the page, so Playwright's own work (such
 * as sending a folder's files to the browser for the folder input) is not counted.
 */
async function pageUntil(condition, timeout = 180_000) {
  const handle = await page.waitForFunction(`(${condition}) ? performance.now() : 0`, undefined, { polling: 'raf', timeout });
  return handle.jsonValue();
}

/** The page's time from just before `action` until `condition`. */
async function timed(action, condition) {
  const start = await pageNow();
  await action();
  return (await pageUntil(condition)) - start;
}

/** Text of the first element matching a CSS selector, in the page. */
const text = (css) => `(document.querySelector(${JSON.stringify(css)})?.textContent ?? '')`;
/** The page's clock at the last pointer release, set by a listener the script adds. */
const RELEASES = `window.__releasedAt = 0; document.addEventListener('pointerup', () => { window.__releasedAt = performance.now(); }, true);`;

/**
 * After a lasso: if R1's cost dialog asks first (#129), chooses "Run it" and returns the projected time
 * it showed and the page's clock at the click; otherwise `null` (the average started at the release).
 */
async function answerCostDialog() {
  const panel = '[data-testid=average-panel]';
  await pageUntil(`['asking', 'running', 'done', 'error'].includes(document.querySelector('${panel}')?.dataset.state)`);
  if ((await page.locator(panel).getAttribute('data-state')) !== 'asking') return null;
  const dialog = page.getByTestId('cost-dialog');
  const figures = (await dialog.locator('#cost-figures').textContent()) ?? '';
  const projected = /about ([\d.]+ (?:s|min))/.exec(figures)?.[1] ?? '?';
  await page.evaluate(`window.__runAt = 0; document.addEventListener('click', () => { window.__runAt = performance.now(); }, { capture: true, once: true });`);
  await dialog.getByRole('button', { name: 'Run it' }).click();
  return { projected, runAt: await page.evaluate('window.__runAt') };
}

const status = page.getByRole('status').first();
const LONG = { timeout: 180_000 };

let zoomedOut = false;

/** Shift-drags a lasso round the whole plot, paced like a hand (regl-scatterplot keeps one point per 10 ms). */
async function lassoAll() {
  const box = await page.locator('.scatter canvas').boundingBox();
  // Zoom out a little first, so no point sits on the plot's edge outside the lasso.
  if (!zoomedOut) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(500);
    zoomedOut = true;
  }
  const [x0, y0, x1, y1] = [box.x + 3, box.y + 3, box.x + box.width - 3, box.y + box.height - 3];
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
  await page.keyboard.up('Shift');
  return () => page.mouse.up();
}

async function clearSelection() {
  const clear = page.getByTestId('selection-status').getByRole('button', { name: 'Clear' });
  if (await clear.count()) await clear.click();
  await page.getByTestId('average-panel').and(page.locator('[data-state="empty"]')).waitFor(LONG);
}

const loadStart = performance.now();
await page.goto(url, { waitUntil: 'load' });
const loadMs = performance.now() - loadStart;
const device = await page.evaluate(`({ userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency,
  renderer: (() => { const gl = document.createElement('canvas').getContext('webgl'); const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : null; })() })`);
phase = 'idle';
await page.waitForTimeout(1000);
recordRequests = true;
const idleRss = samples.at(-1)?.rss ?? 0;

// 1. Open.
let appTimes = null;
await step('open the bundle until drawn', async () => {
  // From the folder input's change event (the browser has the file list) to the points drawn.
  await page.evaluate(`document.querySelector('input[type=file]').addEventListener('change', () => { window.__changedAt = performance.now(); }, { once: true })`);
  const sent = performance.now();
  await page.getByLabel('Open bundle folder').setInputFiles(bundle);
  const end = await pageUntil(`/drawn in \\d+ ms/.test(${text('[role=status]')})`);
  const ms = end - (await page.evaluate('window.__changedAt'));
  const playwrightMs = performance.now() - sent - ms;
  const line = await status.textContent();
  const m = /read in ([\d,]+) ms, drawn in ([\d,]+) ms/.exec(line);
  appTimes = m ? { readMs: Number(m[1].replace(/,/g, '')), drawMs: Number(m[2].replace(/,/g, '')) } : null;
  return {
    ms,
    ...appTimes,
    playwrightMs,
    detail: `${appTimes ? `app: read ${appTimes.readMs} ms, drawn ${appTimes.drawMs} ms` : line}; Playwright took ${Math.round(playwrightMs / 1000)} s more to hand the folder to the browser (not counted)`,
  };
});
phase = 'opened';
await page.waitForTimeout(1500);
const openedRss = samples.at(-1)?.rss ?? 0;

// 2a. For comparison: the frame rate with nothing happening, for 2 s.
await step('idle for 2 s: frame rate', async () => {
  const frames = await page.evaluate(`new Promise((done) => { const t = []; const start = performance.now();
    (function tick(now) { t.push(now); if (now - start < 2000) requestAnimationFrame(tick); else done(t); })(start); })`);
  const fps = ((frames.length - 1) / (frames.at(-1) - frames[0])) * 1000;
  return { ms: frames.at(-1) - frames[0], fps, detail: `${fps.toFixed(1)} fps` };
});

// 2. Panning: drag across the plot for 3 s; count animation frames in the page meanwhile.
await step('pan for 3 s: frame rate', async () => {
  const box = await page.locator('.scatter canvas').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.evaluate(`window.__frames = []; (function tick(t) { window.__frames.push(t); if (window.__frames.length < 100000 && !window.__stop) requestAnimationFrame(tick); })(performance.now()); window.__stop = false;`);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const start = performance.now();
  let k = 0;
  while (performance.now() - start < 3000) {
    const a = (k++ / 30) * Math.PI;
    await page.mouse.move(cx + Math.cos(a) * box.width * 0.2, cy + Math.sin(a) * box.height * 0.2);
    await page.waitForTimeout(16);
  }
  const strip = await page.getByTestId('fps').textContent().catch(() => null);
  await page.mouse.up();
  const frames = await page.evaluate('window.__stop = true; window.__frames');
  const gaps = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  const span = frames.at(-1) - frames[0];
  const fps = ((frames.length - 1) / span) * 1000;
  const p95 = gaps[Math.floor(gaps.length * 0.95)];
  return { ms: performance.now() - start, fps, p95FrameMs: p95, detail: `${fps.toFixed(1)} fps in the page (95th percentile frame ${p95.toFixed(1)} ms); strip: ${strip}` };
});

// 3. The average of every shape, twice.
for (const run of ['first (sha256 checked)', 'second']) {
  await step(`average all ${shapes} shapes, ${run}`, async () => {
    const before = await page.evaluate('window.sseViewer.checksums()');
    await page.evaluate(RELEASES);
    const release = await lassoAll();
    phase = `average ${run}`;
    await release();
    const asked = await answerCostDialog();
    const done = await pageUntil(`document.querySelector('[data-testid=average-panel]')?.dataset.state === 'done'`);
    const start = asked?.runAt ?? (await page.evaluate('window.__releasedAt'));
    const averageMs = done - start;
    phase = `overlay ${run}`;
    const overlayMs = (await pageUntil(`/^Showing/.test(${text('[data-testid=overlay-note]')})`)) - start;
    // The condition is seen in a requestAnimationFrame callback, before that frame is painted. Two
    // more frames give the time the overlay is on screen (B's week-9 finding for the Track Viewer).
    const overlayPaintedMs = (await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))))')) - start;
    // The overlay's two parts (week 9): reading the outlines, and aligning them (selection-average.ts).
    const parts = await page.evaluate(`(() => { const last = (n) => performance.getEntriesByName(n).at(-1)?.duration ?? null;
      const at = (n) => performance.getEntriesByName(n).at(-1) ?? null;
      const read = at('sse:overlay-read'), align = at('sse:overlay-align');
      return { readMs: read?.duration ?? null, alignMs: align?.duration ?? null,
        svgMs: at('sse:overlay-svg')?.duration ?? null, startedAt: read?.startTime ?? null, alignedAt: align ? align.startTime + align.duration : null }; })()`);
    const cache = await page.evaluate('window.sseViewer?.outlineCache() ?? null');
    const selected = await page.getByTestId('selection-status').textContent();
    const after = await page.evaluate('window.sseViewer.checksums()');
    const hashed = after && before ? { files: after.files - before.files, mib: (after.bytes - before.bytes) / MIB, hashMs: after.hashMs - before.hashMs } : null;
    await clearSelection();
    return {
      ms: averageMs,
      overlayMs,
      overlayPaintedMs,
      overlayReadMs: parts.readMs,
      overlayAlignMs: parts.alignMs,
      overlaySvgMs: parts.svgMs,
      // Page times: from the average drawn to the overlay's read starting, and from its alignment
      // ending to the note saying "Showing" (Preact's render and the plot's draw).
      overlayWaitMs: parts.startedAt !== null ? parts.startedAt - done : null,
      overlayDrawMs: parts.alignedAt !== null ? start + overlayMs - parts.alignedAt : null,
      cacheStats: cache,
      selected,
      hashed,
      projected: asked?.projected ?? null,
      detail:
        `${selected.trim()}; average drawn ${Math.round(averageMs)} ms, overlay ${Math.round(overlayMs)} ms` +
        (parts.readMs !== null ? ` (its read ${Math.round(parts.readMs)} ms, alignment ${Math.round(parts.alignMs)} ms, then drawn in ${Math.round(start + overlayMs - parts.alignedAt)} ms; painted by ${Math.round(overlayPaintedMs)} ms)` : '') +
        (asked ? ` (from "Run it"; R1 projected about ${asked.projected})` : '') +
        (hashed && hashed.files > 0 ? `; hashed ${hashed.files} files, ${hashed.mib.toFixed(1)} MiB in ${Math.round(hashed.hashMs)} ms` : ''),
    };
  });
}

// 4. Features: the first time, another, then the first again.
const features = manifest.layers.features?.items?.map((i) => i.name) ?? [];
const colourBy = page.getByLabel('Colour by');
// Done when the legend shows the feature and the plot says it is coloured by it (set when it recolours).
const legendReady = (name) =>
  `document.querySelector('[data-testid=feature-legend]')?.dataset.state === 'ready' && ${text('[data-testid=feature-legend]')}.includes(${JSON.stringify(name)})` +
  ` && (document.querySelector('.scatter')?.getAttribute('aria-label') ?? '').includes('coloured by ${name}')`;
if (features.length >= 2) {
  const [a, b] = [features.includes('Area') ? 'Area' : features[0], features.includes('Solidity') ? 'Solidity' : features[1]];
  await step(`choose feature ${a}, first time`, async () => ({ ms: await timed(() => colourBy.selectOption(`feature:${a}`), legendReady(a)) }));
  await step(`choose feature ${b}, first time`, async () => ({ ms: await timed(() => colourBy.selectOption(`feature:${b}`), legendReady(b)) }));
  await step(`choose feature ${a} again`, async () => ({ ms: await timed(() => colourBy.selectOption(`feature:${a}`), legendReady(a)) }));
  await colourBy.selectOption('stack');
}

// 5. The Space Slicer at 5 × 5 (its default): the tab's first showing, then 3 × 3 and back to 5 × 5.
// Done when both counts are as asked and the toolbar says the strips for those counts are averaged (it
// says nothing about strips for other counts).
const stripsFor = (n) =>
  `document.getElementById('slicer-x-slices')?.value === '${n}' && document.getElementById('slicer-y-slices')?.value === '${n}'` +
  ` && /Strips averaged in/.test(${text('[data-testid=strip-status]')})`;
const setCounts = async (n) => {
  await page.getByLabel('x slices', { exact: true }).fill(String(n));
  await page.getByLabel('y slices', { exact: true }).fill(String(n));
  await page.getByLabel('y slices', { exact: true }).press('Enter');
};
const stripLine = async () => (await page.getByTestId('strip-status').textContent()).trim();
await step('Space Slicer, first showing: strips at 5 × 5', async () => ({
  ms: await timed(() => page.getByRole('tab', { name: 'Space Slicer' }).click(), stripsFor(5)),
  detail: await stripLine(),
}));
await step('Space Slicer: 3 × 3, then back to 5 × 5', async () => {
  await setCounts(3);
  await pageUntil(stripsFor(3));
  return { ms: await timed(() => setCounts(5), stripsFor(5)), detail: await stripLine() };
});

// 6. The Track Viewer's first showing.
await step('Track Viewer, first showing', async () => ({
  ms: await timed(() => page.getByRole('tab', { name: 'Track Viewer' }).click(), `document.querySelector('[data-testid=current-contour]') !== null`),
}));

sampling = false;
await sampler;
const checksums = await page.evaluate('window.sseViewer.checksums()');
await browser.close();
await browserServer.close();
await server?.close();

// ---------------------------------------------------------------------------------------------
// Report.

const peak = (filter) => samples.filter(filter).reduce((m, s) => Math.max(m, s.rss), 0);
const cachePeak = samples.reduce((m, s) => Math.max(m, s.cacheBytes ?? 0), 0);
const budget = samples.find((s) => s.budgetBytes !== null)?.budgetBytes ?? null;
const memory = {
  idleRssMiB: idleRss / MIB,
  openedRssMiB: openedRss / MIB,
  peakRssMiB: peak(() => true) / MIB,
  peakDuringAverageMiB: peak((s) => s.phase.startsWith('average') || s.phase.startsWith('overlay')) / MIB,
  outlineCachePeakMiB: cachePeak / MIB,
  outlineCacheBudgetMiB: budget === null ? null : budget / MIB,
  withinBudget: budget === null ? null : cachePeak <= budget,
};
const machine = {
  cpu: os.cpus()[0]?.model,
  cores: os.cpus().length,
  ramGiB: os.totalmem() / 2 ** 30,
  os: `${os.type()} ${os.release()}`,
  node: process.version,
  browser: `${options.browser} ${browser.version()}`,
  ...device,
};
const loads = samples.map((s) => s.load1);
const load = { before: loadBefore, peakDuring: Math.max(loadBefore, ...loads), after: os.loadavg()[0] };
const result = { when: new Date().toISOString(), target, appLoadMs: loadMs, bundle, shapes, machine, load, rows, memory, checksums, loadRequests, requests, pageErrors, samples };
const suffix = options.url === undefined ? '' : `-${new URL(options.url).hostname}`;
const out = options.out ? resolve(options.out) : resolve(root, `test-results/perf-${options.browser}${suffix}-${result.when.slice(0, 10)}.json`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 2));

console.log('');
console.log(`Timed: ${target}. The app loaded in ${Math.round(loadMs).toLocaleString('en-GB')} ms (Playwright's clock, to the load event; not part of the steps below).`);
console.log(`Requests while the app loaded (its own files, before any folder was opened): ${loadRequests.length}`);
for (const r of loadRequests) console.log(`  ${r}`);
console.log(`Load average (1 minute, ${machine.cores} cores): ${load.before.toFixed(2)} before, ${load.peakDuring.toFixed(2)} at most during, ${load.after.toFixed(2)} after.`);
if (load.before > 1) console.log(`WARNING: the machine was already busy (load ${load.before.toFixed(2)} before the run), so every time below is slower than on a quiet machine. Rerun when nothing else is running to compare with other runs.`);
console.log('');
console.log(`| Step | Time | Detail |`);
console.log(`|---|---:|---|`);
for (const r of rows) console.log(`| ${r.step} | ${r.error ? 'failed' : `${Math.round(r.ms).toLocaleString('en-GB')} ms`} | ${r.error ?? r.detail ?? ''} |`);
console.log('');
console.log(
  `Memory (page processes, RSS): idle ${memory.idleRssMiB.toFixed(0)} MiB, opened ${memory.openedRssMiB.toFixed(0)} MiB, ` +
    `peak during the averages ${memory.peakDuringAverageMiB.toFixed(0)} MiB, peak overall ${memory.peakRssMiB.toFixed(0)} MiB.`,
);
console.log(`Outline cache: peak ${memory.outlineCachePeakMiB.toFixed(1)} MiB of a ${memory.outlineCacheBudgetMiB?.toFixed(0) ?? '?'} MiB budget (${memory.withinBudget ? 'within' : 'OVER'}).`);
console.log(`Requests after the app loaded (plan §8: none may carry bundle data): ${requests.length === 0 ? 'none' : requests.join(', ')}.`);
if (pageErrors.length > 0) console.log(`Page errors: ${pageErrors.join(' | ')}`);
console.log(`Written: ${out}`);
process.exitCode = rows.some((r) => r.error) || pageErrors.length > 0 || requests.length > 0 ? 1 : 0;
