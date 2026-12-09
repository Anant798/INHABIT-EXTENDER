import { describe, expect, it } from "vitest";
import { AFTER_MS, LookThrottle, SEND_GAP_MS, dialAngle, pitchText, wrap, yawText, type Clock } from ".";
import { DIAL_TICKS, sliderPitch } from "./dial";

describe("dial rules", () => {
  it("wraps all the way round, -180..180", () => {
    expect([wrap(0), wrap(190), wrap(-190), wrap(540), wrap(180)]).toEqual([0, -170, 170, -180, -180]);
  });

  it("a finger's angle round the dial: 0 at the top, clockwise", () => {
    const box = { left: 0, top: 0, width: 200, height: 200 };
    expect(dialAngle(100, 0, box)).toBe(0);
    expect(dialAngle(200, 100, box)).toBe(90);
    expect(dialAngle(0, 100, box)).toBe(-90);
    expect(Math.abs(dialAngle(100, 200, box))).toBe(180);
  });

  it("says where the view faces and tilts", () => {
    expect(yawText(0)).toEqual({ short: "0°", spoken: "facing ahead" });
    expect(yawText(-34.6)).toEqual({ short: "35° L", spoken: "turned 35 degrees left" });
    expect(yawText(90)).toEqual({ short: "90° R", spoken: "turned 90 degrees right" });
    expect(pitchText(0.3)).toEqual({ short: "level", spoken: "level" });
    expect(pitchText(-20)).toEqual({ short: "20° down", spoken: "tilted 20 degrees down" });
    expect(pitchText(15)).toEqual({ short: "15° up", spoken: "tilted 15 degrees up" });
  });

  it("the slider holds whole degrees in its range; 36 ticks, the quarters longer", () => {
    expect([sliderPitch(10.4), sliderPitch(-200), sliderPitch(500)]).toEqual([10, -75, 100]);
    expect(DIAL_TICKS).toHaveLength(36);
    expect(DIAL_TICKS.filter((t) => t.width === 2)).toHaveLength(4);
  });
});

describe("LookThrottle", () => {
  function clock() {
    let now = 1000;
    const timers = new Map<number, () => void>();
    let next = 0;
    const c: Clock = {
      now: () => now,
      setTimeout: (fn) => (timers.set(++next, fn), next),
      clearTimeout: (t) => timers.delete(t as number),
    };
    return { c, timers, tick: (ms: number) => (now += ms) };
  }

  it("sends at once, then waits; the last change always follows, and each change resets the wait", () => {
    const { c, timers, tick } = clock();
    let sent = 0;
    const t = new LookThrottle(() => sent++, c);
    t.changed();
    expect([sent, timers.size]).toEqual([1, 0]);
    tick(10);
    t.changed();
    tick(10);
    t.changed();
    expect([sent, timers.size]).toEqual([1, 1]); // one waiting send, the earlier one cleared
    [...timers.values()][0]();
    expect(sent).toBe(2);
    tick(SEND_GAP_MS + 1);
    t.changed();
    expect(sent).toBe(3);
    expect(AFTER_MS).toBeGreaterThan(SEND_GAP_MS);
  });

  it("cancel drops the waiting send", () => {
    const { c, timers } = clock();
    const t = new LookThrottle(() => {}, c);
    t.changed();
    t.changed();
    t.cancel();
    expect(timers.size).toBe(0);
  });
});
