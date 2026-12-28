// The pages' Content-Security-Policy (rules §8): everything they load comes from this server. Pixel Streaming's
// player page in the TV's /stream/ iframe is a document of its own: this policy doesn't reach it.
import type { Page } from "./pages.service";

/** Hosts a Host header may name (a name or address and a port); anything else leaves the WebSocket to 'self'. */
const HOST = /^[A-Za-z0-9.-]+(:\d{1,5})?$|^\[[0-9A-Fa-f:.]+\](:\d{1,5})?$/;

// The phone HTML still has three small inline scripts. Hash these exact built
// contents instead of enabling unsafe-inline. Update the hashes when those
// scripts change; the TV page remains external-script-only.
const PHONE_INLINE_SCRIPT_HASHES = [
  "'sha256-to2CX9egzmczEQWrOXWLMY78nWgEmBhZUa5Z2LiZg5I='",
  "'sha256-a4tS3lgLQp9Go3veEijH6YfwKQDKvOvzYyaBlapISBA='",
  "'sha256-dUl4wFBMUwWe2FdLi2GJAOq7e0+1WPWvEBNhL+EZwvs='",
] as const;

/** The policy for `page` reached at `host`. connect-src names the page's own ws:// and wss:// too, for browsers
 * whose 'self' doesn't cover WebSockets yet. */
export function pagePolicy(page: Page, host: string | undefined): string {
  const sockets = host && HOST.test(host) ? ` ws://${host} wss://${host}` : "";
  const phone = page === "phone";
  return [
    "default-src 'self'",
  `script-src 'self'${phone ? ` ${PHONE_INLINE_SCRIPT_HASHES.join(" ")}` : ""}`, // only the phone's exact inline scripts; no unsafe-inline
    "style-src 'self' 'unsafe-inline'", // plan.js draws its side panel with style attributes
    "img-src 'self' data: blob:", // thumbnails and tiles; the floor-plan reader's preview is a data: URL; the 3D
    // models' textures are blob: URLs
    phone ? "media-src 'self' data:" : "media-src 'self'", // the intro video; the phone's spoken replies are data: WAVs
    // the page's WebSocket, /catalogue, /floorplan, /voice, plan.json, the 3D models; the 3D viewer reads the models'
    // textures from blob: URLs
    `connect-src 'self'${phone ? " blob:" : ""}${sockets}`,
    phone ? "frame-src 'none'" : "frame-src 'self'", // the TV's room picture: /stream/
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}
