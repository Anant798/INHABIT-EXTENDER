// The control server's one logger (pino): JSON lines, one child per component, so every line says where it
// came from. Readable in development with `npm run dev` (piped through pino-pretty), silent in tests.
// Never log audio, camera frames, transcripts tied to a person, or secrets.
import pino from "pino";
import { config } from "./config";

export type Logger = pino.Logger;
export type Component = "server" | "http" | "ws" | "voice" | "headtrack" | "floorplan" | "layout" | "pages" | "tile";

export function createLogger(level: string, destination?: pino.DestinationStream): Logger {
  return pino({ level, base: { app: "control-server" } }, destination);
}

export const logger = createLogger(config.logLevel);

export function componentLogger(component: Component, root: Logger = logger): Logger {
  return root.child({ component });
}

// Every unexpected error goes through here, so an error tracker can be plugged in later in this one place
// (it must work offline: buffer locally, send when back online). For now it is logged.
export function reportError(log: Logger, err: unknown, msg: string, fields: Record<string, unknown> = {}): void {
  log.error({ ...fields, err }, msg);
}
