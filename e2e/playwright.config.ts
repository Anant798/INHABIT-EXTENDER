// Playwright for the whole system (docs/plans/2026-12-e2e-tests.md). The installed Chrome, never a downloaded
// browser: it is the phone's own engine (Chrome on Android), and nothing has to be fetched or kept up to date. Every
// test starts its own control server (fixtures/server.ts), so the suite runs beside the demo and tests never share
// state.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    channel: "chrome",
    // The intro video never shows with reduced motion asked for, so the tests start at the cards.
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      // The phone page: a phone-sized screen with touch (Chrome stands in for the phone's browser).
      name: "phone",
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
  ],
});
