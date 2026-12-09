// Every HTTP request gets an id, returned in the X-Request-Id header, and one log line when it is done (rules §7):
// method, path, status and duration, so a reply a screen saw can be found in the log. WebSocket messages are not
// HTTP requests and don't pass through here.
import { randomUUID } from "crypto";
import { performance } from "perf_hooks";
import type { RequestHandler, Response } from "express";
import type { Logger } from "./logger";

export const REQUEST_ID_HEADER = "X-Request-Id";

export type RequestLevel = "error" | "warn" | "info" | "debug";

// How loud a finished request is logged, or null when it isn't: health checks never (a watchdog polls them);
// 5xx error, 4xx warn, the rest info, except the pages' files and the room's picture (videos in pieces, the
// player's files), which are many and dull when they work.
export function requestLevel(path: string, status: number): RequestLevel | null {
  if (path === "/health") return null;
  if (status >= 500) return "error";
  if (status >= 400) return "warn";
  if (path.startsWith("/assets/") || path.startsWith("/stream/")) return "debug";
  return "info";
}

export interface RequestLogOptions {
  newId?: () => string;
  /** Milliseconds, for the duration only. */
  now?: () => number;
}

// Mounted first in app.ts, so every route's reply carries the id. A request the client gave up on before the
// reply was written is still logged, marked aborted.
export function requestLog(log: Logger, options: RequestLogOptions = {}): RequestHandler {
  const newId = options.newId ?? randomUUID;
  const now = options.now ?? (() => performance.now());
  return (req, res, next) => {
    const id = newId();
    const start = now();
    const path = req.path; // as it arrived: a router may change req.url on the way
    res.locals.requestId = id;
    res.setHeader(REQUEST_ID_HEADER, id);
    res.on("close", () => {
      const level = requestLevel(path, res.statusCode);
      if (!level) return;
      const fields: Record<string, unknown> = {
        requestId: id,
        method: req.method,
        path,
        status: res.statusCode,
        ms: Math.round(now() - start),
      };
      if (!res.writableFinished) fields.aborted = true;
      log[level](fields, "Request");
    });
    next();
  };
}

// The id requestLog gave this request, for other log lines about it (e.g. the error handler's).
export function requestId(res: Response): string | undefined {
  const id: unknown = res.locals.requestId;
  return typeof id === "string" ? id : undefined;
}
