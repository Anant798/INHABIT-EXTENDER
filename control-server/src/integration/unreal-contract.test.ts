// Integration: the contract with Unreal (e2e plan phase 2). The whole server on a random port, a stand-in phone and
// a stand-in Unreal; for each feature, every message the stand-in Unreal gets is checked against its schema in
// schema/ (unreal.ts, on arrival), and its fields against what the phone sent.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { createAjv } from "../core/validate";
import { say } from "./client";
import { contractProblems, standInPhone, standInUnreal, type Msg, type StandIn } from "./unreal";

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const TILE_OFF = { type: "tile", on: false, image: "/tile-image" };

// The server, then Unreal, then a phone, each past its connect-time state; all closed after the test, where the
// stand-ins also check every message they got, read or not.
async function room(t: test.TestContext) {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const unreal = await standInUnreal(port);
  const phone = await standInPhone(port);
  t.after(() => {
    // Everything shut first, so a broken contract fails the test without leaving the server running.
    unreal.ws.close();
    phone.ws.close();
    server.close();
    unreal.close();
    phone.close();
  });
  assert.equal((await unreal.next()).type, "state");
  assert.equal((await phone.next()).type, "state");
  const send = (msg: unknown) => phone.ws.send(typeof msg === "string" ? msg : JSON.stringify(msg));
  return { port, base: `http://localhost:${port}`, unreal, phone, send };
}

// Unreal got nothing more: a view message sent now is the next thing it gets.
async function nothingElse(send: (m: unknown) => void, ...screens: StandIn[]) {
  send({ type: "view", mode: "3d" });
  for (const s of screens) assert.deepEqual(await s.next(), { type: "view", mode: "3d" });
}

async function firstOptions(base: string): Promise<Record<string, string>> {
  const cat = (await (await fetch(`${base}/catalogue`)).json()) as Record<string, Array<{ value: string }>>;
  return Object.fromEntries(Object.entries(cat).map(([item, options]) => [item, options[0].value]));
}

test("the checker itself: a renamed field, a wrong value, an extra field or an unknown type fails", () => {
  assert.deepEqual(contractProblems({ type: "set", category: "tap", value: "B" }), []);
  assert.notDeepEqual(contractProblems({ type: "set", item: "tap", value: "B" }), []); // renamed, required
  assert.notDeepEqual(contractProblems({ type: "camera", yaw: 0, ptich: 0 }), []); // renamed, not required
  assert.notDeepEqual(contractProblems({ type: "water", on: "yes" }), []);
  assert.notDeepEqual(contractProblems({ type: "flush", strength: 2 }), []);
  assert.notDeepEqual(contractProblems({ type: "applied" }), []);
  assert.notDeepEqual(contractProblems({ type: "error", reason: "bad_json" }), []); // Unreal is never refused
  assert.notDeepEqual(contractProblems([]), []);
});

test("Unreal's state on connect: the defaults, then everything a phone changed, with the 3D moves; GET /state too", async (t) => {
  const { port, base, unreal, send } = await room(t);
  const choices = createAjv().getSchema("room/choices.schema.json")!;
  assert.ok(choices(await (await fetch(`${base}/state`)).json())); // what Unreal reads on start

  assert.equal(
    (await fetch(`${base}/tile-image`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: JPEG }))
      .status,
    200,
  );
  for (const m of [
    { type: "set", category: "tap", value: "B" },
    { type: "set", category: "walltile", value: "Emerald" },
    { type: "camera", yaw: 30, pitch: -10 },
    { type: "view", mode: "plan" },
    { type: "room", room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } } },
    { type: "layout", layout: { commode: { dx: 300, dy: -50, r: 1 } } },
    { type: "water", on: true },
    { type: "tap", on: true },
    { type: "angle", pitch: 12.34, yaw: -5 },
    { type: "tile", on: true, w: 300, h: 150, grout: 2, groutColor: "#112233" },
  ])
    send(m);
  const live = await unreal.until("tile"); // the last of them has reached Unreal
  const lastMoves = live.filter((m) => m.type === "moves").at(-1)!;

  const late = await standInUnreal(port);
  t.after(() => late.close());
  const st = await late.next();
  assert.equal(st.type, "state");
  const { moves, ...rest } = st;
  assert.deepEqual(rest, {
    type: "state",
    state: { tap: "B", walltile: "Emerald" },
    camera: { yaw: 30, pitch: -10 },
    view: "plan",
    layout: { commode: { dx: 300, dy: -50, r: 1 } },
    room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } },
    headtrack: false,
    water: true,
    tap: true,
    angle: { pitch: 12.3, yaw: -5 },
    tile: {
      type: "tile",
      on: true,
      v: 1,
      w: 300,
      h: 150,
      grout: 2,
      groutColor: "#112233",
      roughness: 0.3,
      luster: 0,
      brightness: 1,
      image: "/tile-image",
    },
  });
  assert.deepEqual(moves, lastMoves.moves); // where everything stands, as the live Unreal was last told
  const commode = (moves as Array<{ objects: string[]; yaw: number }>).find((m) => m.objects.includes("SM_Commode_A"))!;
  assert.equal(commode.yaw, 90); // the quarter turn
});

