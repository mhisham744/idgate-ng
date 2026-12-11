import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.TEST_BASE_URL || 'http://127.0.0.1:5187'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5187 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
