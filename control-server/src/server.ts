// The old request handler, being moved feature by feature into feature folders (docs/plans/2026-12-modular-refactor.md).
// app.ts mounts it behind the migrated routers, and it takes every WebSocket message no feature has registered.
// The visitor's choices and undo live in room/; this file changes them only through its commands and listens
// to its events. The camera and view live in view/, the plan moves and room size in layout/.
// Protocol: docs/architecture/command-protocol.md.
// POST /voice takes audio (or {"text":...}) and answers with a spoken reply.
import * as http from "http";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import * as net from "net";
import { execFile, spawn, ChildProcess } from "child_process";
import { randomUUID } from "crypto";
import type { WebSocket } from "ws";
import { handle, addressed, describe, Pending, Action } from "./intent";
import { transcribe, speak, sttAvailable, ttsAvailable } from "./voice";
import { NAMES } from "./catalogue";
import type { LayoutController } from "./layout";
import type { RoomCommands, RoomEvents } from "./room";
import type { ViewController } from "./view";
import { config } from "./core/config";
import type { EventSource } from "./core/events";
import { componentLogger, reportError } from "./core/logger";
import { readBody, sendJson } from "./core/http";
import type { WsHub } from "./core/ws-hub";

const headtrackLog = componentLogger("headtrack");
const voiceLog = componentLogger("voice");
const floorplanLog = componentLogger("floorplan");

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
const PENDING_TTL_MS = 60_000; // an unanswered "which one?" is forgotten after a minute

// An uploaded floor plan (PDF or image) read by tools/floorplan/read_plan.py (XPLOR's segmenter): the room's
// inside size and its door, plus a preview. Python with torch: INHABIT_PYTHON, else tools/bin/python.
const TOOLS = config.toolsDir;
const PYTHON = config.python;
export function readFloorPlan(file: string): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    execFile(PYTHON, ["-W", "ignore", path.join(TOOLS, "floorplan", "read_plan.py"), file],
      { timeout: 120_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
        try {
          resolve(JSON.parse(stdout.trim().split("\n").pop() || ""));
        } catch {
          resolve({ error: err ? `The plan reader didn't run (${err.message.split("\n")[0]})` : "The plan reader gave no answer." });
        }
      });
  });
}
const PLAN_TYPES: Record<string, string> = { "application/pdf": ".pdf", "image/png": ".png", "image/jpeg": ".jpg" };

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