test("set: every item's every option reaches Unreal as sent; refused ones reach no one", async (t) => {
  const { base, unreal, phone, send } = await room(t);
  const cat = (await (await fetch(`${base}/catalogue`)).json()) as Record<string, Array<{ value: string }>>;
  // Washbasin first and the tap last, so no choice here trips the pairing rule (tested next).
  const items = Object.keys(cat).sort((a, b) => Number(b === "washbasin") - Number(a === "washbasin"));
  let sent = 0;
  for (const item of items.filter((i) => i !== "tap").concat("tap"))
    for (const { value } of cat[item].slice().reverse()) {
      if (item === "washbasin" && value === "C") continue; // pairs with a deck tap
      if (item === "tap" && (value === "A" || value === "C")) continue;
      send({ type: "set", category: item, value, extra: "dropped" });
      assert.deepEqual(await unreal.next(), { type: "set", category: item, value });
      assert.deepEqual(await phone.next(), { type: "set", category: item, value });
      sent++;
    }
  assert.ok(sent > 40, `${sent} options`);

  for (const bad of [
    "{not json",
    { type: "set", category: "bathtub", value: "A" },
    { type: "set", category: "tap", value: "Z" },
    { type: "set", category: "tap" },
    { type: "teleport" },
    { type: "camera", yaw: "left" },
  ]) {
    send(bad);
    assert.equal((await phone.next()).type, "error");
  }
  await nothingElse(send, unreal, phone);
});

test("the pairing rule and undo: both sets and the caption reach Unreal, one undo puts both back", async (t) => {
  const { unreal, phone, send } = await room(t);
  send({ type: "set", category: "tap", value: "C" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "C" });
  send({ type: "set", category: "washbasin", value: "C" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "washbasin", value: "C" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "D" });
  const caption = await unreal.next();
  assert.equal(caption.type, "voice");
  assert.equal(caption.transcript, "");
  assert.match(caption.reply as string, /wall-mounted tap/);

  send({ type: "undo" });
  const back = [await unreal.next(), await unreal.next()];
  assert.deepEqual(
    back.sort((a, b) => String(a.category).localeCompare(String(b.category))),
    [
      { type: "set", category: "tap", value: "C" },
      { type: "set", category: "washbasin", value: "A" }, // never chosen before: its first option
    ],
  );
  send({ type: "undo" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "tap", value: "A" });
  assert.equal((await phone.until("voice")).length, 4); // the phone got the same: three sets and the caption
  for (let i = 0; i < 3; i++) assert.equal((await phone.next()).type, "set");
  send({ type: "undo" });
  assert.deepEqual(await phone.next(), { type: "error", reason: "nothing_to_undo" });
  await nothingElse(send, unreal, phone);
});

test("camera and view: Unreal gets both angles, wrapped, kept to the limits and rounded; the view as sent", async (t) => {
  const { unreal, send } = await room(t);
  send({ type: "camera", yaw: 190 });
  assert.deepEqual(await unreal.next(), { type: "camera", yaw: -170, pitch: 0 });
  send({ type: "camera", pitch: 150 });
  assert.deepEqual(await unreal.next(), { type: "camera", yaw: -170, pitch: 100 });
  send({ type: "camera", yaw: 45.25, pitch: -80 });
  assert.deepEqual(await unreal.next(), { type: "camera", yaw: 45.3, pitch: -75 });
  send({ type: "view", mode: "plan" });
  assert.deepEqual(await unreal.next(), { type: "view", mode: "plan" });
});

test("layout and room: Unreal gets the layout, the room and the 3D moves; a model change while moved sends moves", async (t) => {
  const { unreal, send } = await room(t);
  send({ type: "layout", layout: { commode: { dx: 300.4, dy: -50 }, camera: { dx: 100, dy: 200 } } });
  assert.deepEqual(await unreal.next(), {
    type: "layout",
    layout: { commode: { dx: 300, dy: -50 }, camera: { dx: 100, dy: 200 } },
  });
  const moves = await unreal.next();
  assert.equal(moves.type, "moves");
  const all = moves.moves as Array<{ objects: string[]; x: number; y: number }>;
  assert.ok(all.length > 10);
  const commode = all.find((m) => m.objects.includes("SM_Commode_A"))!;
  assert.deepEqual([commode.x, commode.y], [30, 5]);

  send({ type: "set", category: "commode", value: "B" }); // something is moved: the moves again
  assert.deepEqual(await unreal.next(), { type: "set", category: "commode", value: "B" });
  assert.equal((await unreal.next()).type, "moves");

  const size = { w: 3300, d: 2600, h: 2700, door: { wall: "N", at: 1250 } };
  send({ type: "room", room: size });
  assert.deepEqual(await unreal.next(), { type: "room", room: size });
  assert.equal((await unreal.next()).type, "layout");
  const resized = await unreal.next();
  const east = (resized.moves as Array<{ objects: string[]; x: number }>).find((m) =>
    m.objects.includes("SM_Room_Wall_East"),
  )!;
  assert.equal(east.x, (3300 - 3048) / 10);

  send({ type: "room", room: null });
  assert.deepEqual(await unreal.next(), { type: "room", room: null });
  assert.deepEqual(await unreal.next(), { type: "layout", layout: {} });
  assert.equal((await unreal.next()).type, "moves");
});

