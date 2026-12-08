// The old request handler, being moved feature by feature into feature folders (docs/plans/2026-12-modular-refactor.md).
// app.ts mounts it behind the migrated routers, and it takes every WebSocket message no feature has registered.
// The visitor's choices and undo live in room/; this file changes them only through its commands and listens
// to its events. Protocol: docs/architecture/command-protocol.md.
// POST /voice takes audio (or {"text":...}) and answers with a spoken reply.
import * as http from "http";
import * as fs from "fs";
import * as path from "path";
import * as vm from "vm";
import * as os from "os";
import * as net from "net";
import { execFile, spawn, ChildProcess } from "child_process";
import { randomUUID } from "crypto";
import type { WebSocket } from "ws";
import { handle, addressed, describe, Pending, Action } from "./intent";
import { transcribe, speak, sttAvailable, ttsAvailable } from "./voice";
import { NAMES, type Category } from "./catalogue";
import type { RoomCommands, RoomEvents } from "./room";
import { config } from "./core/config";
import type { EventSource } from "./core/events";
import { componentLogger, reportError } from "./core/logger";
import { readBody, sendJson } from "./core/http";
import type { WsHub } from "./core/ws-hub";

const layoutLog = componentLogger("layout");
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
// How far the view tilts from the camera's placed view (degrees, up +): Unreal stops it just short of straight up/down.
export const PITCH_MIN = -75, PITCH_MAX = 100;
const PENDING_TTL_MS = 60_000; // an unanswered "which one?" is forgotten after a minute

// A 2D plan layout from a client: at most 40 short keys, each a finite offset within ±10 m and an optional
// r of 0..3 quarter turns. Else null.
export function parseLayout(v: unknown): Record<string, { dx: number; dy: number; r?: number }> | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const out: Record<string, { dx: number; dy: number; r?: number }> = {};
  const entries = Object.entries(v as Record<string, unknown>);
  if (entries.length > 40) return null;
  for (const [k, o] of entries) {
    if (!/^[a-z0-9_-]{1,32}$/i.test(k) || typeof o !== "object" || o === null) return null;
    const { dx, dy, r } = o as { dx?: unknown; dy?: unknown; r?: unknown };
    if (typeof dx !== "number" || typeof dy !== "number" || !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    if (Math.abs(dx) > 10000 || Math.abs(dy) > 10000) return null;
    if (r !== undefined && !(r === 0 || r === 1 || r === 2 || r === 3)) return null; // quarter turns (doors: swing)
    out[k] = r ? { dx: Math.round(dx), dy: Math.round(dy), r } : { dx: Math.round(dx), dy: Math.round(dy) };
  }
  return out;
}

// A room size from an uploaded floor plan (inside width and depth, ceiling height, mm) and where its door is,
// or null (the room as built). Sizes beyond what the 3D room can be stretched to are refused (undefined).
type Wall = "S" | "N" | "W" | "E";
export type Room = { w: number; d: number; h: number; door?: { wall: Wall; at: number } };
export function parseRoom(v: unknown): Room | null | undefined {
  if (v === null) return null;
  if (typeof v !== "object" || v === undefined || Array.isArray(v)) return undefined;
  const { w, d, h, door } = v as Record<string, unknown>;
  const ok = (x: unknown, lo: number, hi: number) => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
  if (!ok(w, 1800, 6000) || !ok(d, 1500, 5000) || !ok(h, 2100, 3600)) return undefined;
  const out: Room = { w: Math.round(w as number), d: Math.round(d as number), h: Math.round(h as number) };
  if (door !== undefined && door !== null) {
    const { wall, at } = door as { wall?: unknown; at?: unknown };
    if (!["S", "N", "W", "E"].includes(wall as string) || !ok(at, 0, 6000)) return undefined;
    out.door = { wall: wall as Wall, at: Math.round(at as number) };
  }
  return out;
}

