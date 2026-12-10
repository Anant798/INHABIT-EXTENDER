import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CoreProvider } from "../../core/context";
import { openCore } from "../../test/fakes";
import { ShowerAngle, angleText, SEND_AFTER_MS, type Timers } from ".";

/** Timers a test runs by hand: `run()` fires what's waiting. */
function testTimers() {
  const waiting = new Map<number, () => void>();
  let id = 0;
  const timers: Timers = {
    setTimeout: (fn, ms) => {
      expect(ms).toBe(SEND_AFTER_MS);
      waiting.set(++id, fn);
      return id;
    },
    clearTimeout: (t) => waiting.delete(t as number),
  };
  const run = () => {
    for (const [k, fn] of [...waiting]) {
      waiting.delete(k);
      fn();
    }
  };
  return { timers, run, count: () => waiting.size };
}

function renderAngle() {
  const core = openCore();
  const t = testTimers();
  const view = render(
    <CoreProvider connection={core.connection} store={core.store}>
      <ShowerAngle timers={t.timers} />
    </CoreProvider>,
  );
  const tilt = screen.getByRole("slider", { name: "Shower head tilt, down to up" });
  const swivel = screen.getByRole("slider", { name: "Shower head swivel, left to right" });
  const sent = () => core.socket().sent;
  const receive = (m: Parameters<ReturnType<typeof core.socket>["receive"]>[0]) => act(() => core.socket().receive(m));
  return { ...t, ...view, tilt, swivel, sent, receive };
}

describe("ShowerAngle", () => {
  it("angleText: the direction after the degrees, none when straight", () => {
    expect(angleText(12, "up", "down")).toBe("12° up");
    expect(angleText(-5, "right", "left")).toBe("-5° left");
    expect(angleText(0, "up", "down")).toBe("0°");
  });

  it("sends both angles once the sliders stop moving, and shows them at once", () => {
    const { tilt, swivel, sent, run, count, container } = renderAngle();
    fireEvent.change(tilt, { target: { value: "10" } });
    fireEvent.change(tilt, { target: { value: "12" } });
    fireEvent.change(swivel, { target: { value: "-5" } });
    expect(count()).toBe(1); // each move put the send off again
    expect(sent()).toEqual([]);
    expect([...container.querySelectorAll("output")].map((o) => o.textContent)).toEqual(["12° up", "-5° left"]);
    run();
    expect(sent()).toEqual([{ type: "angle", pitch: 12, yaw: -5 }]);
  });

  it("straight again: both back to 0", () => {
    const { tilt, sent, run } = renderAngle();
    fireEvent.change(tilt, { target: { value: "-20" } });
    run();
    fireEvent.click(screen.getByRole("button", { name: "Straight again" }));
    run();
    expect(sent()).toEqual([
      { type: "angle", pitch: -20, yaw: 0 },
      { type: "angle", pitch: 0, yaw: 0 },
    ]);
  });

  it("follows what the server says: another phone's angle, the state, end of session", () => {
    const { tilt, swivel, receive, sent } = renderAngle();
    receive({ type: "angle", pitch: 30, yaw: -12 });
    expect([(tilt as HTMLInputElement).value, (swivel as HTMLInputElement).value]).toEqual(["30", "-12"]);
    receive({
      type: "state",
      state: {},
      camera: { yaw: 0, pitch: 0 },
      view: "3d",
      layout: {},
      room: null,
      headtrack: false,
      water: false,
      tap: false,
      angle: { pitch: 0, yaw: 7 },
      tile: { type: "tile", on: false, image: "/tile-image" },
    });
    expect([(tilt as HTMLInputElement).value, (swivel as HTMLInputElement).value]).toEqual(["0", "7"]);
    expect(sent()).toEqual([]); // only shown, not sent back
  });

  it("a send still waiting when it goes is dropped", () => {
    const { tilt, unmount, count } = renderAngle();
    fireEvent.change(tilt, { target: { value: "3" } });
    unmount();
    expect(count()).toBe(0);
  });
});
