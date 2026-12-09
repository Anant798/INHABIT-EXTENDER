// POST /voice on its own: the voice router on a real server (random port) with a real room, fake speech tools and
// a recording hub, without the rest of the server. Every reply is checked against schema/voice/. The whole
// server is tested from the outside in src/integration/.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { OPTIONS, optionName } from "../catalogue";
import { createEventBus } from "../core/events";
import { createLogger } from "../core/logger";
import { validate } from "../core/validate";
import { RoomSession, roomController, type RoomCommands, type RoomEvents } from "../room";
import { voiceController } from "./voice.controller";
import { voiceRouter } from "./voice.routes";
import { VoiceService, type Speech } from "./voice.service";

async function setup(t: test.TestContext, options: { speech?: Partial<Speech>; room?: Partial<RoomCommands> } = {}) {
  const sent: unknown[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const log = createLogger("error", { write: (s: string) => void errors.push(JSON.parse(s)) });
  const hub = { broadcast: (m: unknown) => void sent.push(m) };
  const room = {
    ...roomController(new RoomSession({ options: OPTIONS, name: optionName }), hub, createEventBus<RoomEvents>()),
    ...options.room,
  };
  const speech: Speech = {
    sttAvailable: () => true,
    transcribe: async () => "brass tap",
    ttsAvailable: () => true,
    speak: async () => Buffer.from("wav"),
    ...options.speech,
  };
  const app = express();
  app.use(voiceRouter(voiceController(new VoiceService(room, speech, () => 0, log), hub), log));
  const server = http.createServer(app).listen(0);
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const url = `http://localhost:${(server.address() as AddressInfo).port}/voice`;
  const post = async (body: string | Buffer, headers: Record<string, string>) => {
    const r = await fetch(url, { method: "POST", headers, body });
    assert.equal(r.headers.get("content-type"), "application/json");
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  return { post, sent, errors };
}

const json = { "Content-Type": "application/json" };

test("POST /voice: text is answered, spoken, and shown on every screen", async (t) => {
  const { post, sent } = await setup(t);
  const r = await post(JSON.stringify({ text: "brass tap" }), json);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    transcript: "brass tap",
    reply: "Done. The tap finish is now brushed brass.",
    command: { type: "set", category: "tapfinish", value: "Brass" },
    audio: Buffer.from("wav").toString("base64"),
  });
  validate("voice/reply.schema.json", r.body, "the reply");
  assert.deepEqual(sent, [
    { type: "set", category: "tapfinish", value: "Brass" },
    { type: "voice", transcript: "brass tap", reply: "Done. The tap finish is now brushed brass." },
  ]);
  validate("voice/voice.schema.json", sent[1], "the caption");
});

test("POST /voice: audio is transcribed; the session comes from X-Session, or from the JSON body", async (t) => {
  const { post } = await setup(t);
  const audio = await post(Buffer.from("RIFF"), { "Content-Type": "audio/wav" });
  assert.equal(audio.status, 200);
  assert.equal(audio.body.transcript, "brass tap");

  // A question asked to one phone is answered by that phone only: the header and the body field name it.
  assert.match(
    String((await post(JSON.stringify({ text: "show me option c" }), { ...json, "X-Session": "a" })).body.reply),
    /^Which one/,
  );
  const other = await post(JSON.stringify({ text: "the tap", session: "b" }), { ...json, "X-Session": "a" });
  assert.deepEqual(other.body.command, { type: "set", category: "tap", value: "B" }); // b had no question
  const same = await post(JSON.stringify({ text: "the tap", session: 5 }), { ...json, "X-Session": "a" }); // not a string: the header counts
  assert.deepEqual(same.body.command, { type: "set", category: "tap", value: "C" });
});

test("POST /voice: ambient speech not meant for the system is ignored, and shown nowhere", async (t) => {
  const { post, sent } = await setup(t);
  const r = await post(JSON.stringify({ text: "I like the black one" }), { ...json, "X-Listen": "ambient" });
  assert.deepEqual(r, { status: 200, body: { transcript: "I like the black one", ignored: true } });
  validate("voice/reply.schema.json", r.body, "the reply");
  assert.deepEqual(sent, []);
});

test("POST /voice: X-Listen: direct (the visitor tapped the mic) is answered like a typed request", async (t) => {
  const { post, sent } = await setup(t);
  const r = await post(JSON.stringify({ text: "I like the black one" }), { ...json, "X-Listen": "direct" });
  assert.equal(r.status, 200);
  assert.equal("ignored" in r.body, false);
  assert.equal(typeof r.body.reply, "string");
  validate("voice/reply.schema.json", r.body, "the reply");
  assert.equal(sent.length, 1); // the caption on every screen
});

test("POST /voice: text past 500 characters is cut; no audio without text-to-speech", async (t) => {
  const { post } = await setup(t, { speech: { ttsAvailable: () => false } });
  const r = await post(JSON.stringify({ text: "x".repeat(600) }), json);
  assert.equal(r.status, 200);
  assert.equal(r.body.transcript, "x".repeat(500));
  assert.equal("audio" in r.body, false);
});

test("POST /voice: bad input keeps its old error replies", async (t) => {
  const { post, sent } = await setup(t);
  const cases: Array<[string, Record<string, string>, number, Record<string, unknown>]> = [
    ["{not json", json, 400, { error: "bad_json" }],
    [JSON.stringify({ text: 5 }), json, 400, { error: "text_required" }],
    [JSON.stringify({ session: "a" }), json, 400, { error: "text_required" }],
    ["null", json, 400, { error: "text_required" }], // was a 500 before the schema check
    ["[]", { "Content-Type": "application/json; charset=utf-8" }, 400, { error: "text_required" }],
    ["", { "Content-Type": "audio/webm" }, 400, { error: "empty_audio" }],
  ];
  for (const [body, headers, status, reply] of cases) {
    const r = await post(body, headers);
    assert.deepEqual(r, { status, body: reply }, body);
    validate("voice/error.schema.json", r.body, "the error");
  }
  assert.deepEqual(sent, []);
});

test("POST /voice: speech tools missing (503) or failing (422)", async (t) => {
  const missing = await setup(t, { speech: { sttAvailable: () => false } });
  assert.deepEqual(await missing.post(Buffer.from("RIFF"), { "Content-Type": "audio/wav" }), {
    status: 503,
    body: { error: "whisper_not_installed", fix: "run tools/setup.ps1" },
  });

  const broken = await setup(t, {
    speech: {
      transcribe: async () => {
        throw new Error("whisper-cli.exe exited 3: bad file");
      },
    },
  });
  const r = await broken.post(Buffer.from("RIFF"), { "Content-Type": "audio/wav" });
  assert.deepEqual(r, {
    status: 422,
    body: { error: "transcription_failed", detail: "whisper-cli.exe exited 3: bad file" },
  });
  validate("voice/error.schema.json", r.body, "the error");
  assert.equal(broken.errors.length, 0); // a client's bad audio is not a server error
});

test("POST /voice: an unexpected failure answers 500 {error: internal} and is reported", async (t) => {
  const { post, errors } = await setup(t, {
    room: {
      choices: () => {
        throw new Error("boom");
      },
    },
  });
  assert.deepEqual(await post(JSON.stringify({ text: "brass tap" }), json), {
    status: 500,
    body: { error: "internal" },
  });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].msg, "Voice request failed");
});
