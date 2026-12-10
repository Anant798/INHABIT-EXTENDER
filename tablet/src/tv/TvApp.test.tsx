// The TV page as a viewer and the room see it: its buttons and what it sends, over a fake connection; the plan's
// plain scripts and the network are stand-ins (any other request fails the test).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoreProvider } from "../core/context";
import type { ServerMessage } from "../core/messages";
import type { MakeWaterSounds, WaterSounds } from "../features/fixtures";
import type { StartCamera } from "../features/headtrack";
import { openCore, PLAN_JSON, CATALOGUE, stubFetch, stubPlanScript } from "../test/fakes";
import { TvApp } from "./TvApp";

const STATE: ServerMessage = {
  type: "state",
  state: { tap: "B" },
  camera: { yaw: 20, pitch: 0 },
  view: "3d",
  layout: {},
  room: null,
  headtrack: false,
  water: false,
  tap: false,
  angle: { pitch: 0, yaw: 0 },
  tile: { type: "tile", on: false, image: "/tile-image" },
};

function renderTv(startCamera?: StartCamera, waterSounds?: MakeWaterSounds) {
  const core = openCore();
  const view = render(
    <CoreProvider connection={core.connection} store={core.store}>
      <TvApp startCamera={startCamera} waterSounds={waterSounds} />
    </CoreProvider>,
  );
  const receive = (msg: ServerMessage) => act(() => core.socket().receive(msg));
  const sent = () => core.socket().sent;
  const tv = () => view.container.querySelector(".tv")!;
  return { ...core, receive, sent, tv };
}

function fakeSounds() {
  const calls: string[] = [];
  const sounds: WaterSounds = {
    shower: (on) => calls.push(`shower ${on}`),
    showerHead: (h) => calls.push(`head ${h}`),
    tap: (on) => calls.push(`tap ${on}`),
    flush: () => calls.push("flush"),
  };
  return { sounds, calls };
}

let planScript: ReturnType<typeof stubPlanScript>;
beforeEach(() => {
  planScript = stubPlanScript();
  stubFetch();
});

