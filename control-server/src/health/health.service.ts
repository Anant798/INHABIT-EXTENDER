// Whether the control server is up: its version and how long it has run. The clock is passed in (app.ts gives
// Date.now), so tests can fix the time.
import * as fs from "fs";
import * as path from "path";
import type { Health } from "../generated/health/health";

// control-server/package.json, from dist/health (compiled) or src/health (ts-node); the client package ships it too.
const PACKAGE_JSON = path.join(__dirname, "..", "..", "package.json");

export function appVersion(file = PACKAGE_JSON): string {
  const { version } = JSON.parse(fs.readFileSync(file, "utf8")) as { version?: unknown };
  if (typeof version !== "string" || !version) throw new Error(`${file} has no version`);
  return version;
}

export interface HealthService {
  check(): Health;
}

export function createHealthService(opts: { version: string; now: () => number }): HealthService {
  const startedAt = opts.now();
  return {
    check: () => ({
      status: "ok",
      version: opts.version,
      uptime: Math.max(0, Math.floor((opts.now() - startedAt) / 1000)),
    }),
  };
}
