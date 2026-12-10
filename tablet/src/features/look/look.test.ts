import { describe, expect, it } from "vitest";
import { dragTurn, LookController, SEND_EVERY_MS, turned } from ".";
import { fakeConnection } from "../../test/fakes";

describe("turned", () => {
  it("wraps the turn all the way round and stops the tilt where the server does", () => {
    expect(turned({ yaw: 170, pitch: 0 }, 20, 0)).toEqual({ yaw: -170, pitch: 0 });
    expect(turned({ yaw: -175, pitch: 0 }, -10, 0)).toEqual({ yaw: 175, pitch: 0 });
    expect(turned({ yaw: 0, pitch: 95 }, 0, 10).pitch).toBe(100);
    expect(turned({ yaw: 0, pitch: -70 }, 0, -10).pitch).toBe(-75);
  });
  it("a screen-wide drag is 180 degrees; dragging up looks up", () => {
    expect(dragTurn(960, 0, 1920, 1080)).toEqual([90, -0]);
    expect(dragTurn(0, -540, 1920, 1080)).toEqual([0, 60]);
  });
});

describe("LookController", () => {
  function setup() {
    const fake = fakeConnection();
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const look = new LookController(
      fake.connection,
      { yaw: 0, pitch: 0 },
      { setTimeout: (fn, ms) => timers.push({ fn, ms }) },
    );
    fake.connection.start();
    fake.socket().open();
    return { ...fake, look, timers };
  }

  it("sends at most one camera message per wait, with the angles at the end of it", () => {
    const { look, timers, socket } = setup();
    look.move(10, 0);
    look.move(10, 5);
    expect(timers).toHaveLength(1);
    expect(timers[0].ms).toBe(SEND_EVERY_MS);
    timers[0].fn();
    expect(socket().sent).toEqual([{ type: "camera", yaw: 20, pitch: 5 }]);
    look.home();
    timers[1].fn();
    expect(socket().sent[1]).toEqual({ type: "camera", yaw: 0, pitch: 0 });
  });

  it("follows the angles every screen hears, until unsubscribed", () => {
    const { look, socket } = setup();
    const off = look.attach();
    socket().receive({ type: "camera", yaw: 45, pitch: 10 });
    expect(look.current()).toEqual({ yaw: 45, pitch: 10 });
    socket().receive({
      type: "state",
      state: {},
      camera: { yaw: -30, pitch: 2 },
      view: "3d",
      layout: {},
      room: null,
      headtrack: false,
      water: false,
      tap: false,
      angle: { pitch: 0, yaw: 0 },
      tile: { type: "tile", on: false, image: "/tile-image" },
    });
    expect(look.current()).toEqual({ yaw: -30, pitch: 2 });
    off();
    socket().receive({ type: "camera", yaw: 1, pitch: 1 });
    expect(look.current()).toEqual({ yaw: -30, pitch: 2 });
  });
});
