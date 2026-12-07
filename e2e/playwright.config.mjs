import { defineConfig } from "@playwright/test";

// End-to-end tests: a throwaway API (temporary database, test admin account
// named "admin") plus the exported Expo web build, driven in Chromium.
// Run with `npm run e2e` (builds the web app first).
const apiPort = 3100;
const webPort = 8100;
const database = `${process.env.RUNNER_TEMP || "/tmp"}/toilet-tracker-e2e-${Date.now()}.sqlite`;

export default defineConfig({
  testDir: ".",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    viewport: { width: 430, height: 900 },
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure"
  },
  webServer: [
    {
      command: "node packages/express-backend/src/server.js",
      cwd: "..",
      url: `http://127.0.0.1:${apiPort}/api/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(apiPort),
        DATABASE_PATH: database,
        JWT_SECRET: "e2e-only-secret",
        ADMIN_USERNAMES: "admin",
        RATE_LIMIT_AUTH: "200",
        RATE_LIMIT_WRITES: "500"
      }
    },
    {
      command: `node e2e/serve.mjs packages/mobile-app/dist ${webPort}`,
      cwd: "..",
      url: `http://127.0.0.1:${webPort}/`,
      reuseExistingServer: false
    }
  ]
});
