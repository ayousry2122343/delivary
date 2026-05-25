import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'html',
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'customer-web',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3200',
      },
    },
    {
      name: 'customer-web-mobile',
      use: {
        ...devices['iPhone 14'],
        baseURL: 'http://localhost:3200',
      },
    },
    {
      name: 'admin-web',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3100',
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @delivary/customer-web dev',
      port: 3200,
      reuseExistingServer: !process.env.CI,
      cwd: '../..',
    },
    {
      command: 'pnpm --filter @delivary/admin-web dev',
      port: 3100,
      reuseExistingServer: !process.env.CI,
      cwd: '../..',
    },
  ],
});
