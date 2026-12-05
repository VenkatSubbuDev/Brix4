import { defineConfig, devices } from "@playwright/test";

// Local runs read Supabase keys and the optional E2E_EMAIL / E2E_PASSWORD test account from .env.local.
try {
  process.loadEnvFile(".env.local");
} catch {
  // CI passes env vars directly.
}

const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"], ["html", { open: "on-failure" }]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    // Locally use the installed Google Chrome (Windows may block Playwright's downloaded Chromium).
    // CI uses the bundled Chromium. E2E_CHANNEL=msedge or E2E_CHANNEL=chromium to change.
    channel: process.env.CI ? undefined : (process.env.E2E_CHANNEL ?? "chrome"),
    // Headed runs (npm run e2e:watch) slow every step down so you can follow along. E2E_SLOWMO overrides.
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? (process.argv.includes("--headed") ? 600 : 0)) }
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } }
  ],
  webServer: {
    command: process.env.CI ? `npm run start -- --port ${port}` : `npm run dev -- --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000
  }
});
