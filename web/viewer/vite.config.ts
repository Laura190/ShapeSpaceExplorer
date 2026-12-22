// Build (Vite) and unit-test (Vitest) settings for the viewer.
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so the same build works under the GitHub Pages sub-path and when the
  // viewer is opened from a local folder (tickets H1 and L1).
  base: './',
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
