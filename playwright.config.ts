import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression config.
 *
 * - Baselines live next to the specs in tests/__screenshots__/<project>/...
 *   (no OS suffix, so generate and commit them from ONE platform: Linux CI).
 * - maxDiffPixelRatio is the global "how much may change" budget.
 *   Override per assertion when a component needs a tighter/looser contract.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01, // fail when more than 1% of pixels differ
      threshold: 0.2, // per-pixel colour tolerance (0..1, YIQ space)
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
  use: {
    baseURL: process.env.BASE_URL || 'https://demo.playwright.dev/todomvc/',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 5'] },
    },
  ],
});
