// Typed errors and the one place they become replies (rules §5). Controllers and services throw; the error
// handler answers. New routes reply {"message", "code", "details"}; routes that existed before keep the
// shapes the pages read ({"error": ...}) until they are versioned.
import type { ErrorRequestHandler } from "express";
import type { ErrorBody } from "../generated/common/error";
import type { WsError } from "../generated/common/ws-error";
import { reportError, type Logger } from "./logger";
import { requestId } from "./requests";

export type { ErrorBody };

export class HttpError extends Error {
  /** The body to answer with instead of {message, code, details}: set (with oldReply) by routes that existed
   *  before that shape, so their replies don't change. */
  reply?: Record<string, unknown>;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown[] = [],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequest extends HttpError {
  constructor(message: string, details: unknown[] = []) {
    super(400, "BAD_REQUEST", message, details);
  }
}
export class PayloadTooLarge extends HttpError {
  constructor(message: string) {
    super(413, "PAYLOAD_TOO_LARGE", message);
  }
}
export class UnsupportedType extends HttpError {
  constructor(message: string) {
    super(415, "UNSUPPORTED_TYPE", message);
  }
}
export class Unprocessable extends HttpError {
  constructor(message: string, details: unknown[] = []) {
    super(422, "UNPROCESSABLE", message, details);
  }
}
export class ServiceUnavailable extends HttpError {
  constructor(message: string) {
    super(503, "SERVICE_UNAVAILABLE", message);
  }
}

// A WebSocket message the server won't act on. Thrown by a feature's message handler; the hub answers the
// sender with {"type":"error","reason":...} (bad_command also echoes what was received) and nothing changes.
export class MessageRefused extends Error {
  constructor(readonly reason: Exclude<WsError["reason"], "bad_json">) {
    super(`Message refused: ${reason}`);
    this.name = "MessageRefused";
  }
}

// A route that existed before the {message, code, details} shape answers this error with its old body (rules §5).
export function oldReply<E extends HttpError>(err: E, body: Record<string, unknown>): E {
  err.reply = body;
  return err;
}

export function errorBody(err: unknown): { status: number; body: ErrorBody } {
  if (err instanceof HttpError)
    return { status: err.status, body: { message: err.message, code: err.code, details: err.details } };
  return { status: 500, body: { message: "Something went wrong on the server.", code: "INTERNAL", details: [] } };
}

export interface ErrorHandlerOptions {
  /** The log message for an unknown error. */
  what?: string;
  /** The body of the 500 for an unknown error, for a route that had its own before (e.g. {"error":"internal"}). */
  internal?: Record<string, unknown>;
}

// Mounted last in app.ts, and inside the router of a route that keeps its old error replies (with `internal`).
// Unknown errors are reported (an error tracker plugs in there later) and answer 500.
export function errorHandler(log: Logger, options: ErrorHandlerOptions = {}): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const { status, body } = errorBody(err);
    if (status >= 500)
      reportError(log, err, options.what ?? "Request failed", {
        requestId: requestId(res),
        method: req.method,
        path: req.path,
      });
    if (res.headersSent) return void res.end();
    const reply = err instanceof HttpError ? (err.reply ?? body) : (options.internal ?? body);
    // Written as core/http's sendJson does (no charset, no ETag); not imported, since http.ts uses these errors.
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(reply));
  };
}
