import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E config for storefront browser flows (opt-in — NOT part of `npm test`/`next build`).
 *
 * Run with `npm run test:e2e`. The specs in `e2e/` drive a real browser against the dev server, so a
 * LOCAL Supabase must be up (the search catalogue reads it) and the browser must be installed once:
 *   npx playwright install chromium
 * Locally it reuses an already-running dev server; otherwise it starts one.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "list" : [["list"]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
