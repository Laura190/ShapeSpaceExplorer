// Build (Vite) and unit-test (Vitest) settings for the viewer.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so the same build works under the GitHub Pages sub-path and when the
  // viewer is opened from a local folder (tickets H1 and L1).
  base: './',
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
