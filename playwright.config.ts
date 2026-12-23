import { defineConfig, devices } from '@playwright/test';
import { PREVIEW_PORT } from './vite.config';

const baseURL = `http://localhost:${PREVIEW_PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: process.env['E2E_RESULTS'] ?? 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  // Always builds and tests the production build (needed for the offline/service-worker checks
  // in US5). Never reuses a running server, so a stale preview can't be tested by mistake:
  // stop any `npm run preview` you have open before running the e2e suite.
  webServer: {
    // With E2E_PORT set (several engineers testing at once) Vite's per-project process lock is
    // bypassed so each run can build and serve its own output directory.
    command: process.env['E2E_PORT']
      ? 'npx vite build --bypass-lock && npx vite preview --bypass-lock'
      : 'npm run build && npm run preview',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
