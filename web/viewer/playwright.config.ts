// Playwright end-to-end tests: the production build, served by `vite preview`, in Chromium,
// Firefox and WebKit (the engine behind Safari).
// Author: Claude (Opus 5.5, claude-opus-5-5), working as A, 2026-12-21 (ticket F2).
import { defineConfig, devices } from '@playwright/test';

const inCI = Boolean(process.env.CI);
const port = 4173;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: inCI,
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
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !inCI,
  },
});
