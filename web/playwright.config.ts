import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 3000);

/** Runs against the production build: `npm run build` first. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${port}`,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: { command: `npm start -- -p ${port}`, url: `http://localhost:${port}/en`, reuseExistingServer: !process.env.CI },
});
