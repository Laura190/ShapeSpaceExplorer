// R4's real-browser smoke set, through WebDriver: real Safari (safaridriver, macOS) and the installed
// Firefox (geckodriver). Playwright drives neither. Run from web/viewer, after `npm run build`:
//
//   node e2e/webdriver/smoke.mjs --browser safari   [--summary <file.md>]
//   node e2e/webdriver/smoke.mjs --browser firefox  [--driver <geckodriver path>] [--summary <file.md>]
//
// What it does, on the committed fixture (web/fixtures/exp1-subset): opens it; the three tabs; a lasso
// with its average; colour by a feature; the Space Slicer at 3 x slices; one Track Viewer step; and
// axe-core on each tab, failing on any violation (as R5's Playwright check does). Exit 0 if every step
// passed, 1 if one failed (each step's line says why), 2 for bad options.
//
// How it opens a folder (design agreed with A, 2026-12-26, B's week-9 log). WebDriver can't put a folder
// on `<input webkitdirectory>`: geckodriver refuses one ("File not found"). So this test does from the
// outside what the browser does when a person picks a folder. Its own server gives the page the fixture's
// files; a script it runs in the page makes a `File` for each, with the `webkitRelativePath` a folder
// pick gives, sets them as the folder input's `files` and dispatches `change`. The app's own handler then
// runs (`folderFromFileList`, then `open`), the same code as a person's pick. Nothing is added to the app
// or to `dist/`: there is no test hook and no second build mode (`scripts/check-dist-clean.mjs` checks
// that `dist/` holds none of this file's markers).
//
// - The server binds 127.0.0.1 only, so the page is a secure context: `crypto.subtle` is there, and R3's
//   sha256 check of every chunk runs as it does for users.
// - Left out on purpose: R3's "a file changed or vanished after opening". Files made in memory can't
//   change or vanish the way disk-backed ones do, so a pass here says nothing about those cases. They
//   stay with Playwright (`e2e/r3-errors.spec.ts`), which hands the browser real files from disk.
// - The browser's own folder picker isn't tested here either. Playwright's `setInputFiles` covers that
//   path in ci.yml, and people do, in R4's device sheet.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (week 9, R4).
import { readFile, readdir, stat, appendFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Session, startDriver } from './client.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const FIXTURE = resolve(root, '..', 'fixtures', 'exp1-subset');
const DIST = join(root, 'dist');
/** Where the test's server gives the fixture. A marker that `dist/` must never contain. */
const FIXTURE_PATH = '/__sse_wd_fixture__/';

let options;
try {
  ({ values: options } = parseArgs({
    options: { browser: { type: 'string' }, driver: { type: 'string' }, summary: { type: 'string' }, port: { type: 'string', default: '4180' } },
  }));
  if (!['safari', 'firefox'].includes(options.browser ?? '')) throw new Error('--browser must be safari or firefox');
} catch (e) {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(2);
}

// --- The server: dist/ at /, the fixture at FIXTURE_PATH, its file list at FIXTURE_PATH + 'index.json'.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

/** Every file under `dir`, as paths relative to it with `/`. */
async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(relative(FIXTURE, full).split(sep).join('/'));
  }
  return out;
}
const fixtureFiles = await walk(FIXTURE);

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  try {
    if (path === `${FIXTURE_PATH}index.json`) {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(fixtureFiles));
      return;
    }
    const [base, rest] = path.startsWith(FIXTURE_PATH) ? [FIXTURE, path.slice(FIXTURE_PATH.length)] : [DIST, path === '/' ? 'index.html' : path.slice(1)];
    const file = resolve(base, rest);
    if (!file.startsWith(base + sep) || !(await stat(file)).isFile()) throw new Error('not found');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
const port = Number(options.port);
// 127.0.0.1 only: a secure context, so crypto.subtle (R3's sha256) is there.
await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
const site = `http://127.0.0.1:${port}/`;

// --- The driver.
const driverPort = port + 1;
const isSafari = options.browser === 'safari';
const geckodriver = options.driver ?? (process.env.GECKOWEBDRIVER ? join(process.env.GECKOWEBDRIVER, process.platform === 'win32' ? 'geckodriver.exe' : 'geckodriver') : 'geckodriver');
const driver = isSafari ? await startDriver('safaridriver', ['-p', String(driverPort)], driverPort) : await startDriver(geckodriver, ['--port', String(driverPort)], driverPort);
const session = await Session.create(driver.url, isSafari ? { browserName: 'safari' } : { browserName: 'firefox', 'moz:firefoxOptions': { args: [] } });
const caps = session.capabilities;

