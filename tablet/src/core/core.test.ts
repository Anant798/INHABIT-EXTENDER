import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLighting, fetchMockups } from "./api";
import { parseServerMessage } from "./messages";
import { socketUrl, RECONNECT_MS } from "./connection";
import { INITIAL_STATE, reduce, RoomStore } from "./room-store";
import { fakeConnection, lightingFixture, mockupsFixture } from "../test/fakes";

describe("parseServerMessage", () => {
  it("reads the messages the page knows", () => {
    expect(parseServerMessage('{"type":"camera","yaw":1,"pitch":2}')).toEqual({ type: "camera", yaw: 1, pitch: 2 });
    expect(parseServerMessage('{"type":"session-ended"}')).toEqual({ type: "session-ended" });
    expect(parseServerMessage('{"type":"water","on":true}')).toEqual({ type: "water", on: true });
    expect(parseServerMessage('{"type":"flush"}')).toEqual({ type: "flush" });
  });
  it("ignores other types, bad JSON and non-objects", () => {
    for (const text of ['{"type":"moves","moves":[]}', '{"type":"error"}', "{", "null", "3", '"state"', "{}"])
      expect(parseServerMessage(text), text).toBeNull();
  });
});

describe("socketUrl", () => {
  it("ws on http, wss on https, the page's own host", () => {
    expect(socketUrl({ protocol: "http:", host: "localhost:8787" })).toBe("ws://localhost:8787");
    expect(socketUrl({ protocol: "https:", host: "x.trycloudflare.com" }, "/stream-ws")).toBe(
      "wss://x.trycloudflare.com/stream-ws",
    );
  });
});

describe("Connection", () => {
  it("sends only while open, and nothing is queued", () => {
    const { connection, socket } = fakeConnection();
    connection.start();
    expect(connection.send({ type: "end-session" })).toBe(false);
    expect(connection.sendBinary(new Blob(["x"]))).toBe(false);
    socket().open();
    expect(connection.send({ type: "end-session" })).toBe(true);
    expect(connection.isOpen()).toBe(true);
    expect(socket().sent).toEqual([{ type: "end-session" }]);
  });

  it("hands each message to every listener, skips binary and unknown ones, and stops after unsubscribe", () => {
    const { connection, socket } = fakeConnection();
    const seen: unknown[] = [];
    const off = connection.subscribe((m) => seen.push(m));
    connection.start();
    socket().receive({ type: "view", mode: "plan" });
    socket().onmessage?.({ data: new Blob() });
    socket().receive('{"type":"nope"}');
    off();
    socket().receive({ type: "view", mode: "3d" });
    expect(seen).toEqual([{ type: "view", mode: "plan" }]);
  });

  it("reconnects after the link drops, and the listeners carry on", () => {
    const { connection, sockets, later, socket } = fakeConnection();
    const seen: unknown[] = [];
    connection.subscribe((m) => seen.push(m));
    connection.start();
    socket().drop();
    expect(later).toHaveLength(1);
    expect(RECONNECT_MS).toBe(1500);
    later[0]();
    expect(sockets).toHaveLength(2);
    socket().receive({ type: "session-ended" });
    expect(seen).toEqual([{ type: "session-ended" }]);
    expect(connection.buffered()).toBe(0);
  });
});

