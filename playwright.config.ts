import { defineConfig, devices } from '@playwright/test';

// WebKit with an iPhone 15 viewport is the closest to iOS Safari (PWA_EDITION.md).
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173/kaya/',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'iphone-webkit', use: { ...devices['iPhone 15'] } }],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/kaya/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