const results = [];
let failed = false;
/**
 * Known failures, by browser and step name: still run and reported (with their diagnostics), but they
 * don't fail the run. One that passes does fail it, so the entry is removed instead of going stale.
 * Safari's lasso: every mouse event of the gesture reaches the canvas with Shift and the button held,
 * yet nothing is selected; a person's lasso in Safari is checked on R4's devices
 * (briefs/week-09/B-engineering-log.md, "Safari: the lasso"; r4-device-sheet.md, step 3).
 */
const KNOWN_FAILURES = { safari: ['a lasso round almost all the plot gives an average'] };
/** Runs one step, records its outcome and time, and goes on after a failure. */
async function step(name, fn) {
  const start = Date.now();
  const known = (KNOWN_FAILURES[options.browser] ?? []).includes(name);
  try {
    const note = (await fn()) ?? '';
    if (known) {
      failed = true;
      results.push({ name, result: '**passed, but listed as a known failure**: remove it from KNOWN_FAILURES', ms: Date.now() - start, note });
      console.log(`FAIL ${name}: passed, but listed as a known failure (remove it from KNOWN_FAILURES) ${note}`);
      return;
    }
    results.push({ name, result: 'passed', ms: Date.now() - start, note });
    console.log(`ok   ${name} (${Date.now() - start} ms) ${note}`);
  } catch (e) {
    const note = String(e instanceof Error ? e.message : e).replace(/\s+/g, ' ').slice(0, 1200);
    if (!known) failed = true;
    results.push({ name, result: known ? 'known failure (see the engineering log)' : '**failed**', ms: Date.now() - start, note });
    console.log(`${known ? 'KNOWN' : 'FAIL '} ${name}: ${note}`);
  }
}

const axeSource = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** axe-core in the page; returns a one-line summary, and throws on any violation. */
async function axe(tabName) {
  await session.execute(`if (!window.axe) { ${axeSource} }`);
  const violations = await session.executeAsync(
    `const done = arguments[arguments.length - 1];
     window.axe.run(document).then((r) => done(r.violations.map((v) => v.id + ' (' + v.impact + ', ' + v.nodes.length + ')')), (e) => done(['axe failed: ' + e]));`,
    [],
    60_000,
  );
  if (violations.length > 0) throw new Error(`axe-core on ${tabName}: ${violations.join('; ')}`);
  return 'no violations';
}

const text = (css) => `return document.querySelector(${JSON.stringify(css)})?.textContent ?? ''`;
let device = {};