test("head tracking: Unreal gets it on, then the head back to still and it off", async (t) => {
  const { unreal, send } = await room(t);
  send({ type: "headtrack", on: true });
  assert.deepEqual(await unreal.next(), { type: "headtrack", on: true });
  send({ type: "headtrack", on: false });
  // Whether the tracker started or not (it needs tools/setup.ps1), it ends the same way.
  const got: Msg[] = await unreal.until("headtrack");
  assert.deepEqual(got.slice(-2), [
    { type: "head", x: 0, y: 0, z: 0 },
    { type: "headtrack", on: false },
  ]);
});

test("water, tap, flush and the shower head's angle reach Unreal as the contract says", async (t) => {
  const { unreal, send } = await room(t);
  send({ type: "water", on: true, extra: 1 });
  assert.deepEqual(await unreal.next(), { type: "water", on: true });
  send({ type: "tap", on: true });
  assert.deepEqual(await unreal.next(), { type: "tap", on: true });
  send({ type: "flush", strength: "full" }); // extra fields are not passed on
  assert.deepEqual(await unreal.next(), { type: "flush" });
  send({ type: "angle", yaw: -45.04 });
  assert.deepEqual(await unreal.next(), { type: "angle", pitch: 0, yaw: -30 });
  send({ type: "angle", pitch: 12.34 });
  assert.deepEqual(await unreal.next(), { type: "angle", pitch: 12.3, yaw: -30 });
  send({ type: "water", on: false });
  assert.deepEqual(await unreal.next(), { type: "water", on: false });
});

test("the custom tile: refused before a picture, then every number and the version; a catalogue tile turns it off", async (t) => {
  const { base, unreal, phone, send } = await room(t);
  send({ type: "tile", on: true });
  assert.equal((await phone.next()).reason, "bad_command");
  await nothingElse(send, unreal, phone);

  for (const v of [1, 2]) {
    const up = await fetch(`${base}/tile-image`, {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: JPEG,
    });
    assert.deepEqual(await up.json(), { v });
  }
  send({ type: "tile", on: true, w: 600, h: 300, brightness: 1.5 });
  assert.deepEqual(await unreal.next(), {
    type: "tile",
    on: true,
    v: 2,
    w: 600,
    h: 300,
    grout: 0,
    groutColor: "#999999",
    roughness: 0.3,
    luster: 0,
    brightness: 1.5,
    image: "/tile-image",
  });
  const pic = await fetch(`${base}/tile-image?v=2`); // what Unreal fetches next
  assert.equal(pic.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await pic.arrayBuffer()), JPEG);

  send({ type: "set", category: "walltile", value: "Grey" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "walltile", value: "Grey" });
  assert.deepEqual(await unreal.next(), TILE_OFF);
});

test("voice: a spoken change reaches Unreal as the set, then the caption", async (t) => {
  const { port, unreal } = await room(t);
  const r = await say(port, "brass tap");
  assert.deepEqual(r.command, { type: "set", category: "tapfinish", value: "Brass" });
  assert.deepEqual(await unreal.next(), { type: "set", category: "tapfinish", value: "Brass" });
  assert.deepEqual(await unreal.next(), { type: "voice", transcript: "brass tap", reply: r.reply });
});

test("end-session: Unreal gets every item's first option, then everything off and back, then session-ended", async (t) => {
  const { base, unreal, send } = await room(t);
  await fetch(`${base}/tile-image`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: JPEG });
  for (const m of [
    { type: "set", category: "lighting", value: "Night" },
    { type: "camera", yaw: 30 },
    { type: "view", mode: "plan" },
    { type: "layout", layout: { washbasin: { dx: 100, dy: 0 } } },
    { type: "water", on: true },
    { type: "angle", pitch: 10 },
    { type: "tile", on: true },
  ])
    send(m);
  await unreal.until("tile");

  send({ type: "end-session" });
  const got = await unreal.until("session-ended");
  const first = await firstOptions(base);
  const sets = got.filter((m) => m.type === "set");
  assert.deepEqual(
    Object.fromEntries(sets.map((m) => [m.category, m.value])),
    first,
    "a set for every item, to its first option",
  );
  assert.equal(sets.length, Object.keys(first).length);
  assert.deepEqual(
    got.filter((m) => m.type !== "set" && m.type !== "moves"),
    [
      { type: "headtrack", on: false },
      { type: "angle", pitch: 0, yaw: 0 },
      { type: "water", on: false },
      { type: "tap", on: false },
      TILE_OFF,
      { type: "camera", yaw: 0, pitch: 0 },
      { type: "view", mode: "3d" },
      { type: "layout", layout: {} },
      { type: "room", room: null },
      { type: "session-ended" },
    ],
  );
  assert.deepEqual(got.map((m) => m.type).slice(-2), ["moves", "session-ended"]);
});
