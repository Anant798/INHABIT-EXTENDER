// The old request handler, being moved feature by feature into feature folders (docs/plans/2026-12-modular-refactor.md).
// app.ts mounts it behind the migrated routers. What's left: the pages, their assets, the pass-through to the room's
// picture, and the state a screen gets when it connects (put together from each feature's part). Every WebSocket
// message now belongs to a feature. Protocol: docs/architecture/command-protocol.md.
import * as http from "http";
import * as fs from "fs";
import * as path from "path";
import * as net from "net";
import type { HeadtrackController } from "./headtrack";
import type { LayoutController } from "./layout";
import type { RoomCommands } from "./room";
import type { ViewController } from "./view";
import { config } from "./core/config";
import type { WsHub } from "./core/ws-hub";

const TABLET_PAGE = path.join(__dirname, "..", "..", "tablet", "index.html");
const TV_PAGE = path.join(__dirname, "..", "..", "tablet", "tv.html"); // the showroom screen: intro, then the room
const ASSETS = path.join(__dirname, "..", "..", "tablet", "assets");
const ASSET_TYPES: Record<string, string> = {
  ".svg": "image/svg+xml", ".mp4": "video/mp4", ".png": "image/png", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", // plan.json: the floor plan geometry (blender/export_room.py)
  ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg",
  ".glb": "model/gltf-binary", // the fittings in 3D (blender/export_models.py)
};

// Flat folder, known extensions only, so "/assets/../src/x" can't escape. Supports Range,
// which iPad Safari needs before it will play an mp4.
function serveAsset(req: http.IncomingMessage, res: http.ServerResponse) {
  let name: string;
  try {
    name = decodeURIComponent((req.url || "").slice("/assets/".length).split("?")[0]);
  } catch {
    return res.writeHead(400).end();
  }
  const type = ASSET_TYPES[path.extname(name).toLowerCase()];
  if (!type || /[\\/]/.test(name) || name.startsWith(".")) return res.writeHead(404).end();
  const file = path.join(ASSETS, name);
  let size: number;
  try {
    size = fs.statSync(file).size;
  } catch {
    return res.writeHead(404).end();
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])); // "bytes=-500" = last 500
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      return res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
    }
    res.writeHead(206, {
      "Content-Type": type,
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
  fs.createReadStream(file).pipe(res);
}

// The 3D room's picture (Pixel Streaming's player page and its live connection, on this PC's port 8080) passed
// through this server, so the one link that reaches the phone page also reaches the room from anywhere:
// /stream/... is the player page, /stream-ws its signalling WebSocket. The video itself goes peer to peer (WebRTC,
// public STUN relays set in tools/stream-peer-options.json).
const STREAM_PORT = config.streamPort;
function proxyStream(req: http.IncomingMessage, res: http.ServerResponse) {
  const up = http.request({ host: "127.0.0.1", port: STREAM_PORT, method: "GET", path: (req.url || "/").slice("/stream".length) || "/",
    headers: { ...req.headers, host: `127.0.0.1:${STREAM_PORT}` } }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502).end("The 3D room isn't streaming yet."); });
  up.end();
}
export function proxyStreamSocket(req: http.IncomingMessage, socket: import("stream").Duplex, head: Buffer) {
  const up = net.connect(STREAM_PORT, "127.0.0.1", () => {
    // The same upgrade request, at the stream server's root: from here on both sides just pass bytes.
    const lines = ["GET / HTTP/1.1"];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i];
      lines.push(`${k}: ${k.toLowerCase() === "host" ? `127.0.0.1:${STREAM_PORT}` : req.rawHeaders[i + 1]}`);
    }
    up.write(lines.join("\r\n") + "\r\n\r\n");
    if (head.length) up.write(head);
    socket.pipe(up).pipe(socket);
  });
  const close = () => { up.destroy(); socket.destroy(); };
  up.on("error", close);
  socket.on("error", close);
}

// The old HTTP handler (mounted in app.ts after the feature routers), and the state a screen gets when it
// connects: `roomCmd` gives the visitor's choices (room/); `view`, `layout` and `headtrack` give their parts.
// Returns the HTTP handler.
export function createLegacy(
  hub: WsHub,
  roomCmd: Pick<RoomCommands, "choices">,
  view: Pick<ViewController, "state">,
  layout: Pick<LayoutController, "state">,
  headtrack: Pick<HeadtrackController, "state">,
): (req: http.IncomingMessage, res: http.ServerResponse) => void {
  const handleHttp = (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return fs.createReadStream(TABLET_PAGE).pipe(res);
    }
    if (req.method === "GET" && (req.url === "/tv" || req.url === "/tv.html")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return fs.createReadStream(TV_PAGE).pipe(res);
    }
    if (req.method === "GET" && req.url?.startsWith("/assets/")) return serveAsset(req, res);
    if (req.method === "GET" && req.url?.startsWith("/stream/")) return proxyStream(req, res);
    res.writeHead(404).end();
  };

  // The whole state, once, to a screen that connects: one message put together from every feature's part, in
  // the order it always had.
  hub.onConnection((ws) => {
    const { camera, view: mode } = view.state();
    const plan = layout.state();
    ws.send(JSON.stringify({ type: "state", state: roomCmd.choices(), camera, view: mode, layout: plan.layout, room: plan.room,
      headtrack: headtrack.state().headtrack, ...(plan.moves ? { moves: plan.moves } : {}) }));
  });
  return handleHttp;
}