describe("TV page", () => {
  it("shows the room with its buttons over it, and the intro on top", () => {
    const { tv } = renderTv();
    expect(tv().querySelector("iframe#room")?.getAttribute("src")).toMatch(/^\/stream\/\?ss=ws%3A%2F%2F/);
    for (const name of [
      "Full screen",
      "2D Floor Plan",
      "Head tracking",
      "Shower",
      "Tap",
      "Flush",
      "End session",
      "Skip",
    ])
      expect(screen.getByRole("button", { name })).toBeTruthy();
    expect([...tv().children].map((e) => e.id || e.className)).toEqual([
      "room",
      "lookpad",
      "fullscreen",
      "viewToggle",
      "headTrack",
      "waterBtns",
      "endSession",
      "plan",
      "confirmEnd",
      "ended",
      "intro",
    ]);
  });

  it("2D plan: the button asks the server; the plan shows when the server says so, drawn from fresh geometry", async () => {
    const { receive, sent, tv } = renderTv();
    receive(STATE);
    fireEvent.click(screen.getByRole("button", { name: "2D Floor Plan" }));
    expect(sent()).toEqual([{ type: "view", mode: "plan" }]);
    expect(tv().classList.contains("planview")).toBe(false);
    receive({ type: "view", mode: "plan" });
    await act(() => Promise.resolve());
    await vi.waitFor(() => expect(planScript.plan.render).toHaveBeenCalled());
    expect(tv().classList.contains("planview")).toBe(true);
    expect(screen.getByRole("button", { name: "3D View" })).toBeTruthy();
    const [, , plan, config, catalogue, assets, layout] = planScript.plan.render.mock.lastCall!;
    expect([plan, config, catalogue, assets, layout]).toEqual([
      { p: PLAN_JSON, room: null },
      { tap: "B" },
      CATALOGUE,
      "/assets/",
      {},
    ]);
    // A change of finish redraws it; the camera's turn is passed on without a redraw.
    const draws = planScript.plan.render.mock.calls.length;
    receive({ type: "set", category: "tap", value: "C" });
    expect(planScript.plan.render).toHaveBeenCalledTimes(draws + 1);
    receive({ type: "camera", yaw: 90, pitch: 0 });
    expect(planScript.plan.look.mock.lastCall?.[1]).toBe(90);
    expect(planScript.plan.render).toHaveBeenCalledTimes(draws + 1);
  });

  it("2D plan: a drag sends the new layout and redraws at once", async () => {
    const { receive, sent } = renderTv();
    receive({ type: "view", mode: "plan" });
    await vi.waitFor(() => expect(planScript.plan.render).toHaveBeenCalled());
    act(() => planScript.drag({ tap: { dx: 50, dy: 0 } }));
    expect(sent()).toEqual([{ type: "layout", layout: { tap: { dx: 50, dy: 0 } } }]);
    expect(planScript.plan.render.mock.lastCall?.[6]).toEqual({ tap: { dx: 50, dy: 0 } });
    expect(planScript.plan.interact).toHaveBeenCalledOnce();
  });

  it("2D plan: with the server down the switch still works here", () => {
    const { socket, tv } = renderTv();
    socket().readyState = 3;
    fireEvent.click(screen.getByRole("button", { name: "2D Floor Plan" }));
    expect(tv().classList.contains("planview")).toBe(true);
  });

  it("end session: asks first (Keep going focused); Esc or Keep going closes; End session sends it", () => {
    const { sent } = renderTv();
    const dialog = () => screen.getByRole("dialog", { hidden: true });
    expect(dialog().hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(dialog().hidden).toBe(false);
    expect(document.activeElement?.id).toBe("cancelEnd");
    fireEvent.keyDown(window, { key: "f" }); // nothing else while asking
    fireEvent.keyDown(window, { key: "Escape" });
    expect(dialog().hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep going" }));
    expect(document.activeElement?.id).toBe("endSession");
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    fireEvent.click(dialog().querySelector("#confirmEndBtn")!);
    expect(dialog().hidden).toBe(true);
    expect(sent()).toEqual([{ type: "end-session" }]);
  });

  it("session ended: a thank-you for four seconds", () => {
    vi.useFakeTimers();
    const { receive } = renderTv();
    const ended = () => screen.getByRole("status", { hidden: true });
    expect(ended().hidden).toBe(true);
    receive({ type: "session-ended" });
    expect(ended().hidden).toBe(false);
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(ended().hidden).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(ended().hidden).toBe(true);
  });

  it("look around: arrow keys and a drag send the camera, ~15 a second; double-click is full screen", () => {
    vi.useFakeTimers();
    const full = vi.fn(() => Promise.resolve());
    document.documentElement.requestFullscreen = full;
    const { receive, sent } = renderTv();
    receive(STATE);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(sent()).toEqual([{ type: "camera", yaw: 40, pitch: 0 }]);
    const pad = screen.getByRole("application");
    fireEvent.pointerDown(pad, { clientX: 100, clientY: 100, pointerId: 1 });
    expect(pad.classList.contains("dragging")).toBe(true);
    fireEvent.pointerMove(pad, { clientX: 100 + innerWidth / 2, clientY: 100 });
    fireEvent.pointerUp(pad);
    fireEvent.pointerMove(pad, { clientX: 0, clientY: 0 }); // not dragging any more
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(sent()[1]).toEqual({ type: "camera", yaw: 130, pitch: 0 });
    expect(sent()).toHaveLength(2);
    expect(pad.classList.contains("dragging")).toBe(false);
    fireEvent.doubleClick(pad);
    expect(full).toHaveBeenCalledOnce();
  });

  it("full screen: F or the button; its label follows", () => {
    const full = vi.fn(() => Promise.resolve());
    document.documentElement.requestFullscreen = full;
    renderTv();
    fireEvent.keyDown(window, { key: "F" });
    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
    expect(full).toHaveBeenCalledTimes(2);
    const exit = vi.fn(() => Promise.resolve());
    document.exitFullscreen = exit;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: document.documentElement });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const button = screen.getByRole("button", { name: "Exit full screen" });
    expect(button.title).toBe("Exit full screen (F or Esc)");
    fireEvent.click(button);
    expect(exit).toHaveBeenCalledOnce();
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
  });

  it("the buttons fade when the mouse rests, and come back when it moves", () => {
    vi.useFakeTimers();
    const { tv } = renderTv();
    expect(tv().classList.contains("idle")).toBe(false);
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(tv().classList.contains("idle")).toBe(true);
    fireEvent.mouseMove(window);
    expect(tv().classList.contains("idle")).toBe(false);
  });

  it("head tracking: the camera starts, then on is asked; the button follows the server; off stops the camera", async () => {
    const stop = vi.fn();
    const start = vi.fn<StartCamera>(() => Promise.resolve({ stop }));
    const { receive, sent } = renderTv(start);
    fireEvent.click(screen.getByRole("button", { name: "Head tracking" }));
    await vi.waitFor(() => expect(sent()).toEqual([{ type: "headtrack", on: true }]));
    receive({ type: "headtrack", on: true });
    const button = screen.getByRole("button", { name: "Head tracking on" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(window, { key: "h" });
    expect(sent()[1]).toEqual({ type: "headtrack", on: false });
    receive({ type: "headtrack", on: false, error: "no face" });
    expect(stop).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Head tracking: no face" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("water: the buttons and W / T / L ask the server; the buttons follow what it says", () => {
    const { receive, sent } = renderTv(undefined, () => fakeSounds().sounds);
    receive(STATE);
    fireEvent.click(screen.getByRole("button", { name: "Shower" }));
    fireEvent.click(screen.getByRole("button", { name: "Tap" }));
    fireEvent.click(screen.getByRole("button", { name: "Flush" }));
    expect(sent()).toEqual([{ type: "water", on: true }, { type: "tap", on: true }, { type: "flush" }]);
    receive({ type: "water", on: true });
    receive({ type: "tap", on: true });
    expect(screen.getByRole("button", { name: "Shower on" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Tap on" }).getAttribute("aria-pressed")).toBe("true");
    for (const key of ["w", "t", "l"]) fireEvent.keyDown(window, { key });
    expect(sent().slice(3)).toEqual([{ type: "water", on: false }, { type: "tap", on: false }, { type: "flush" }]);
  });

  it("water sounds: made only when something is heard; follow the shower, the tap, each flush and the head", () => {
    const fake = fakeSounds();
    const make = vi.fn<MakeWaterSounds>(() => fake.sounds);
    const { receive } = renderTv(undefined, make);
    receive({ ...STATE, state: { showerhead: "C" } });
    expect(make).not.toHaveBeenCalled(); // all off: no sound made
    receive({ type: "water", on: true });
    expect(make.mock.calls).toEqual([["C"]]);
    receive({ type: "set", category: "showerhead", value: "B" });
    receive({ type: "tap", on: true });
    receive({ type: "flush" });
    receive({ type: "flush" });
    receive({ type: "water", on: false });
    expect(fake.calls).toEqual(["shower true", "head B", "tap true", "flush", "flush", "shower false"]);
    expect(make).toHaveBeenCalledOnce();
  });

  it("head tracking: a camera that isn't allowed says so, and nothing is sent", async () => {
    const start = vi.fn<StartCamera>(() => Promise.reject(new Error("NotAllowedError")));
    const { sent } = renderTv(start);
    fireEvent.click(screen.getByRole("button", { name: "Head tracking" }));
    await screen.findByRole("button", { name: "Head tracking: no camera allowed" });
    expect(sent()).toEqual([]);
  });

  it("upload: opens the shared upload card with the room as it is; its room goes to the server", async () => {
    const open = vi.fn();
    window.InhabitUpload = { open, close: vi.fn() };
    const { receive, sent } = renderTv();
    receive({ ...STATE, room: { w: 2400, d: 2000, h: 2700 } });
    fireEvent.click(screen.getByRole("button", { name: "Upload floor plan" }));
    const opts = open.mock.lastCall?.[0] as { base: string; current: unknown; send(room: unknown): void };
    expect([opts.base, opts.current]).toEqual(["", { w: 2400, d: 2000, h: 2700 }]);
    opts.send(null);
    expect(sent()).toEqual([{ type: "room", room: null }]);
    // Typing in the card: the page's keys leave it alone.
    const card = Object.assign(document.createElement("div"), { className: "inhabit-upload" });
    document.body.append(card);
    fireEvent.keyDown(window, { key: "p" });
    card.remove();
    expect(sent()).toHaveLength(1);
    await Promise.resolve();
  });
});
