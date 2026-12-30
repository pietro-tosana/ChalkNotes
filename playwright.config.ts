// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig, devices } from '@playwright/test';

const COMMUNITY_URL = 'http://localhost:8787';

// E2E runs against the production build (`vite preview`) so the service worker
// and the offline behaviour are the real ones.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    // Every spec starts as a climber who has seen the tours and had the example projects offered,
    // so it finds an empty library and no tutorial over the screen. first-run.spec.ts opts out.
    storageState: 'tests/e2e/returning-user.json',
  },
  projects: [
    {
      name: 'iphone',
      // iPhone 11 viewport and touch, rendered with Chromium.
      use: { ...devices['iPhone 11'], browserName: 'chromium' },
    },
  ],
  webServer: [
    // The community server on Node, with an empty database each time.
    {
      command: 'npm run community',
      url: `${COMMUNITY_URL}/v1/places`,
      reuseExistingServer: true,
      env: { COMMUNITY_DB: ':memory:', COMMUNITY_PORT: '8787', COMMUNITY_MODERATORS: 'the_boss' },
    },
    {
      command: 'npm run build && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: true,
      // The feedback form only exists when the build knows where to send it.
      env: { FEEDBACK_KEY: 'test-key', FEEDBACK_TO: 'feedback@example.org', COMMUNITY_URL },
      timeout: 180_000,
    },
  ],
});
