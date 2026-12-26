// R4 look-first probe: what each GitHub runner offers (browser versions, WebGL2, WebDriver folder input).
// Throwaway: lives only on the branch b9-runner-probe. Author: Claude (Opus 5.5, claude-opus-5-5), as B, 2026-12-26.
import { createServer } from 'node:http';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(resolve('web/viewer/package.json'));
const pw = require('@playwright/test');

const os = process.platform;
const out = [];
const log = (o) => { out.push(o); console.log(JSON.stringify(o)); };

// A folder to offer to <input webkitdirectory>.
const dir = resolve('probe-folder');
mkdirSync(join(dir, 'sub'), { recursive: true });
writeFileSync(join(dir, 'a.txt'), 'a'); writeFileSync(join(dir, 'sub', 'b.txt'), 'b');

const PAGE = `<!doctype html><title>probe</title>
<input id="d" type="file" webkitdirectory multiple><input id="f" type="file">
<canvas id="c"></canvas><script>
window.probe = () => {
  const c = document.createElement('canvas'); const gl = c.getContext('webgl2');
  let renderer = null, exts = null;
  if (gl) { const d = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    exts = ['EXT_color_buffer_float','OES_texture_float_linear','WEBGL_lose_context','ANGLE_instanced_arrays'].filter(e => gl.getExtension(e)); }
  return { ua: navigator.userAgent, webgl2: !!gl, renderer, exts, deviceMemory: navigator.deviceMemory ?? null,
    cores: navigator.hardwareConcurrency, showDirectoryPicker: 'showDirectoryPicker' in window,
    webkitdirectory: 'webkitdirectory' in document.createElement('input') };
};
window.files = (id) => [...document.getElementById(id).files].map(f => f.webkitRelativePath || f.name);
</script>`;
const server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGE); });
await new Promise((ok) => server.listen(8765, ok));
const URL = 'http://localhost:8765/';

// --- Playwright ---
const targets = [
  ['chromium', {}], ['chromium', { channel: 'chrome' }], ['chromium', { channel: 'msedge' }],
  ['firefox', {}], ['webkit', {}],
];
const modes = os === 'linux' && !process.env.DISPLAY ? [true] : [true, false];
for (const [engine, opts] of targets) for (const headless of modes) {
  const name = `playwright ${engine}${opts.channel ? ' channel=' + opts.channel : ''} headless=${headless}`;
  try {
    const b = await pw[engine].launch({ ...opts, headless, timeout: 60000 });
    const p = await b.newPage(); await p.goto(URL);
    const r = await p.evaluate('probe()');
    await p.locator('#d').setInputFiles(dir);
    log({ tool: name, version: b.version(), ...r, dirFiles: await p.evaluate("files('d')") });
    await b.close();
  } catch (e) { log({ tool: name, error: String(e.message).split('\n')[0] }); }
}

// --- WebDriver, with fetch ---
async function wd(driverCmd, args, port, caps, label) {
  const proc = spawn(driverCmd, args, { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  const call = async (m, p, body) => {
    const res = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json(); if (j.value && j.value.error) throw new Error(`${p}: ${j.value.error}: ${j.value.message}`); return j.value;
  };
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(base + '/status'); break; } catch { await new Promise(r => setTimeout(r, 500)); } }
    const s = await call('POST', '/session', { capabilities: { alwaysMatch: caps } });
    const sid = s.sessionId; const S = `/session/${sid}`;
    try {
      await call('POST', S + '/url', { url: URL });
      const r = await call('POST', S + '/execute/sync', { script: 'return probe()', args: [] });
      const result = { tool: label, version: s.capabilities.browserVersion, driver: s.capabilities[Object.keys(s.capabilities).find(k => k.endsWith('driverVersion') || k === 'moz:geckodriverVersion')] ?? null, ...r };
      for (const [id, path] of [['f', join(dir, 'a.txt')], ['d', dir]]) {
        try {
          const el = await call('POST', S + '/element', { using: 'css selector', value: '#' + id });
          const ref = Object.values(el)[0];
          await call('POST', `${S}/element/${ref}/value`, { text: path });
          result[id === 'd' ? 'dirFiles' : 'fileFiles'] = await call('POST', S + '/execute/sync', { script: `return files('${id}')`, args: [] });
        } catch (e) { result[id === 'd' ? 'dirFiles' : 'fileFiles'] = 'ERROR ' + String(e.message).slice(0, 200); }
      }
      log(result);
    } finally { await call('DELETE', S).catch(() => {}); }
  } catch (e) { log({ tool: label, error: String(e.message).slice(0, 300) }); }
  finally { proc.kill(); }
}
const gecko = process.env.GECKOWEBDRIVER ? join(process.env.GECKOWEBDRIVER, os === 'win32' ? 'geckodriver.exe' : 'geckodriver') : 'geckodriver';
for (const headless of modes) {
  await wd(gecko, ['--port', '4444'], 4444, { browserName: 'firefox', 'moz:firefoxOptions': { args: headless ? ['-headless'] : [] } }, `webdriver installed-firefox headless=${headless}`);
}
if (os === 'darwin') await wd('safaridriver', ['-p', '4445'], 4445, { browserName: 'safari' }, 'webdriver safari');

const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return 'ERROR ' + String(e.message).split('\n')[0]; } };
log({ image: `${process.env.ImageOS} ${process.env.ImageVersion}`, os: sh(os === 'win32' ? 'ver' : 'uname -a'),
  safari: os === 'darwin' ? sh('defaults read /Applications/Safari.app/Contents/Info CFBundleShortVersionString') : null,
  safaridriver: os === 'darwin' ? sh('safaridriver --version') : null, cores: (await import('node:os')).cpus().length,
  memGB: Math.round((await import('node:os')).totalmem() / 2 ** 30) });
writeFileSync(`probe-${os}${process.env.DISPLAY ? '-xvfb' : ''}.json`, JSON.stringify(out, null, 2));
server.close();
process.exit(0);
