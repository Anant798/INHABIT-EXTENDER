// The tests' fixtures: `server` (a control server of the test's own) and `unreal` (a stand-in Unreal connected to
// it). Pages open at `baseURL`, which points at the test's server. Tests import `test` and `expect` from here.
import { test as base, expect } from "@playwright/test";
import { type RunningServer, startServer } from "./server.js";
import { type StandInUnreal, connectUnreal } from "./unreal.js";

export const test = base.extend<{ server: RunningServer; unreal: StandInUnreal }>({
  // Playwright needs the object pattern even when a fixture uses no other fixture.
  // eslint-disable-next-line no-empty-pattern
  server: async ({}, use, testInfo) => {
    const server = await startServer();
    try {
      await use(server);
    } finally {
      await server.stop();
      if (testInfo.status !== testInfo.expectedStatus)
        await testInfo.attach("server log", { body: server.output(), contentType: "text/plain" });
    }
  },
  unreal: async ({ server }, use) => {
    const unreal = await connectUnreal(server.wsUrl);
    try {
      await use(unreal);
    } finally {
      unreal.close();
    }
  },
  baseURL: async ({ server }, use) => use(server.url),
});

export { expect };
