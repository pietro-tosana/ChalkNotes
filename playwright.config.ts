import { defineConfig, devices } from '@playwright/test';

// E2E runs against the production build (`vite preview`) so the service worker
// and the offline behaviour are the real ones.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
  },
  projects: [
    {
      name: 'iphone',
      // iPhone 11 viewport and touch, rendered with Chromium.
      use: { ...devices['iPhone 11'], browserName: 'chromium' },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    // The feedback form only exists when the build knows where to send it.
    env: { FEEDBACK_KEY: 'test-key', FEEDBACK_TO: 'feedback@example.org' },
    timeout: 180_000,
  },
});
