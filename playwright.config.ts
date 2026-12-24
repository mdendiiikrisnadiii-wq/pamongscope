import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against a local Supabase stack (npm run db:start) and the app
 * with AI_PROVIDER=mock, so no Anthropic key is needed and no tokens are spent.
 * Every AI result produced in these runs is stored with is_demo = true.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    // Use a preinstalled Chromium when the environment provides one (CI images, sandboxes).
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
  ],
  webServer: {
    command: "npm run dev -- -p 3000 -H 127.0.0.1",
    url: "http://127.0.0.1:3000/login",
    reuseExistingServer: true,
    timeout: 120_000,
    env: { AI_PROVIDER: "mock" },
  },
});
