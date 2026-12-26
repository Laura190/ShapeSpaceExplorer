// `node scripts/check-dist-clean.mjs [dist]`: fails if the production build holds anything of the
// WebDriver smoke set (e2e/webdriver/). That set opens the fixture from its own server by setting files
// on the folder input from outside the app; Release 1 never loads data over the network (plan §8 line 7),
// so none of it may ever reach `dist/`, for example if someone moved the helper into `src/` (A's
// condition 1, B's week-9 log). Run by ci.yml's viewer job after the build.
// Exit 0 if clean, 1 if a marker is found (the file and the marker are printed), 2 if there's no dist/.
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (week 9, R4).
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** Names that only the WebDriver smoke set uses. */
export const MARKERS = ['__sse_wd_fixture__', 'sse-webdriver-inject', 'webdriver/client.mjs', 'webdriver/smoke.mjs', 'WebDriverError'];

const dist = process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url));

/** Every file under `dir`. */
async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    out.push(...(entry.isDirectory() ? await walk(full) : [full]));
  }
  return out;
}

let files;
try {
  files = await walk(dist);
} catch {
  console.error(`No build at ${dist}: run npm run build first.`);
  process.exit(2);
}
const found = [];
for (const file of files) {
  const body = await readFile(file, 'latin1');
  for (const marker of MARKERS) if (body.includes(marker)) found.push(`${relative(dist, file)}: ${marker}`);
}
if (found.length > 0) {
  console.error(`The production build holds test-only code of the WebDriver smoke set:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`dist/ is clean: ${files.length} files, none holds a WebDriver smoke-set marker (${MARKERS.join(', ')}).`);
