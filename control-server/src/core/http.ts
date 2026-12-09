// HTTP helpers every feature may use. Replies are written exactly as the server wrote them before Express
// (same status, headers and bytes), so the pages and Unreal can't tell the difference.
import type { IncomingMessage, ServerResponse } from "http";
import { Router, type RequestHandler } from "express";
import { PayloadTooLarge, oldReply } from "./errors";

export const MAX_BODY = 10 * 1024 * 1024; // 10 MB: a minute of compressed audio is far less

// Routers match paths exactly, as the old handler did: "/Catalogue" and "/catalogue/" are not "/catalogue".
export function createRouter(): Router {
  return Router({ strict: true, caseSensitive: true });
}

// "Content-Type: application/json" with no charset and no ETag, as before (res.json would add both).
export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

// An unknown route: an empty 404, not Express's HTML page.
export function notFound(_req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(404).end();
}

// The whole request body, refused with PayloadTooLarge past the limit (the upload is cut off there).
export function readBody(req: IncomingMessage, limit = MAX_BODY): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new PayloadTooLarge(`The body is over ${limit} bytes.`));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Middleware for a route that takes a body: reads it whole, whatever its type, into req.body as a Buffer; the
// route checks it next. Past the limit: PayloadTooLarge, answered with `tooLarge` when the route had its own
// reply for that before Express.
export function rawBody(options: { limit?: number; tooLarge?: Record<string, unknown> } = {}): RequestHandler {
  return (req, _res, next) => {
    readBody(req, options.limit).then(
      (body) => {
        req.body = body;
        next();
      },
      (err: unknown) =>
        next(err instanceof PayloadTooLarge && options.tooLarge ? oldReply(err, options.tooLarge) : err),
    );
  };
}
