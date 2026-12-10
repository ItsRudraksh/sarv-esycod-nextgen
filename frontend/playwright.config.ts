import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://localhost:5173',
  },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: 'iphone-duo-outer-portrait',  use: { viewport: { width: 382, height: 580 }, hasTouch: true } },
    { name: 'iphone-duo-outer-landscape', use: { viewport: { width: 594, height: 368 }, hasTouch: true } },
    { name: 'iphone-duo-split-view',      use: { viewport: { width: 385, height: 571 }, hasTouch: true } },
    { name: 'iphone-duo-inner-portrait',  use: { viewport: { width: 669, height: 867 }, hasTouch: true } },
    { name: 'iphone-duo-inner-landscape', use: { viewport: { width: 951, height: 585 }, hasTouch: true } },
    { name: 'desktop-standard',           use: { viewport: { width: 1440, height: 900 } } },
  ],
});
