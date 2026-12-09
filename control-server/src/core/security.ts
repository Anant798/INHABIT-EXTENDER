// Security headers on the server's own replies (rules §8): no type sniffing, no framing by other sites, no
// referrer sent to other sites. Written here instead of a package: three fixed headers. The room's picture under
// /stream/ is Pixel Streaming's own page and replies, passed through as they are, so it gets none.
// The TV page's Content-Security-Policy is the pages feature's (pages/csp.ts): it is per page, and the phone page
// still runs inline scripts (phase 12).
import type { RequestHandler } from "express";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "same-origin",
};

export function securityHeaders(): RequestHandler {
  return (req, res, next) => {
    if (!req.path.startsWith("/stream/"))
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    next();
  };
}
