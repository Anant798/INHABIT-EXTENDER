// Helpers for the integration tests: the real server (app.ts) on a random port, talked to over WebSocket and
// HTTP, as the phone, the TV and Unreal do. One test file per feature in this folder.
// shortcut: no auth/reconnect tests yet; add before the showroom demo, not before this.
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type test from "node:test";
import WebSocket from "ws";

// A stand-in for the pages' build (tablet/dist), so the server's tests don't need the tablet built. The real
// build is checked by the tablet's own tests and npm run build.
export function standInBuild(t: test.TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inhabit-pages-"));
  fs.mkdirSync(path.join(dir, "app"));
  fs.writeFileSync(
    path.join(dir, "index.html"),
    '<!doctype html><script type="module" src="/app/phone-test.js"></script>',
  );
  fs.writeFileSync(path.join(dir, "tv.html"), '<!doctype html><script type="module" src="/app/tv-test.js"></script>');
  fs.writeFileSync(path.join(dir, "app", "tv-test.js"), "");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Queue messages from the moment the socket is created, not from when "open" resolves --
// the server sends its initial state message immediately on connect, and a listener
// attached after awaiting "open" can miss it (this bit command-bus/test.js before).
export function openClient(port: number) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const queue: unknown[] = [];
  const waiters: Array<(msg: unknown) => void> = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString());
    if (waiters.length) waiters.shift()!(msg);
    else queue.push(msg);
  });
  const next = () => (queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => waiters.push(r)));
  return new Promise<{ ws: WebSocket; next: () => Promise<unknown> }>((resolve) =>
    ws.once("open", () => resolve({ ws, next })),
  );
}

export async function say(port: number, text: string, session = "t") {
  const res = await fetch(`http://localhost:${port}/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, session }),
  });
  assert.equal(res.status, 200);
  return (await res.json()) as { transcript: string; reply: string; command?: unknown };
}

export async function hear(port: number, text: string, session = "room") {
  const res = await fetch(`http://localhost:${port}/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Listen": "ambient" },
    body: JSON.stringify({ text, session }),
  });
  return (await res.json()) as { reply?: string; ignored?: boolean; command?: unknown };
}
