import { defineConfig } from '@playwright/test';

// Playwright browser tests (Phase 3). Run with `npm run test:e2e`.
// The web server is started on a TEMPORARY seeded database (tests/e2e/start-server.js), so the
// tests never touch data/aero.db. Every test resets the demo data first (tests/e2e/helpers.js).
const PORT = Number(process.env.E2E_PORT || 3100);

// Optional: use an already installed Chromium instead of Playwright's own download
// (only needed where `npx playwright install chromium` cannot download; DECISIONS.md D-92).
const launchOptions = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  // One shared server and database: run the tests one at a time.
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    launchOptions,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Desktop viewport from TEST_PLAN.md QR_03 (1280x800). Runs every test.
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    // Phone viewport from TEST_PLAN.md QR_03 (360x740), touch input. Runs the QR_03 click count.
    {
      name: 'phone',
      testMatch: /qr03\.spec\.js/,
      use: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: 'node tests/e2e/start-server.js',
    url: `http://127.0.0.1:${PORT}/api/demo/accounts`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PORT), NODE_ENV: 'test' },
  },
});