// Moves on the 2D plan, for the 3D room: the plan's own code (tablet/assets/plan.js) works out where every
// object goes, from plan.json (the room as exported), the chosen models and the layout, so the plan and the
// room can't disagree. Each move becomes an Unreal placement: cm, Y flipped (as build_level.py's ue()), a
// turn about the vertical (yaw) and a stretch (the shower glass and tray). Every mesh actor is built at the
// origin with its shape in place, so this placement is its whole transform.
type PlanMove = { objects: string[]; a: number; b: number; c: number; d: number; tx: number; ty: number; tz?: number; sz?: number };
export type UnrealMove = { objects: string[]; x: number; y: number; yaw: number; sx: number; sy: number; z?: number; sz?: number };
type PlanCode = { moves3d(plan: unknown, config: object, layout: object): PlanMove[]; resize(plan: unknown, size: object | null): unknown;
  doorLayout(plan: unknown, door: object): { dx: number; dy: number } };
let planCode: PlanCode | null = null;
function loadPlan(room: Room | null): { code: PlanCode | null; plan: unknown } {
  if (!planCode) {
    const sandbox: { window: { InhabitPlan?: PlanCode } } = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ASSETS, "plan.js"), "utf8"), sandbox);
    planCode = sandbox.window.InhabitPlan ?? null;
  }
  const plan = JSON.parse(fs.readFileSync(path.join(ASSETS, "plan.json"), "utf8")); // re-read: a new export shows at once
  // Where the 3D room's lights are (unreal/Scripts/build_level.py writes it): they go with a resized room.
  try { plan.lights = JSON.parse(fs.readFileSync(path.join(ASSETS, "lights.json"), "utf8")); } catch { /* none: lights stay */ }
  return { code: planCode, plan: room && planCode ? planCode.resize(plan, room) : plan };
}
export function movesFor(config: Partial<Record<Category, string>>, layout: object, room: Room | null = null): UnrealMove[] {
  try {
    const { code, plan } = loadPlan(room);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return (code?.moves3d(plan, config, layout) ?? []).map((m) => ({
      objects: m.objects.map((n) => n.split(".").join("_")), // Unreal names assets with _ for . (SM_TowelBar_Post_0.18)
      x: r2(m.tx / 10), y: r2(-m.ty / 10), // plan mm (y north) -> Unreal cm (y flipped)
      yaw: r2((Math.atan2(-m.c, m.a) * 180) / Math.PI), // a quarter turn clockwise on the plan = yaw +90
      sx: Math.round(Math.hypot(m.a, m.c) * 1000) / 1000,
      // A mirror (a door hinged on its other side) is a negative stretch across.
      sy: (Math.sign(m.a * m.d - m.b * m.c) || 1) * Math.round(Math.hypot(m.b, m.d) * 1000) / 1000,
      // Wall blocks (the engine's 1 m cube) also sit and stretch in height.
      ...(m.tz !== undefined ? { z: r2(m.tz / 10), sz: Math.round((m.sz ?? 1) * 1000) / 1000 } : {}),
    }));
  } catch (e) {
    layoutLog.warn({ err: e }, "Can't work out the 3D moves"); // the plan still works
    return [];
  }
}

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
// on the hub). `roomCmd` changes the visitor's choices (room/). Returns the HTTP handler.
export function createLegacy(
  hub: WsHub,
  roomCmd: RoomCommands,
  roomEvents: EventSource<RoomEvents>,
): (req: http.IncomingMessage, res: http.ServerResponse) => void {
  // shortcut: dialogue state keyed by a client-sent session id; fine for one showroom, add auth for multi-tenant.
  const dialogues = new Map<string, { pending: Pending; at: number }>();
  const broadcast = hub.broadcast;
  // Look-around: the camera turns all the way round (yaw -180 .. 180, wrapping) and tilts (pitch PITCH_MIN down ..
  // PITCH_MAX up), in degrees from its placed view. Not a choice, so not undone.
  const camera = { yaw: 0, pitch: 0 };
  // What the PC display shows: the live 3D room or the 2D floor plan. Not a design choice, so not undone.
  let view: "3d" | "plan" = "3d";
  // Positions moved on the 2D floor plan: { key: { dx, dy } } in mm. 2D only (Unreal ignores it), not a
  // design choice, so not undone here (the plan screens keep their own undo); cleared by end-session.
  let layout: Record<string, { dx: number; dy: number; r?: number }> = {};
  // The room's size from an uploaded floor plan (null: as built). Not undone; cleared by end-session.
  let room: Room | null = null;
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

  // Where every moved object now stands in the 3D room (Unreal applies it; the pages ignore it).
  const MOVING: Category[] = ["tap", "commode", "washbasin", "showerhead"];
  const sendMoves = () => broadcast({ type: "moves", moves: movesFor(roomCmd.choices(), layout, room) });
  const anyMoves = () => Object.keys(layout).length > 0 || room !== null;

  // A new model stands where the old one was moved to.
  roomEvents.on("changed", ({ categories }) => {
    if (anyMoves() && categories.some((c) => MOVING.includes(c))) sendMoves();
  });

  // End of a visitor's session (from the PC display): room/ has put every item back and sends session-ended
  // after this; the rest goes back to the default view, nothing remembered, and every screen is told.
  roomEvents.on("session-ended", () => {
    dialogues.clear();
    Object.assign(camera, { yaw: 0, pitch: 0 });
    view = "3d";
    layout = {};
    room = null;
    setHeadtrack(false);
    broadcast({ type: "camera", ...camera });
    broadcast({ type: "view", mode: view });
    broadcast({ type: "layout", layout });
    broadcast({ type: "room", room });
    sendMoves();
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

  hub.onConnection((ws) => {
    const state = roomCmd.choices();
    ws.send(JSON.stringify({ type: "state", state, camera, view, layout, room, headtrack: tracker !== null, ...(anyMoves() ? { moves: movesFor(state, layout, room) } : {}) }));
  });
  hub.onClose((ws) => { if (ws === cameraOwner) setHeadtrack(false); }); // its camera went with it
  hub.onBinary((ws, jpeg) => headFrame(ws, jpeg)); // a camera frame for head tracking
  hub.fallback((ws, msg) => {
      const m = msg as { type?: unknown; yaw?: unknown; pitch?: unknown; mode?: unknown };
      if (m && (m as { type?: unknown }).type === "layout") {
        const next = parseLayout((m as { layout?: unknown }).layout);
        if (!next) return ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
        layout = next;
        broadcast({ type: "layout", layout });
        sendMoves();
        return;
      }
      // A new room from an uploaded plan (or null: back to the room as built). Earlier plan moves were for the
      // old room, so they go; the door goes where the plan has it.
      if (m && m.type === "headtrack" && typeof (m as { on?: unknown }).on === "boolean") {
        setHeadtrack((m as { on: boolean }).on, ws);
        return;
      }
      if (m && m.type === "room") {
        const next = parseRoom((m as { room?: unknown }).room);
        if (next === undefined) return ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
        room = next;
        const { code, plan } = loadPlan(room);
        layout = room?.door && code ? { "door-0": code.doorLayout(plan, room.door) } : {};
        broadcast({ type: "room", room });
        broadcast({ type: "layout", layout });
        sendMoves();
        return;
      }
      if (m && m.type === "view" && (m.mode === "3d" || m.mode === "plan")) {
        view = m.mode;
        broadcast({ type: "view", mode: view });
        return;
      }
      const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
      // Either axis may come alone (one slider moved); anything else is a bad command.
      if (m && m.type === "camera" && (num(m.yaw) || num(m.pitch)) && [m.yaw, m.pitch].every((v) => v === undefined || num(v))) {
        const r1 = (v: number) => Math.round(v * 10) / 10;
        // Turning goes all the way round: any angle, kept as -180..180 (181 is -179).
        if (num(m.yaw)) camera.yaw = r1(((((m.yaw as number) + 180) % 360) + 360) % 360 - 180);
        // Tilt from the camera's placed view (12 degrees down): 75 down .. 100 up, so straight up is in reach.
        if (num(m.pitch)) camera.pitch = r1(Math.max(PITCH_MIN, Math.min(PITCH_MAX, m.pitch as number)));
        broadcast({ type: "camera", ...camera });
        return;
      }
      ws.send(JSON.stringify({ type: "error", reason: "bad_command", received: msg }));
  });

  return handleHttp;
}
