// Pure rules for the pass-through to the room's picture: what is asked of the stream server for a request
// that came in under /stream.
import type { IncomingHttpHeaders } from "http";

export const STREAM_HOST = "127.0.0.1"; // Pixel Streaming runs on this PC

// "/stream/player.html?x=1" → "/player.html?x=1"; "/stream/" → "/".
export function upstreamPath(url: string): string {
  return url.slice("/stream".length) || "/";
}

// The same headers, with Host naming the stream server.
export function upstreamHeaders(headers: IncomingHttpHeaders, port: number): IncomingHttpHeaders {
  return { ...headers, host: `${STREAM_HOST}:${port}` };
}

// The same WebSocket upgrade request (headers in their order and spelling), at the stream server's root and
// with Host naming it. `rawHeaders` is Node's flat [name, value, name, value, ...] list.
export function upgradeRequest(rawHeaders: readonly string[], port: number): string {
  const lines = ["GET / HTTP/1.1"];
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = rawHeaders[i];
    lines.push(`${name}: ${name.toLowerCase() === "host" ? `${STREAM_HOST}:${port}` : rawHeaders[i + 1]}`);
  }
  return lines.join("\r\n") + "\r\n\r\n";
}
