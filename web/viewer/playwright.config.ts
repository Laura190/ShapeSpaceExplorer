// Playwright end-to-end tests: the production build, served by `vite preview`, in Chromium,
// Firefox and WebKit (the engine behind Safari).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
// Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-23: one worker in CI.
// Updated by Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (R4): the installed Google
// Chrome and Microsoft Edge as projects `chrome` and `msedge` (Playwright's `channel`). They are run by
// `.github/workflows/real-browsers.yml`, on runners that have them; `ci.yml` runs only the three engines.
// They're listed only when SSE_INSTALLED_BROWSERS is set, so a bare `npm run test:e2e` doesn't need
// Chrome and Edge installed (A's note on #146).
import { defineConfig, devices } from '@playwright/test';

const inCI = Boolean(process.env.CI);
const port = 4173;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: inCI,
  // One test at a time in CI: E3's timing tests measure the machine as much as the code, and on CI's
  // 4 vCPUs two browsers spinning workers side by side pushed Chromium's second cancel over 100 ms in
  // 1 to 4 of 10 runs (briefs/week-03/B-engineering-log.md). Costs about 10 s (24 s to 35 s here).
  workers: inCI ? 1 : undefined,
  retries: inCI ? 2 : 0,
  reporter: inCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    ...(process.env.SSE_INSTALLED_BROWSERS
      ? [
          { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
          { name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
        ]
      : []),
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !inCI,
  },
});
