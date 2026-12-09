// The voice service with a real room (its commands, without a server), fake speech tools and a fake clock.
import test from "node:test";
import assert from "node:assert/strict";
import { OPTIONS, optionName } from "../catalogue";
import { createEventBus } from "../core/events";
import { ServiceUnavailable, Unprocessable } from "../core/errors";
import { createLogger } from "../core/logger";
import { RoomSession, roomController, type RoomEvents } from "../room";
import { ENGAGED_MS, PENDING_TTL_MS, VoiceService, type Speech } from "./voice.service";

function setup(speech: Partial<Speech> = {}) {
  let clock = 1_000_000;
  const sent: unknown[] = [];
  const warnings: string[] = [];
  const log = createLogger("warn", { write: (s: string) => void warnings.push(JSON.parse(s).msg) });
  const room = roomController(
    new RoomSession({ options: OPTIONS, name: optionName }),
    { broadcast: (m) => void sent.push(m) },
    createEventBus<RoomEvents>(),
  );
  const fake: Speech = {
    sttAvailable: () => true,
    transcribe: async () => "brass tap",
    ttsAvailable: () => true,
    speak: async (text) => Buffer.from(`wav:${text}`),
    ...speech,
  };
  const service = new VoiceService(room, fake, () => clock, log);
  return { service, room, sent, warnings, wait: (ms: number) => void (clock += ms) };
}

test("voice: a question, then the same phone's answer carries out the command on the room", () => {
  const { service, room, sent } = setup();
  const q = service.respond("show me option c", "phone", false);
  assert.ok("reply" in q && /^Which one should I change/.test(q.reply), JSON.stringify(q));
  assert.equal("reply" in q && q.command, undefined);
  assert.deepEqual(sent, []);

  const a = service.respond("the tap", "phone", false);
  assert.deepEqual(a, {
    transcript: "the tap",
    reply: "Done. The tap is now tap 3, the Vive Tall Deck Tap.",
    command: { type: "set", category: "tap", value: "C" },
  });
  assert.deepEqual(room.choices(), { tap: "C" });
  assert.deepEqual(sent, [{ type: "set", category: "tap", value: "C" }]);
});

test("voice: a question is forgotten after a minute, by another phone, and at the end of a session", () => {
  const answer = (s: ReturnType<typeof setup>, session = "phone") =>
    (s.service.respond("the tap", session, false) as { command?: unknown }).command;
  const plain = { type: "set", category: "tap", value: "B" }; // "the tap" alone steps to the next model
  const asked = { type: "set", category: "tap", value: "C" };

  const inTime = setup();
  inTime.service.respond("show me option c", "phone", false);
  inTime.wait(PENDING_TTL_MS - 1);
  assert.deepEqual(answer(inTime), asked);

  const late = setup();
  late.service.respond("show me option c", "phone", false);
  late.wait(PENDING_TTL_MS);
  assert.deepEqual(answer(late), plain);

  const other = setup();
  other.service.respond("show me option c", "phone-1", false);
  assert.deepEqual(answer(other, "phone-2"), plain);

  const ended = setup();
  ended.service.respond("show me option c", "phone", false);
  ended.service.forget();
  assert.deepEqual(answer(ended), plain);
});

test("voice: ambient speech not meant for the system changes nothing; a request acts", () => {
  const { service, room, sent } = setup();
  assert.deepEqual(service.respond("honestly I think the black tap looks better than the chrome one", "room", true), {
    transcript: "honestly I think the black tap looks better than the chrome one",
    ignored: true,
  });
  assert.deepEqual(room.choices(), {});
  assert.deepEqual(sent, []);
  const r = service.respond("can you show me the brass tap", "room", true);
  assert.equal("reply" in r && r.reply, "Done. The tap finish is now brushed brass.");
});

test("voice: for ENGAGED_MS after a reply to a phone, its short follow-ups need no opener", () => {
  const followUp = "and maybe the basin in black then";
  const ignored = (s: ReturnType<typeof setup>, session = "room") =>
    "ignored" in s.service.respond(followUp, session, true);

  const fresh = setup();
  assert.equal(ignored(fresh), true); // nothing said to this phone yet

  const inTime = setup();
  inTime.service.respond("show me the brass tap", "room", true);
  inTime.wait(ENGAGED_MS - 1);
  assert.equal(ignored(inTime), false);

  const late = setup();
  late.service.respond("show me the brass tap", "room", true);
  late.wait(ENGAGED_MS);
  assert.equal(ignored(late), true);

  const other = setup();
  other.service.respond("show me the brass tap", "phone-1", true);
  assert.equal(ignored(other, "phone-2"), true);

  const chat = setup();
  chat.service.respond("show me the brass tap", "room", true);
  assert.equal("ignored" in chat.service.respond("my sister has a black basin at home", "room", true), true);
});

test("voice: undo says what was put back, or that there was nothing", () => {
  const { service } = setup();
  const say = (text: string) => (service.respond(text, "phone", false) as { reply: string }).reply;
  assert.equal(say("undo"), "There's nothing to undo.");
  say("show me tap b");
  say("show me tap c");
  assert.equal(say("undo"), "Undone. The tap is now tap 2, the Purist Wall-Mount Tap.");
  assert.equal(say("undo"), "Undone. The tap is back to the default.");
});

test("voice: transcribe answers what was said, 503 without speech-to-text, 422 when it fails", async () => {
  assert.equal(await setup().service.transcribe(Buffer.from("x")), "brass tap");

  const missing = setup({ sttAvailable: () => false }).service.transcribe(Buffer.from("x"));
  await assert.rejects(missing, (e) => e instanceof ServiceUnavailable && e.reply?.error === "whisper_not_installed");

  const broken = setup({
    transcribe: async () => {
      throw new Error("ffmpeg exited 1");
    },
  }).service.transcribe(Buffer.from("x"));
  await assert.rejects(
    broken,
    (e) =>
      e instanceof Unprocessable &&
      JSON.stringify(e.reply) === JSON.stringify({ error: "transcription_failed", detail: "ffmpeg exited 1" }),
  );
});

test("voice: the reply spoken as base64; nothing without text-to-speech or when it fails (with a warning)", async () => {
  assert.equal(await setup().service.spoken("Hi."), Buffer.from("wav:Hi.").toString("base64"));
  assert.equal(await setup({ ttsAvailable: () => false }).service.spoken("Hi."), undefined);
  const broken = setup({
    speak: async () => {
      throw new Error("piper exited 1");
    },
  });
  assert.equal(await broken.service.spoken("Hi."), undefined);
  assert.deepEqual(broken.warnings, ["Text-to-speech failed"]);
});