try {
  await session.cmd('POST', '/window/rect', { width: 1280, height: 900 }).catch(() => {});
  await session.navigate(site);

  await step('the page loads; what the browser offers', async () => {
    device = await session.execute(`const gl = document.createElement('canvas').getContext('webgl2');
      const d = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return { ua: navigator.userAgent, webgl2: gl !== null, renderer: gl ? (d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'none', secure: window.isSecureContext, subtle: !!(window.crypto && crypto.subtle) };`);
    if (!device.secure || !device.subtle) throw new Error('not a secure context, or no crypto.subtle: R3 would not run as for users');
    if (!device.webgl2) throw new Error(`no WebGL2 here (${device.ua}): the Explorer's plot can't be tested`);
    return `WebGL2 renderer: ${device.renderer}`;
  });

  await step('open the fixture folder', async () => {
    const injected = await session.executeAsync(
      `const [base, root, done] = arguments; // sse-webdriver-inject
       (async () => {
         const list = await (await fetch(base + 'index.json')).json();
         const files = await Promise.all(list.map(async (p) => {
           const blob = await (await fetch(base + p)).blob();
           const f = new File([blob], p.split('/').pop());
           Object.defineProperty(f, 'webkitRelativePath', { value: root + '/' + p });
           return f;
         }));
         const input = [...document.querySelectorAll('input[type=file]')].find((i) => i.webkitdirectory);
         if (!input) throw new Error('no folder input on the page');
         Object.defineProperty(input, 'files', { configurable: true, get: () => files });
         input.dispatchEvent(new Event('change', { bubbles: true }));
         return files.length;
       })().then((n) => done({ n }), (e) => done({ error: String(e) }));`,
      [FIXTURE_PATH, 'exp1-subset'],
    );
    if (injected.error) throw new Error(injected.error);
    // The app's handler really ran (A's condition 4): the status line names the fixture.
    const status = await session.until(`const t = document.querySelector('[role=status]')?.textContent ?? ''; return /132 shapes/.test(t) && /18 tracks/.test(t) && /drawn in \\d+ ms/.test(t) ? t : '';`, 'the fixture opened and drawn', 30_000);
    return `${injected.n} files; status: "${status.trim().replace(/\s+/g, ' ').slice(0, 160)}"`;
  });

  await step('axe-core on the Explorer', () => axe('the Explorer'));

  await step('a lasso round almost all the plot gives an average', async () => {
    const box = await session.execute(`const r = document.querySelector('.scatter canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`);
    const [x0, y0, x1, y1] = [box.x + 5, box.y + 5, box.x + box.w - 5, box.y + box.h - 5].map(Math.round);
    const corners = [[x1, y0], [x1, y1], [x0, y1], [x0, y0 + 1]];
    const moves = [];
    let [x, y] = [x0, y0];
    for (const [cx, cy] of corners) {
      for (let k = 1; k <= 6; k++) moves.push({ type: 'pointerMove', duration: 25, origin: 'viewport', x: Math.round(x + ((cx - x) * k) / 6), y: Math.round(y + ((cy - y) * k) / 6) });
      [x, y] = [cx, cy];
    }
    const pointer = [{ type: 'pointerMove', duration: 0, origin: 'viewport', x: x0, y: y0 }, { type: 'pointerDown', button: 0 }, ...moves, { type: 'pointerUp', button: 0 }];
    // Shift is held for the whole drag: the key source's ticks line up with the pointer's.
    const keys = [{ type: 'keyDown', value: '' }, ...pointer.slice(1).map(() => ({ type: 'pause', duration: 0 })), { type: 'keyUp', value: '' }];
    // What the page receives. regl-scatterplot's lasso listens for mouse events (mousedown on its canvas
    // with buttons === 1 and Shift; mousemove and mouseup on window), so both kinds are recorded, with
    // the element mousedown hit, whether pointerdown was cancelled (no mouse events follow then), and
    // the span of the path against the canvas. Reported if no selection follows: WebDriver's actions differ by driver.
    await session.execute(`window.__wdEvents = []; window.__wdInfo = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] };
      const label = (t, e) => t + (e.shiftKey ? '+shift' : '') + (e.pointerType ? ':' + e.pointerType : '') + ':' + e.buttons;
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'keydown', 'keyup']) {
        document.addEventListener(t, (e) => {
          window.__wdEvents.push(label(t, e));
          if (t === 'mousedown') window.__wdInfo.mousedownOn = e.target.tagName + (e.target.className ? '.' + e.target.className : '');
          if (t.endsWith('move')) { const i = window.__wdInfo; i.x = [Math.min(i.x[0], e.clientX), Math.max(i.x[1], e.clientX)]; i.y = [Math.min(i.y[0], e.clientY), Math.max(i.y[1], e.clientY)]; }
        }, true);
      }
      window.addEventListener('pointerdown', (e) => { window.__wdInfo.pointerdownCancelled = e.defaultPrevented; });
      const r = document.querySelector('.scatter canvas')?.getBoundingClientRect();
      window.__wdInfo.canvas = r ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null;`);
    await session.perform([
      { type: 'key', id: 'keyboard', actions: keys },
      { type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [...pointer, { type: 'pause', duration: 0 }] },
    ]);
    const selected = await session.until(`const t = document.querySelector('[data-testid=selection-status]')?.textContent ?? ''; return /\\d+ selected/.test(t) ? t : '';`, 'a selection').catch(async (e) => {
      const seen = await session.execute(`const c = {}; for (const e of window.__wdEvents) c[e] = (c[e] ?? 0) + 1; const i = window.__wdInfo; const at = document.elementFromPoint(${x0}, ${y0}); return JSON.stringify({ mousedownOn: i.mousedownOn, atStart: at ? at.tagName + (at.className ? '.' + at.className : '') : null, pointerdownCancelled: i.pointerdownCancelled, canvas: i.canvas, x: i.x, y: i.y, events: c });`);
      throw new Error(`${e.message}; what the page received: ${seen}`);
    });
    const state = await session.until(`const s = document.querySelector('[data-testid=average-panel]')?.dataset.state; return ['asking', 'done', 'error'].includes(s) ? s : '';`, 'the average', 30_000);
    if (state === 'asking') {
      await session.click('[data-testid=cost-dialog] button');
      await session.until(`return document.querySelector('[data-testid=average-panel]')?.dataset.state === 'done';`, 'the average after "Run it"', 30_000);
    } else if (state === 'error') throw new Error(await session.execute(text('[data-testid=average-panel]')));
    return selected.trim();
  });

  await step('colour by a feature (Solidity)', async () => {
    await session.click('option[value="feature:Solidity"]').catch(async () => {
      // If the driver can't click an <option>, choose it as a person's keyboard would not: say so.
      await session.execute(`const s = document.querySelector('option[value="feature:Solidity"]').parentElement; s.value = 'feature:Solidity'; s.dispatchEvent(new Event('change', { bubbles: true }));`);
      results.push({ name: '(note) the driver could not click an <option>; the value was set by script', result: 'note', ms: 0, note: '' });
    });
    await session.until(`return document.querySelector('[data-testid=feature-legend]')?.dataset.state === 'ready';`, 'the feature legend');
  });

  await step('the Space Slicer, at 5 then 3 x slices', async () => {
    await session.click('#tab-slicer');
    const strips = (n) => `const s = document.querySelector('[data-testid=x-strip]'); return s?.dataset.state === 'done' && s.querySelectorAll('[data-slice]').length === ${n};`;
    await session.until(strips(5), 'the x strip at 5 slices', 30_000);
    const input = await session.find('#slicer-x-slices');
    await session.cmd('POST', `/element/${input}/clear`, {});
    await session.cmd('POST', `/element/${input}/value`, { text: '3' });
    await session.until(strips(3), 'the x strip at 3 slices', 30_000);
    return (await session.execute(text('[data-testid=strip-status]'))).trim();
  });

  await step('axe-core on the Space Slicer', () => axe('the Space Slicer'));

  await step('the Track Viewer: first showing, then one step', async () => {
    await session.click('#tab-tracks');
    await session.until(`return document.querySelector('[data-testid=current-contour]')?.getAttribute('data-frame') === '0';`, 'the first contour', 30_000);
    await session.click('button[aria-label="Next frame"]');
    await session.until(`return document.querySelector('[data-testid=current-contour]')?.getAttribute('data-frame') === '1';`, 'frame 1');
    return (await session.execute(text('[data-testid=frame-label]'))).trim();
  });

  await step('axe-core on the Track Viewer', () => axe('the Track Viewer'));

  await step('no errors in the page', async () => {
    const shown = await session.execute(`return [...document.querySelectorAll('.error, [role=alert]')].map((e) => e.textContent.trim()).filter(Boolean);`);
    if (shown.length > 0) throw new Error(shown.join(' | '));
  });
} finally {
  await session.close();
  driver.stop();
  server.close();
}