describe("reduce", () => {
  it("state: merges the choices, takes the rest, counts a view and a headtrack change", () => {
    const before = reduce(INITIAL_STATE, { type: "set", category: "tap", value: "B" });
    const s = reduce(before, {
      type: "state",
      state: { lighting: "Daylight" },
      camera: { yaw: 10, pitch: -5 },
      view: "plan",
      layout: { tap: { dx: 50, dy: 0 } },
      room: { w: 2000, d: 2000, h: 2700 },
      headtrack: true,
      water: true,
      tap: false,
      angle: { pitch: -10, yaw: 20 },
      tile: { type: "tile", on: false, image: "/tile-image" },
    });
    expect(s.choices).toEqual({ tap: "B", lighting: "Daylight" });
    expect(s).toMatchObject({ view: "plan", viewSeq: 1, camera: { yaw: 10, pitch: -5 }, headtrack: { on: true } });
    expect(s.layout).toEqual({ tap: { dx: 50, dy: 0 } });
    expect(s.room).toEqual({ w: 2000, d: 2000, h: 2700 });
    expect([s.water, s.tap]).toEqual([true, false]);
    expect(s.angle).toEqual({ pitch: -10, yaw: 20 });
  });

  it("state from a server without the water, the angle or the tile: all off, the head straight", () => {
    const on = { type: "tile", on: true, v: 1 } as const;
    const running = reduce({ ...INITIAL_STATE, water: true, tap: true, angle: { pitch: 5, yaw: 5 }, tile: on }, {
      type: "state",
      state: {},
      camera: { yaw: 0, pitch: 0 },
      view: "3d",
      layout: {},
      room: null,
      headtrack: false,
    } as never);
    expect([running.water, running.tap]).toEqual([false, false]);
    expect(running.angle).toEqual({ pitch: 0, yaw: 0 });
    expect(running.tile).toEqual({ type: "tile", on: false });
  });

  it("tile: the state's and each tile message's, as they came", () => {
    const on = { type: "tile", on: true, v: 2, w: 300, h: 300, image: "/tile-image" } as const;
    expect(INITIAL_STATE.tile.on).toBe(false);
    const s = reduce(INITIAL_STATE, on);
    expect(s.tile).toEqual(on);
    expect(reduce(s, { type: "tile", on: false }).tile).toEqual({ type: "tile", on: false });
  });

  it("each message changes its own part", () => {
    let s = reduce(INITIAL_STATE, { type: "camera", yaw: 30, pitch: 4 });
    expect(s.camera).toEqual({ yaw: 30, pitch: 4 });
    s = reduce(s, { type: "camera", yaw: 31 } as never);
    expect(s.camera).toEqual({ yaw: 31, pitch: 4 });
    s = reduce(s, { type: "view", mode: "plan" });
    s = reduce(s, { type: "view", mode: "plan" });
    expect([s.view, s.viewSeq]).toEqual(["plan", 2]);
    s = reduce(s, { type: "layout", layout: { commode: { dx: 0, dy: 100 } } });
    expect(s.layout).toEqual({ commode: { dx: 0, dy: 100 } });
    s = reduce(s, { type: "room", room: null });
    expect(s.room).toBeNull();
    s = reduce(s, { type: "headtrack", on: false, error: "no face" });
    expect(s.headtrack).toEqual({ on: false, error: "no face", seq: 1 });
    s = reduce(s, { type: "water", on: true });
    s = reduce(s, { type: "tap", on: true });
    s = reduce(s, { type: "water", on: false });
    expect([s.water, s.tap]).toEqual([false, true]);
    s = reduce(s, { type: "flush" });
    s = reduce(s, { type: "flush" });
    expect(s.flushSeq).toBe(2);
    s = reduce(s, { type: "angle", pitch: 12.3, yaw: -30 });
    expect(s.angle).toEqual({ pitch: 12.3, yaw: -30 });
    s = reduce(s, { type: "angle", yaw: 4 } as never);
    expect(s.angle).toEqual({ pitch: 12.3, yaw: 4 });
    s = reduce(s, { type: "session-ended" });
    expect(s.endedSeq).toBe(1);
  });

  it("RoomStore tells its listeners after each message", () => {
    const store = new RoomStore();
    let calls = 0;
    const off = store.subscribe(() => calls++);
    store.apply({ type: "session-ended" });
    off();
    store.apply({ type: "session-ended" });
    expect([calls, store.getState().endedSeq]).toEqual([1, 2]);
  });
});

describe("fetchLighting", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the level build's lighting.json from the assets", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(lightingFixture()))));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchLighting()).toEqual(lightingFixture());
    expect(fetch).toHaveBeenCalledWith("/assets/lighting.json");
  });

  it("rejects when the file isn't there (no level build yet)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("", { status: 404 }))),
    );
    await expect(fetchLighting()).rejects.toThrow("lighting.json: 404");
  });
});

describe("fetchMockups", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the ready-made designs from the catalogue feature", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(mockupsFixture()))));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchMockups()).toEqual(mockupsFixture());
    expect(fetch).toHaveBeenCalledWith("/mockups");
  });

  it("rejects when the server doesn't have them (an older server)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("", { status: 404 }))),
    );
    await expect(fetchMockups()).rejects.toThrow("mockups: 404");
  });
});