// The old HTTP handler (mounted in app.ts after the feature routers) and its WebSocket messages (registered
// on the hub). `roomCmd` changes the visitor's choices (room/); `view` and `layout` give their parts of the state
// a screen gets when it connects. Returns the HTTP handler. Subscribes to the room's session-ended first, so
// headtrack goes out before the view's and the plan's resets (app.ts subscribes those after this).
export function createLegacy(
  hub: WsHub,
  roomCmd: RoomCommands,
  roomEvents: EventSource<RoomEvents>,
  view: Pick<ViewController, "state">,
  layout: Pick<LayoutController, "state">,
): (req: http.IncomingMessage, res: http.ServerResponse) => void {
  // shortcut: dialogue state keyed by a client-sent session id; fine for one showroom, add auth for multi-tenant.
  const dialogues = new Map<string, { pending: Pending; at: number }>();
  const broadcast = hub.broadcast;
  // Head tracking (tools/headtrack/head_track.py) from the camera of the device showing the room: the screen that
  // turns it on sends its camera's frames (binary WebSocket messages, JPEG) and is the only one whose frames count.
  // Every head position goes to every client as {"type":"head","x","y","z"}; Unreal moves its camera with it.
  // Off when that screen leaves, and after end-session.
  let tracker: ChildProcess | null = null;
  let cameraOwner: WebSocket | null = null;
  let trackerBusy = false; // the tracker still has frames to read: drop new ones rather than queue them (no lag)
  function headFrame(from: WebSocket, jpeg: Buffer) {
    if (!tracker || from !== cameraOwner || trackerBusy || jpeg.length > 2_000_000) return;
    const len = Buffer.alloc(4);
    len.writeUInt32BE(jpeg.length);
    trackerBusy = !tracker.stdin!.write(Buffer.concat([len, jpeg]));
  }
  function setHeadtrack(on: boolean, owner: WebSocket | null = null) {
    if (on && tracker && owner) cameraOwner = owner; // another screen takes over the camera
    if (on && !tracker) {
      cameraOwner = owner;
      const p = spawn(PYTHON, ["-W", "ignore", "-u", path.join(TOOLS, "headtrack", "head_track.py")], { windowsHide: true });
      tracker = p;
      trackerBusy = false;
      p.stdin.on("drain", () => { trackerBusy = false; });
      p.stdin.on("error", () => {}); // the tracker closed: its exit handler resets everyone
      let buf = "";
      p.stdout.on("data", (d: Buffer) => {
        buf += d.toString();
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const l of lines) {
          try {
            const h = JSON.parse(l);
            if (h.error) headtrackLog.warn({ reason: h.error }, "Head tracker reported an error");
            broadcast(h.error ? { type: "headtrack", on: false, error: h.error } : { type: "head", ...h });
          } catch { /* a partial or stray line */ }
        }
      });
      p.on("exit", () => {
        if (tracker !== p) return;
        tracker = null;
        cameraOwner = null;
        broadcast({ type: "head", x: 0, y: 0, z: 0 }); // back to the still view
        broadcast({ type: "headtrack", on: false });
      });
      p.on("error", (e) => headtrackLog.warn({ err: e }, "Can't start the head tracker"));
    } else if (!on && tracker) {
      tracker.kill(); // its exit handler resets everyone
      return;
    }
    broadcast({ type: "headtrack", on: tracker !== null });
  }

  // End of a visitor's session (from the PC display): room/ has put every item back; open voice questions are
  // forgotten and head tracking goes off. view/ and layout/ reset next, then room/ sends session-ended.
  roomEvents.on("session-ended", () => {
    dialogues.clear();
    setHeadtrack(false);
  });

  // Undoes the last change; returns the reply to speak.
  function undoReply(): string {
    const entry = roomCmd.undo();
    if (!entry) return "There's nothing to undo.";
    const verb = entry.category === "walltile" ? "are" : "is";
    return entry.previous === undefined
      ? `Undone. The ${NAMES[entry.category]} ${verb} back to the default.`
      : `Undone. ${describe(entry.category, entry.previous)}`;
  }

  async function onVoice(req: http.IncomingMessage, res: http.ServerResponse) {
    let body: Buffer;
    try {
      body = await readBody(req);
    } catch {
      return sendJson(res, 413, { error: "too_large" });
    }

    let text: string;
    let session = String(req.headers["x-session"] || "showroom");
    // Always-on mic: every stretch of speech arrives here; only requests to the system act.
    const ambient = req.headers["x-listen"] === "ambient";
    if ((req.headers["content-type"] || "").includes("application/json")) {
      let parsed: { text?: unknown; session?: unknown };
      try {
        parsed = JSON.parse(body.toString("utf8"));
      } catch {
        return sendJson(res, 400, { error: "bad_json" });
      }
      if (typeof parsed.text !== "string") return sendJson(res, 400, { error: "text_required" });
      text = parsed.text.slice(0, 500);
      if (typeof parsed.session === "string") session = parsed.session;
    } else {
      if (!body.length) return sendJson(res, 400, { error: "empty_audio" });
      if (!sttAvailable()) return sendJson(res, 503, { error: "whisper_not_installed", fix: "run tools/setup.ps1" });
      try {
        text = await transcribe(body);
      } catch (e) {
        return sendJson(res, 422, { error: "transcription_failed", detail: (e as Error).message });
      }
    }

    const d = dialogues.get(session);
    const pending = d && Date.now() - d.at < PENDING_TTL_MS ? d.pending : null;
    // People talking to each other: say nothing, change nothing, show nothing.
    if (ambient && !addressed(text, pending)) return sendJson(res, 200, { transcript: text, ignored: true });
    const turn = handle(text, pending, roomCmd.choices());
    dialogues.set(session, { pending: turn.pending, at: Date.now() });

    let reply = turn.reply;
    let command: Action | undefined = turn.action;
    if (turn.action?.type === "set") {
      const note = roomCmd.set(turn.action);
      if (note) reply = `${reply} ${note}`;
    }
    if (turn.action?.type === "undo") {
      reply = undoReply();
    }
    broadcast({ type: "voice", transcript: text, reply });

    let audio: string | undefined;
    if (ttsAvailable()) {
      try {
        audio = (await speak(reply)).toString("base64");
      } catch (e) {
        voiceLog.warn({ err: e }, "Text-to-speech failed"); // the text reply still goes out
      }
    }
    sendJson(res, 200, { transcript: text, reply, command, audio });
  }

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
    if (req.method === "POST" && req.url === "/floorplan") {
      (async () => {
        const ext = PLAN_TYPES[String(req.headers["content-type"] || "").split(";")[0].trim()];
        if (!ext) return sendJson(res, 415, { error: "Upload a PDF, PNG or JPEG floor plan." });
        let body: Buffer;
        try {
          body = await readBody(req);
        } catch {
          return sendJson(res, 413, { error: "That file is over 10 MB." });
        }
        const file = path.join(os.tmpdir(), `inhabit-plan-${randomUUID()}${ext}`);
        fs.writeFileSync(file, body);
        try {
          const out = await readFloorPlan(file);
          sendJson(res, out.error ? 422 : 200, out);
        } finally {
          fs.rm(file, () => {});
        }
      })().catch((e) => {
        reportError(floorplanLog, e, "Floor plan upload failed");
        if (!res.headersSent) sendJson(res, 500, { error: "internal" });
      });
      return;
    }
    if (req.method === "POST" && req.url === "/voice") {
      onVoice(req, res).catch((e) => {
        reportError(voiceLog, e, "Voice request failed");
        if (!res.headersSent) sendJson(res, 500, { error: "internal" });
      });
      return;
    }
    res.writeHead(404).end();
  };

  // The whole state, once, to a screen that connects: one message put together from every feature's part, in
  // the order it always had.
  hub.onConnection((ws) => {
    const { camera, view: mode } = view.state();
    const plan = layout.state();
    ws.send(JSON.stringify({ type: "state", state: roomCmd.choices(), camera, view: mode, layout: plan.layout, room: plan.room,
      headtrack: tracker !== null, ...(plan.moves ? { moves: plan.moves } : {}) }));
  });
  hub.onClose((ws) => { if (ws === cameraOwner) setHeadtrack(false); }); // its camera went with it
  hub.onBinary((ws, jpeg) => headFrame(ws, jpeg)); // a camera frame for head tracking
  hub.fallback((ws, msg) => {
    const m = msg as { type?: unknown; on?: unknown } | null;
    if (m && m.type === "headtrack" && typeof m.on === "boolean") {
      setHeadtrack(m.on, ws);
      return;
    }
    ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
  });

  return handleHttp;
}