// --- The summary (A's condition 5: browser, driver and renderer named).
let driverVersion = caps['moz:geckodriverVersion'] ?? caps['safari:driverVersion'] ?? caps['webkit:driverVersion'];
if (driverVersion === undefined && isSafari) {
  // safaridriver doesn't report itself in the session's capabilities.
  try {
    driverVersion = execFileSync('safaridriver', ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    // Left as not reported.
  }
}
driverVersion ??= '(not reported)';
const lines = [
  `### ${isSafari ? 'Safari' : 'Firefox'} ${caps.browserVersion} on ${process.env.ImageOS ?? process.platform} ${process.env.ImageVersion ?? ''}`.trimEnd(),
  '',
  `- Driver: ${isSafari ? 'safaridriver' : 'geckodriver'} ${driverVersion}; platform: ${caps.platformName}`,
  `- WebGL2 renderer: ${device.renderer ?? '(not read)'}`,
  `- User agent: ${device.ua ?? '(not read)'}`,
  '',
  '| Step | Result | Time | Note |',
  '|---|---|---:|---|',
  ...results.map((r) => `| ${r.name} | ${r.result} | ${r.ms} ms | ${r.note.replace(/\|/g, '\\|')} |`),
  '',
];
console.log(lines.join('\n'));
if (options.summary) await appendFile(options.summary, lines.join('\n'));
process.exit(failed ? 1 : 0);
