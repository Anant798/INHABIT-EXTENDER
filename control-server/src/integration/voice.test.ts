// Integration: POST /voice over the wire: questions and answers, sessions, bad input, the always-on mic. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient, say, hear } from "./client";

test("POST /voice: a clarifying question, then the answer changes the room for every client", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const unreal = await openClient(port);
  t.after(() => {
    unreal.ws.close();
    server.close();
  });
  await unreal.next();

  const q = await say(port, "show me option b");
  assert.match(q.reply, /^Which one should I change/);
  assert.equal(q.command, undefined);
  assert.deepEqual(await unreal.next(), { type: "voice", transcript: "show me option b", reply: q.reply });

  // A spoken command sends two messages: the change, then the caption.
  const a = await say(port, "the tap");
  assert.equal(a.reply, "Done. The tap is now tap 2, the Purist Wall-Mount Tap.");
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "B" });
  assert.equal(((await unreal.next()) as { type: string }).type, "voice");

  const u = await say(port, "undo");
  assert.equal(u.reply, "Undone. The tap is back to the default.");
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "A" }); // default, never ""
});

test("POST /voice: sessions don't answer each other's questions", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  await say(port, "show me option b", "tablet-1");
  const other = await say(port, "the tap", "tablet-2");
  assert.equal(other.reply, "Done. The tap is now tap 2, the Purist Wall-Mount Tap."); // plain toggle, not tablet-1's pending "B"
  server.close();
});

test("POST /voice rejects bad input", async () => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const post = (body: string, type: string) =>
    fetch(`http://localhost:${port}/voice`, { method: "POST", headers: { "Content-Type": type }, body });
  assert.equal((await post("{not json", "application/json")).status, 400);
  assert.equal((await post(JSON.stringify({ text: 5 }), "application/json")).status, 400);
  assert.equal((await post("", "audio/webm")).status, 400);
  server.close();
});

test("always-on mic: conversation is ignored silently, requests act", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const unreal = await openClient(port);
  t.after(() => {
    unreal.ws.close();
    server.close();
  });
  await unreal.next();

  const chat = await hear(port, "honestly I think the black tap looks better than the chrome one");
  assert.equal(chat.ignored, true);
  assert.equal(chat.reply, undefined);
  const state = (await (await fetch(`http://localhost:${port}/state`)).json()) as Record<string, string>;
  assert.deepEqual(state, {});

  const req = await hear(port, "can you show me the brass tap");
  assert.equal(req.reply, "Done. The tap finish is now brushed brass.");
  assert.deepEqual(await unreal.next(), { type: "set", category: "tapfinish", value: "Brass" });
});
