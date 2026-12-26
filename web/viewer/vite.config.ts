// Build (Vite) and unit-test (Vitest) settings for the viewer.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
// Updated 2026-12-26 by Claude (Opus 5.5, claude-opus-5-5), working as A (week 9, P5): the third-party
// notices, and the version and commit the status strip shows.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { thirdPartyNotices } from './scripts/third-party-notices.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as { version: string };

/** The commit being built, for bug reports: Actions' GITHUB_SHA, else git's; 'unknown' without either. */
function commit(): string {
  // GITHUB_SHA is the pushed commit in the Pages workflow (pushes to master). In a pull request's CI
  // it is GitHub's merge commit, which is on no branch, so a PR build's strip names that (B's review
  // of #141).
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 12);
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  // Relative asset paths, so the same build works under the GitHub Pages sub-path and from any other
  // path it is served from, such as `vite preview` or a local web server (tickets H1 and L1). It is
  // not opened as a file:// page: module workers need a server. (Reworded 2026-12-23 by Claude, Opus
  // 5.5, claude-opus-5-5, as A: the data is opened from a local folder, the viewer is not.)
  base: './',
  // Shown in the status strip (StatusStrip.tsx), so a bug report can say which build it is.
  define: {
    'import.meta.env.VITE_SSE_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_SSE_COMMIT': JSON.stringify(commit()),
  },
  // dist/THIRD-PARTY-NOTICES.txt, from the production dependencies' own licence files.
  plugins: [thirdPartyNotices(root)],
  // The workers are bundled in their own pass: the same check, with nothing written.
  worker: { plugins: () => [thirdPartyNotices(root, { checkOnly: true })] },
  build: {
    rolldownOptions: {
      // The viewer, plus B's check pages (L1, E3), so they ship with every build and deploy (H1).
      // Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-22 (tickets L1, E3);
      // merge repaired by A, 2026-12-22.
      input: {
        main: 'index.html',
        'check-folder': 'check-folder.html',
        'check-workers': 'check-workers.html',
        // A's drawing check (week 4, X0 decision 2), for the client's integrated-graphics laptop.
        'check-scatter': 'check-scatter.html',
        // A's averaging check (E5): an exact average over a whole bundle in real workers.
        'check-average': 'check-average.html',
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
