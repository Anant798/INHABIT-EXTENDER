// The TV page's Content-Security-Policy (rules §8): everything it loads comes from this server. The phone page has
// none yet (it still runs inline scripts; phase 12 rebuilds it). Pixel Streaming's player page in the /stream/
// iframe is a document of its own: this policy doesn't reach it.

/** Hosts a Host header may name (a name or address and a port); anything else leaves the WebSocket to 'self'. */
const HOST = /^[A-Za-z0-9.-]+(:\d{1,5})?$|^\[[0-9A-Fa-f:.]+\](:\d{1,5})?$/;

/** The policy for a page reached at `host`. connect-src names the page's own ws:// and wss:// too, for browsers
 * whose 'self' doesn't cover WebSockets yet. */
export function tvPagePolicy(host: string | undefined): string {
  const sockets = host && HOST.test(host) ? ` ws://${host} wss://${host}` : "";
  return [
    "default-src 'self'",
    "script-src 'self'", // the built bundle (/app/) and the plan's plain scripts (/assets/)
    "style-src 'self' 'unsafe-inline'", // plan.js draws its side panel with style attributes
    "img-src 'self' data: blob:", // thumbnails and tiles; the floor-plan reader's preview is a data: URL
    "media-src 'self'", // the intro video
    `connect-src 'self'${sockets}`, // the page's WebSocket, /catalogue, /floorplan, plan.json
    "frame-src 'self'", // the room's picture: /stream/
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}
