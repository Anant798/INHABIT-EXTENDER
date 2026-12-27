// The phone page as a visitor and the room see it: what it shows and what it sends, over a fake connection. The
// plan's plain script, the 3D viewer, the microphone and the network are stand-ins (any other request fails the test).
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoreProvider } from "../core/context";
import type { Catalogue, LightingSchedule, Mockups, ServerMessage } from "../core/messages";
import type { Clock } from "../features/look";
import {
  catalogueFixture,
  fakeConnection,
  fakeMic,
  fakeModelScript,
  lightingFixture,
  mockupsFixture,
  PLAN_JSON,
  stubPlanScript,
} from "../test/fakes";
import { RoomStore } from "../core/room-store";
import { PhoneApp } from "./PhoneApp";

const CAT = catalogueFixture();
const STATE: ServerMessage = {
  type: "state",
  state: { tap: "B", tapfinish: "Brass" },
  camera: { yaw: 20, pitch: -10 },
  view: "3d",
  layout: {},
  room: null,
  headtrack: false,
  water: false,
  tap: false,
  angle: { pitch: 0, yaw: 0 },
  tile: { type: "tile", on: false, image: "/tile-image" },
};

let voiceAnswer: () => Response;
function stubNetwork() {
  const fetch = vi.fn((url: string, _init?: RequestInit) => {
    if (url.startsWith("/assets/plan.json?")) return Promise.resolve(new Response(JSON.stringify(PLAN_JSON)));
    if (url === "/voice") return Promise.resolve(voiceAnswer());
    throw new Error(`unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** A clock the look's throttle runs on: `run()` fires what's waiting. */
function testClock() {
  let now = 10_000;
  const timers = new Map<number, () => void>();
  let id = 0;
  const clock: Clock = {
    now: () => now,
    setTimeout: (fn) => (timers.set(++id, fn), id),
    clearTimeout: (t) => timers.delete(t as number),
  };
  return {
    clock,
    tick: (ms: number) => (now += ms),
    run: () => {
      for (const [k, fn] of [...timers]) {
        timers.delete(k);
        fn();
      }
    },
  };
}

async function renderPhone({
  catalogue = Promise.resolve<Catalogue>(CAT),
  lighting,
  mockups,
}: { catalogue?: Promise<Catalogue>; lighting?: Promise<LightingSchedule>; mockups?: Promise<Mockups> } = {}) {
  const fake = fakeConnection();
  const store = new RoomStore();
  fake.connection.subscribe(store.apply);
  const mic = fakeMic();
  const model = fakeModelScript();
  const time = testClock();
  const audio = { play: vi.fn(() => Promise.resolve()), pause: vi.fn() };
  const view = render(
    <CoreProvider connection={fake.connection} store={store}>
      <PhoneApp
        catalogue={catalogue}
        lighting={lighting}
        mockups={mockups}
        clock={time.clock}
        voice={{ micDeps: mic.deps, session: "tablet-test", createAudio: () => audio as unknown as HTMLAudioElement }}
        loadModel={model.load}
      />
    </CoreProvider>,
  );
  const settled = (p: Promise<unknown>) =>
    p.then(
      () => {},
      () => {},
    );
  await act(() =>
    Promise.all([settled(catalogue), settled(lighting ?? Promise.resolve()), settled(mockups ?? Promise.resolve())]),
  );
  const socket = () => fake.socket();
  const receive = (msg: ServerMessage) => act(() => socket().receive(msg));
  const sent = () => socket().sent;
  const $ = <E extends Element = HTMLElement>(sel: string) => view.container.querySelector<E>(sel)!;
  return { ...fake, store, mic, model, time, audio, view, receive, sent, $ };
}

let planScript: ReturnType<typeof stubPlanScript>;
beforeEach(() => {
  planScript = stubPlanScript();
  stubNetwork();
  voiceAnswer = () => new Response(JSON.stringify({ transcript: "brass tap", reply: "Brass it is." }));
});

describe("phone page", () => {
  it("shows the intro, the voice bar, the view card and a card per fitting and look, in order", async () => {
    const { $, view } = await renderPhone();
    expect($("#intro video").getAttribute("aria-label")).toMatch(/^inhabit intro: see it change/);
    expect($("#intro video").getAttribute("src")).toBe("/assets/intro-landscape.mp4"); // jsdom isn't portrait
    expect([...view.container.querySelectorAll(".card h2")].map((h) => h.textContent)).toEqual([
      "View",
      "Tap3 models · tap one to see it in 3D",
      "Washbasin2 models · tap one to see it in 3D",
      "Commode3 models · tap one to see it in 3D",
      "Shower head2 models · tap one to see it in 3D",
      "Wall tiles",
      "Lighting",
      "Shower screen frame",
    ]);
    expect(screen.getByRole("button", { name: /^Tap 2 \(tap B name\)/ }).textContent).toBe(
      "Tap 2 (tap B name)Kohler K-2 · wall",
    );
    for (const name of [
      "Shower: off",
      "Tap: off",
      "Flush",
      "Centre the view",
      "Floor plan here",
      "2D plan on the screen",
      "Upload floor plan",
    ])
      expect(screen.getByRole("button", { name })).toBeTruthy();
    expect($("footer").textContent).toBe("Feel the Design come to Life.");
  });

  it("status: connecting until the link opens (after the catalogue), then Connected, Reconnecting when it drops", async () => {
    const { $, socket, sockets, later } = await renderPhone();
    expect(sockets).toHaveLength(1);
    expect([$("#status").textContent, $("#status").className]).toEqual(["connecting…", ""]);
    act(() => socket().open());
    expect([$("#status").textContent, $("#status").className]).toEqual(["Connected", "connected"]);
    act(() => socket().drop());
    expect([$("#status").textContent, $("#status").className]).toEqual(["Reconnecting…", ""]);
    later[0]();
    expect(sockets).toHaveLength(2);
  });

  it("no catalogue: says the server can't be reached and never connects", async () => {
    const { $, sockets } = await renderPhone({ catalogue: Promise.reject(new Error("offline")) });
    expect($("#status").textContent).toBe("Can't reach the control server");
    expect(sockets).toHaveLength(0);
    expect(document.querySelectorAll(".card")).toHaveLength(1);
  });

  it("ticks what's in the room once the state arrives (unchosen items show their default); a tap sends set", async () => {
    const { socket, receive, sent, view } = await renderPhone();
    act(() => socket().open());
    const tapRow = (n: number) => screen.getByRole("button", { name: new RegExp(`^Tap ${n} `) });
    expect(tapRow(2).getAttribute("aria-pressed")).toBeNull(); // nothing known yet
    receive(STATE);
    expect([tapRow(1), tapRow(2)].map((b) => [b.className, b.getAttribute("aria-pressed")])).toEqual([
      ["row", "false"],
      ["row selected", "true"],
    ]);
    const lighting = within(view.container.querySelectorAll<HTMLElement>(".card")[6]);
    expect(lighting.getByRole("button", { name: /^Daylight/ }).getAttribute("aria-pressed")).toBe("true");
    expect(lighting.getByRole("button", { name: /^Evening/ }).title).toBe("Warm evening");
    fireEvent.click(lighting.getByRole("button", { name: /^Evening/ }));
    expect(sent()).toEqual([{ type: "set", category: "lighting", value: "Evening" }]);
    receive({ type: "set", category: "lighting", value: "Evening" });
    expect(lighting.getByRole("button", { name: /^Evening/ }).className).toBe("chip two-line selected");
    const tile = view.container.querySelector<HTMLElement>(".card:nth-of-type(6) .dot")!;
    expect(tile.style.background).toContain("/assets/tile-Grey.jpg");
  });

  it("lighting: each mood's colour and lux under its chip, and the table of the mood in the room", async () => {
    const { socket, receive, view } = await renderPhone({ lighting: Promise.resolve(lightingFixture()) });
    act(() => socket().open());
    receive(STATE);
    const card = view.container.querySelectorAll<HTMLElement>(".card")[6];
    const lighting = within(card);
    expect(lighting.getByRole("button", { name: /^Daylight/ }).textContent).toBe("Daylight#FFFCF8 · 271 lx");
    expect(lighting.getByRole("button", { name: /^Evening/ }).textContent).toBe("Evening#FFDDB8 · 209 lx");
    const dot = card.querySelector<HTMLElement>(".dot")!;
    expect(dot.style.background).toBe("rgb(255, 252, 248)"); // #FFFCF8, the light's own colour
    const table = () => card.querySelector(".sched")!;
    expect(table().querySelector(".head")!.textContent).toBe(
      "#FFFCF8Daylight: 4,033 lm in all, about 271 lux across the room",
    );
    expect([...table().querySelectorAll("tbody tr")].map((tr) => tr.textContent)).toEqual([
      "Downlights61921,152#FFFCF8",
      "Daylight panel1400400#FFFCF8",
    ]);
    expect(table().querySelector(".foot")!.textContent).toMatch(
      /^Design values: .* A downlight dimmed to 0 lm is off\.$/,
    );
    receive({ type: "set", category: "lighting", value: "Evening" }); // by voice, or another phone
    expect(table().querySelector(".head")!.textContent).toMatch(/^#FFDDB8Evening: 3,113 lm/);
  });

  it("mockups: the first card; a tap sends every item of the design in order; ticked while the room is it", async () => {
    const { socket, receive, sent, view } = await renderPhone({ mockups: Promise.resolve(mockupsFixture()) });
    const card = view.container.querySelectorAll<HTMLElement>(".card")[1];
    expect(card.querySelector("h2")!.textContent).toBe("Mockupsfour finished looks · tap one to apply it");
    const mockups = within(card);
    const button = (n: number) => mockups.getByRole("button", { name: `Mockup ${n}` });
    expect(
      mockups
        .getAllByRole("button")
        .filter((b) => /^Mockup /.test(b.textContent ?? ""))
        .map((b) => b.textContent),
    ).toEqual(["Mockup 1", "Mockup 2"]);
    expect(mockups.getByRole("button", { name: "Save Template" })).toBeTruthy();
    act(() => socket().open());
    receive(STATE); // tap B in Brass; the rest as the catalogue starts
    expect([button(1), button(2)].map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);

    fireEvent.click(button(1));
    expect(sent()).toEqual([
      { type: "set", category: "lighting", value: "Evening" },
      { type: "set", category: "tap", value: "B" },
      { type: "set", category: "tapfinish", value: "Brass" },
      { type: "set", category: "walltile", value: "Beige" },
    ]);
    expect(button(1).getAttribute("aria-pressed")).toBe("false"); // not until the room has it
    for (const msg of sent()) receive(msg as ServerMessage);
    expect(button(1).getAttribute("aria-pressed")).toBe("true");
    expect(button(1).className).toBe("chip selected");

    // The Tile studio's own tile covers the design's wall tile; choosing something else leaves the design too.
    receive({ type: "tile", on: true, v: 1, w: 600, h: 300, grout: 0, image: "/tile-image" });
    expect(button(1).getAttribute("aria-pressed")).toBe("false");
    receive({ type: "tile", on: false, image: "/tile-image" });
    expect(button(1).getAttribute("aria-pressed")).toBe("true");
    receive({ type: "set", category: "tap", value: "A" });
    expect([button(1), button(2)].map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });

  it("saves current selections, creates or associates a customer, links a claim, and issues activation once", async () => {
    const customer = {
      id: "local-customer",
      name: "A Customer",
      email: null,
      username: "inhabit-customer",
      global_customer_id: null,
      account_state: "activation_pending",
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === "/templates" && init?.method === "POST")
        return new Response(JSON.stringify({ id: "saved-template" }), { status: 201 });
      if (url === "/customers" && (!init?.method || init.method === "GET"))
        return new Response(JSON.stringify([customer]));
      if (url === "/customers" && init?.method === "POST")
        return new Response(JSON.stringify({ ...customer, id: "new-customer", name: "New Customer" }), { status: 201 });
      if (url === "/templates/saved-template/customer" && init?.method === "POST")
        return new Response(null, { status: 204 });
      if (url === "/customers/local-customer/claim" && init?.method === "POST")
        return new Response(JSON.stringify({ account_state: "linked" }));
      if (url === "/customers/local-customer/activation" && init?.method === "POST")
        return new Response(
          JSON.stringify({ username: "inhabit-customer", activation_credential: "x".repeat(43), expires_in: 172800 }),
        );
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { socket, receive, view } = await renderPhone({ mockups: Promise.resolve(mockupsFixture()) });
    act(() => socket().open());
    receive(STATE);
    const card = within(view.container.querySelectorAll<HTMLElement>(".card")[1]);
    fireEvent.change(card.getByPlaceholderText("Template name"), { target: { value: "Warm stone" } });
    fireEvent.click(card.getByRole("button", { name: "Save Template" }));
    await waitFor(() => expect(card.getByText("Design saved locally.")).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Customer account" }));
    await waitFor(() => expect(card.getByRole("option", { name: /A Customer/ })).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Associate saved design" }));
    await waitFor(() => expect(card.getByText(/Design associated with A Customer/)).toBeTruthy());
    fireEvent.change(card.getByLabelText("New customer name"), { target: { value: "New Customer" } });
    fireEvent.click(card.getByRole("button", { name: "Create customer and associate" }));
    await waitFor(() => expect(card.getByText(/Username: inhabit-customer/)).toBeTruthy());
    const customerSelect = card.getByLabelText<HTMLSelectElement>("Existing local customer");
    fireEvent.change(customerSelect, { target: { value: "local-customer" } });
    expect(customerSelect.value).toBe("local-customer");
    const claimInput = card.getByLabelText<HTMLInputElement>("Existing account claim code");
    fireEvent.change(claimInput, { target: { value: "c".repeat(43) } });
    expect(claimInput.value).toBe("c".repeat(43));
    const claimButton = card.getByRole<HTMLButtonElement>("button", { name: "Link to existing account" });
    expect(claimButton.disabled).toBe(false);
    fireEvent.click(claimButton);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/customers/local-customer/claim",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    await waitFor(() =>
      expect(card.getByText("Customer account linked. Associated designs will sync to their account.")).toBeTruthy(),
    );
    fireEvent.click(card.getByRole("button", { name: "Issue one-time activation credential" }));
    await waitFor(() => expect(card.getByText(/inhabit-customer/)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith("/templates", expect.objectContaining({ method: "POST" }));
  });

  it("shows trusted-network and API failures without hiding management errors", async () => {
    const customer = {
      id: "local-customer",
      name: "A Customer",
      email: null,
      username: "inhabit-customer",
      global_customer_id: null,
      account_state: "linked",
    };
    let listFails = true;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === "/templates" && init?.method === "POST")
        return new Response(JSON.stringify({ id: "saved-template" }), { status: 201 });
      if (url === "/customers" && (!init?.method || init.method === "GET")) {
        if (listFails) {
          listFails = false;
          return new Response(JSON.stringify({ error: "trusted store network" }), { status: 403 });
        }
        return new Response(JSON.stringify([customer]));
      }
      return new Response(JSON.stringify({ error: "store operation unavailable" }), { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { socket, receive, view } = await renderPhone({ mockups: Promise.resolve(mockupsFixture()) });
    act(() => socket().open());
    receive(STATE);
    const card = within(view.container.querySelectorAll<HTMLElement>(".card")[1]);
    fireEvent.change(card.getByPlaceholderText("Template name"), { target: { value: "Saved once" } });
    fireEvent.click(card.getByRole("button", { name: "Save Template" }));
    await waitFor(() => expect(card.getByText("Design saved locally.")).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Customer account" }));
    await waitFor(() => expect(card.getByText("trusted store network")).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Customer account" }));
    fireEvent.click(card.getByRole("button", { name: "Customer account" }));
    await waitFor(() => expect(card.getByRole("option", { name: /A Customer/ })).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Associate saved design" }));
    await waitFor(() => expect(card.getByText("store operation unavailable")).toBeTruthy());
    fireEvent.change(card.getByLabelText("New customer name"), { target: { value: "New Customer" } });
    fireEvent.click(card.getByRole("button", { name: "Create customer and associate" }));
    await waitFor(() => expect(card.getByText("store operation unavailable")).toBeTruthy());
    fireEvent.change(card.getByLabelText("Existing account claim code"), { target: { value: "c".repeat(43) } });
    fireEvent.click(card.getByRole("button", { name: "Link to existing account" }));
    expect(confirm).toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(card.getByRole("button", { name: "Link to existing account" }));
    await waitFor(() => expect(card.getByText("store operation unavailable")).toBeTruthy());
    fireEvent.click(card.getByRole("button", { name: "Issue one-time activation credential" }));
    await waitFor(() => expect(card.getByText("store operation unavailable")).toBeTruthy());
  });

  it("mockups: no card when the designs can't be had (an older server)", async () => {
    const { view } = await renderPhone({ mockups: Promise.reject(new Error("404")) });
    expect(view.container.querySelectorAll(".card h2")[1].textContent).toMatch(/^Tap/);
  });

  it("lighting: without the schedule the chips show the colour alone and there's no table", async () => {
    const { socket, receive, view } = await renderPhone({ lighting: Promise.reject(new Error("404")) });
    act(() => socket().open());
    receive(STATE);
    const card = view.container.querySelectorAll<HTMLElement>(".card")[6];
    expect(within(card).getByRole("button", { name: /^Daylight/ }).textContent).toBe("Daylight#FFFCF8");
    expect(card.querySelector(".sched")).toBeNull();
  });

  it("a fitting row puts it in the room and opens it in 3D, in the room's finish; finishes and Close", async () => {
    const { socket, receive, sent, model, $ } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    fireEvent.click(screen.getByRole("button", { name: /^Tap 3 / }));
    expect(sent()).toEqual([{ type: "set", category: "tap", value: "C" }]);
    const dialog = within(screen.getByRole("dialog", { name: /Tap 3/ }));
    expect(document.activeElement?.id).toBe("viewerClose");
    expect([$("#viewerTitle").textContent, $("#viewerModel").textContent]).toEqual(["Tap", "Kohler K-3 · tap C label"]);
    await vi.waitFor(() => expect(model.shown).toHaveLength(1));
    expect([model.shown[0].url, model.shown[0].finish]).toEqual(["/assets/model-tap-C.glb", "Brass"]);
    expect(dialog.getByRole("button", { name: "Put this in the room" })).toHaveProperty("disabled", false);
    receive({ type: "set", category: "tap", value: "C" }); // the server's answer
    expect(dialog.getByRole("button", { name: "✓ In the room" })).toHaveProperty("disabled", true);

    // A finish: sent, shown at once (before the server answers), the model repainted.
    fireEvent.click(dialog.getByRole("button", { name: "Polished Chrome" }));
    expect(sent().slice(-1)).toEqual([{ type: "set", category: "tapfinish", value: "Chrome" }]);
    expect(dialog.getByRole("button", { name: "Polished Chrome" }).className).toBe("chip selected");
    await vi.waitFor(() => expect(model.shown[0].view.finish).toHaveBeenCalledWith("Chrome", "Chrome"));
    expect($("#viewerLid")).toBeNull(); // a tap has no lid
    // Another screen picks a finish (here the one the room had before: no change in the room's state): it shows.
    receive({ type: "set", category: "tapfinish", value: "Brass" });
    expect(dialog.getByRole("button", { name: "Vibrant Brass" }).className).toBe("chip selected");

    fireEvent.keyDown($("#spin"), { key: "ArrowLeft" });
    expect(model.shown[0].view.turn).toHaveBeenCalledWith(-15);
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: /Tap 3/ })).toBeNull();
    expect(model.shown[0].view.dispose).toHaveBeenCalled();
  });

  it("a commode with a separate lid: its colours on the card and in 3D, sent as commodelidfinish", async () => {
    const { socket, receive, sent, model, $ } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    // On the card, under the commode's finishes: which models it is for, and the lid's colours.
    expect($(".lidNote").textContent).toBe("Lid colour (commode 3: the base takes the colour above)");
    fireEvent.click(screen.getByRole("button", { name: "Black" }));
    expect(sent().slice(-1)).toEqual([{ type: "set", category: "commodelidfinish", value: "Black" }]);
    receive({ type: "set", category: "commodelidfinish", value: "Black" });

    fireEvent.click(screen.getByRole("button", { name: /^Commode 3 / }));
    const dialog = within(screen.getByRole("dialog", { name: /Commode 3/ }));
    await vi.waitFor(() => expect(model.shown).toHaveLength(1));
    expect(model.shown[0].opts).toMatchObject({ ceramic: true, lid: "Black" });
    const lid = within($("#viewerLid"));
    expect($("#viewerLid .lab").textContent).toBe("Lid colour (the base takes the finish above)");
    expect(lid.getByRole("button", { name: "Black" }).className).toBe("chip selected");
    fireEvent.click(lid.getByRole("button", { name: "White" }));
    expect(sent().slice(-1)).toEqual([{ type: "set", category: "commodelidfinish", value: "White" }]);
    await vi.waitFor(() => expect(model.shown[0].view.finish).toHaveBeenLastCalledWith("Chrome", "White"));
    // The base's finish leaves the lid as it is.
    fireEvent.click(dialog.getByRole("button", { name: "Vibrant Brass" }));
    await vi.waitFor(() => expect(model.shown[0].view.finish).toHaveBeenLastCalledWith("Brass", "White"));
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));

    // A commode without a lid of its own: no lid row, the finish on the whole model.
    fireEvent.click(screen.getByRole("button", { name: /^Commode 1 / }));
    await vi.waitFor(() => expect(model.shown).toHaveLength(2));
    expect($("#viewerLid")).toBeNull();
    expect(model.shown[1].opts).toMatchObject({ lid: model.shown[1].finish });
  });

  it("Put this in the room sends the fitting", async () => {
    const { socket, receive, sent } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    fireEvent.click(screen.getByRole("button", { name: /^Commode 2 / }));
    receive({ type: "set", category: "commode", value: "A" }); // someone else chose another one meanwhile
    fireEvent.click(screen.getByRole("button", { name: "Put this in the room" }));
    expect(sent().slice(-1)).toEqual([{ type: "set", category: "commode", value: "B" }]);
  });

  it("look: follows the room's view; the dial's keys and Centre send it; a finger on it holds it", async () => {
    const { socket, receive, sent, $, time } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const dial = $("#dial");
    expect([$("#dialDeg").textContent, $("#tiltOut").textContent]).toEqual(["20° R", "10° down"]);
    expect(dial.getAttribute("aria-valuetext")).toBe("turned 20 degrees right");
    expect($("#dialKnob").getAttribute("transform")).toBe("rotate(20 95 95)");
    expect(planScript.plan.look.mock.lastCall?.[1]).toBe(20); // the phone's plan faces the same way
    fireEvent.keyDown(dial, { key: "ArrowLeft" });
    fireEvent.keyDown(dial, { key: "x" });
    expect(sent()).toEqual([{ type: "camera", yaw: 10, pitch: -10 }]);
    fireEvent.keyDown(dial, { key: "Home" });
    expect(sent().slice(-1)).toEqual([{ type: "camera", yaw: 0, pitch: -10 }]);
    fireEvent.click(screen.getByRole("button", { name: "Centre the view" }));
    expect(sent().slice(-1)).toEqual([{ type: "camera", yaw: 0, pitch: 0 }]);

    // Drag round the dial: sent at once, then at most every 66 ms, the last position always.
    dial.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 }) as DOMRect;
    const before = sent().length;
    fireEvent.pointerDown(dial, { clientX: 100, clientY: 0, pointerId: 1 });
    receive({ type: "camera", yaw: 120, pitch: 0 }); // another screen: ignored under the finger
    expect($("#dialDeg").textContent).toBe("0°");
    fireEvent.pointerMove(dial, { clientX: 200, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(dial, { clientX: 100, clientY: 200, pointerId: 1 });
    expect(sent().slice(before)).toEqual([{ type: "camera", yaw: 90, pitch: 0 }]);
    time.tick(70);
    time.run();
    expect(sent().slice(-1)).toEqual([{ type: "camera", yaw: -180, pitch: 0 }]);
    fireEvent.pointerUp(dial, { pointerId: 1 });
    expect(sent().slice(-1)).toEqual([{ type: "camera", yaw: -180, pitch: 0 }]);
    receive({ type: "camera", yaw: 45 });
    expect($("#dialDeg").textContent).toBe("45° R");
  });

  it("tilt: the slider sends as it moves and when it's let go", async () => {
    const { socket, receive, sent, $ } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const tilt = $<HTMLInputElement>("#tilt");
    expect(tilt.value).toBe("-10");
    fireEvent.pointerDown(tilt);
    receive({ type: "camera", pitch: 50 });
    expect(tilt.value).toBe("-10"); // held
    fireEvent.input(tilt, { target: { value: "30" } }); // a finger moving it
    expect([$("#tiltOut").textContent, tilt.getAttribute("aria-valuetext")]).toEqual([
      "30° up",
      "tilted 30 degrees up",
    ]);
    expect(sent()).toEqual([{ type: "camera", yaw: 20, pitch: 30 }]);
    fireEvent.pointerUp(tilt);
    tilt.dispatchEvent(new Event("change")); // let go: sent at once
    expect(sent()).toEqual([
      { type: "camera", yaw: 20, pitch: 30 },
      { type: "camera", yaw: 20, pitch: 30 },
    ]);
  });

  it("water: the shower, tap and flush pills ask the server and follow what it says", async () => {
    const { socket, receive, sent } = await renderPhone();
    act(() => socket().open());
    fireEvent.click(screen.getByRole("button", { name: "Shower: off" }));
    fireEvent.click(screen.getByRole("button", { name: "Flush" }));
    expect(sent()).toEqual([{ type: "water", on: true }, { type: "flush" }]);
    receive({ ...STATE, water: true, tap: true });
    expect(screen.getByRole("button", { name: "Shower: on" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tap: on" }));
    expect(sent().slice(-1)).toEqual([{ type: "tap", on: false }]);
    receive({ type: "water", on: false });
    expect(screen.getByRole("button", { name: "Shower: off" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("the shower head's card aims the head: sliders sent a moment after they stop, following the server", async () => {
    const { socket, receive, sent, time, view } = await renderPhone();
    act(() => socket().open());
    const card = within(view.container.querySelectorAll<HTMLElement>(".card")[4]);
    const tilt = card.getByRole("slider", { name: "Shower head tilt, down to up" });
    fireEvent.change(tilt, { target: { value: "15" } });
    expect(sent()).toEqual([]);
    act(() => time.run());
    expect(sent()).toEqual([{ type: "angle", pitch: 15, yaw: 0 }]);
    receive({ type: "angle", pitch: 15, yaw: -30 });
    expect(card.getByText("-30° left")).toBeTruthy();
    expect(card.getByText("Angle", { exact: false })).toBeTruthy(); // under the shower head's card
  });

  it("the wall tiles' card has the Tile studio; while its tile is on the walls, no catalogue tile is ticked", async () => {
    const { socket, receive, sent, view } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const card = within(view.container.querySelectorAll<HTMLElement>(".card")[5]);
    expect(card.getByText("Tile studio")).toBeTruthy();
    const grey = card.getByRole("button", { name: /^Grey/ });
    expect(grey.getAttribute("aria-pressed")).toBe("true");
    receive({ type: "tile", on: true, v: 1, w: 600, h: 300, grout: 0, image: "/tile-image" });
    expect(grey.getAttribute("aria-pressed")).toBe("false");
    expect(card.getByText("Your tile is on the walls: 600 × 300 mm.")).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "Back to the catalogue tile" }));
    expect(sent()).toEqual([{ type: "tile", on: false }]);
    receive({ type: "tile", on: false, image: "/tile-image" });
    expect(grey.getAttribute("aria-pressed")).toBe("true");
  });

  it("the TV's view: the button asks the server and follows what it says", async () => {
    const { socket, receive, sent } = await renderPhone();
    act(() => socket().open());
    fireEvent.click(screen.getByRole("button", { name: "2D plan on the screen" }));
    expect(sent()).toEqual([{ type: "view", mode: "plan" }]);
    receive({ type: "view", mode: "plan" });
    const button = screen.getByRole("button", { name: "3D room on the screen" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(sent().slice(-1)).toEqual([{ type: "view", mode: "3d" }]);
  });

  it("floor plan here: opens full screen from fresh geometry, follows changes, drags, undo, reset, close", async () => {
    const { socket, receive, sent, $ } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const sheet = $("#planSheet");
    expect(sheet.hidden).toBe(true);
    expect(planScript.plan.interact).toHaveBeenCalledOnce(); // ready before it opens
    fireEvent.click(screen.getByRole("button", { name: "Floor plan here" }));
    expect(sheet.hidden).toBe(false);
    await vi.waitFor(() => expect(planScript.plan.render).toHaveBeenCalled());
    expect(document.activeElement?.id).toBe("planClose");
    const [, , plan, config, catalogue, assets, layout] = planScript.plan.render.mock.lastCall!;
    expect([plan, config, catalogue, assets, layout]).toEqual([
      { p: PLAN_JSON, room: null },
      { tap: "B", tapfinish: "Brass" },
      CAT,
      "/assets/",
      {},
    ]);
    const draws = planScript.plan.render.mock.calls.length;
    receive({ type: "room", room: { w: 3000, d: 2500, h: 2700, door: { wall: "N", at: 1000 } } });
    expect(planScript.plan.render).toHaveBeenCalledTimes(draws + 1);
    act(() => planScript.drag({ tap: { dx: 50, dy: 0 } }));
    expect(sent()).toEqual([{ type: "layout", layout: { tap: { dx: 50, dy: 0 } } }]);
    expect(planScript.plan.render.mock.lastCall?.[6]).toEqual({ tap: { dx: 50, dy: 0 } });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect([planScript.controller.undo, planScript.controller.reset].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(sheet.hidden).toBe(true);
    expect(document.activeElement?.id).toBe("planHere");
    receive({ type: "set", category: "tap", value: "A" }); // closed: not redrawn
    expect(planScript.plan.render).toHaveBeenCalledTimes(draws + 2);
  });

  it("floor plan here: geometry that doesn't load keeps the last drawing (console only, as before)", async () => {
    const { socket, receive } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetch).mockImplementationOnce(() => Promise.reject(new Error("offline")));
    fireEvent.click(screen.getByRole("button", { name: "Floor plan here" }));
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith("[plan]", expect.any(Error)));
    expect(planScript.plan.render).not.toHaveBeenCalled();
    expect(document.activeElement?.id).toBe("planClose");
  });

  it("upload: the shared upload card, with the room's size; what it picks goes to the server", async () => {
    const { socket, receive, sent } = await renderPhone();
    act(() => socket().open());
    receive(STATE);
    const open = vi.fn();
    window.InhabitUpload = { open, close: vi.fn() };
    fireEvent.click(screen.getByRole("button", { name: "Upload floor plan" }));
    const opts = open.mock.lastCall![0] as { base: string; current: unknown; send(room: null): void };
    expect([opts.base, opts.current]).toEqual(["", null]);
    opts.send(null);
    expect(sent()).toEqual([{ type: "room", room: null }]);
  });

  it("voice: a typed request goes to /voice with the session; the caption and the spoken reply follow", async () => {
    const { $, audio } = await renderPhone();
    voiceAnswer = () =>
      new Response(JSON.stringify({ transcript: "brass tap", reply: "Brass it is.", audio: "UklGRg==" }));
    const typed = $<HTMLInputElement>("#typed");
    fireEvent.change(typed, { target: { value: "  brass tap " } });
    fireEvent.submit($("#typeForm"));
    expect(typed.value).toBe("");
    expect($("#reply").textContent).toBe("…");
    await vi.waitFor(() => expect($("#reply").textContent).toBe("Brass it is."));
    expect($("#heard").textContent).toBe("Heard: “brass tap”");
    expect(audio.play).toHaveBeenCalled();
    const [url, init] = vi.mocked(fetch).mock.lastCall!;
    expect([url, init?.body, init?.headers]).toEqual([
      "/voice",
      '{"text":"brass tap","session":"tablet-test"}',
      { "Content-Type": "application/json", "X-Session": "tablet-test" },
    ]);
    fireEvent.change(typed, { target: { value: "   " } });
    fireEvent.submit($("#typeForm"));
    expect(vi.mocked(fetch)).toHaveBeenCalledOnce();
  });

  it("voice: errors on screen for typed requests; captions from other screens", async () => {
    const { $, socket, receive } = await renderPhone();
    act(() => socket().open());
    const ask = async (text: string) => {
      fireEvent.change($("#typed"), { target: { value: text } });
      fireEvent.submit($("#typeForm"));
      await act(() => new Promise((r) => setTimeout(r, 0)));
    };
    voiceAnswer = () => new Response(JSON.stringify({ error: "whisper_not_installed" }), { status: 503 });
    await ask("brass tap");
    expect($("#reply").textContent).toBe("Voice error: whisper_not_installed");
    voiceAnswer = () => new Response("{}", { status: 500 });
    await ask("brass tap");
    expect($("#reply").textContent).toBe("Voice error: 500");
    voiceAnswer = () => new Response("not json");
    await ask("brass tap");
    expect($("#reply").textContent).toBe("Couldn't reach the control server.");
    receive({ type: "voice", transcript: "", reply: "The Vox basin needs a wall tap." });
    expect([$("#heard").textContent, $("#reply").textContent]).toEqual(["", "The Vox basin needs a wall tap."]);
  });

  it("voice: the mic listens from the start; speech goes out as ambient audio, ignored chat shows nothing", async () => {
    const { $, mic } = await renderPhone();
    await vi.waitFor(() => expect($("#mic").textContent).toBe("Listening"));
    expect($("#mic").className).toBe("listening");
    voiceAnswer = () => new Response(JSON.stringify({ transcript: "nice room", ignored: true }));
    act(() => {
      mic.play(1000, 0.001);
      mic.play(600, 0.2);
      mic.play(1000, 0);
    });
    expect($("#mic").textContent).toBe("Listening · thinking…");
    await vi.waitFor(() => expect($("#mic").textContent).toBe("Listening"));
    const [, init] = vi.mocked(fetch).mock.lastCall!;
    expect(init?.headers).toEqual({ "Content-Type": "audio/wav", "X-Session": "tablet-test", "X-Listen": "ambient" });
    expect($("#reply").textContent).toBe("");
    // A tap anywhere wakes audio the browser suspended.
    mic.ctx.state = "suspended";
    fireEvent.pointerDown(document.body);
    expect(mic.ctx.resume).toHaveBeenCalled();
    document.dispatchEvent(new Event("visibilitychange"));
  });

  it("voice: a tap on the listening mic sends what is said next as direct", async () => {
    const { $, mic } = await renderPhone();
    await vi.waitFor(() => expect($("#mic").textContent).toBe("Listening"));
    fireEvent.click($("#mic"));
    await vi.waitFor(() => expect($("#mic").textContent).toBe("Go ahead, I'm listening"));
    voiceAnswer = () => new Response(JSON.stringify({ transcript: "brass", reply: "Done." }));
    act(() => {
      mic.play(1000, 0.001);
      mic.play(600, 0.2);
      mic.play(1000, 0);
    });
    await vi.waitFor(() => expect($("#reply").textContent).toBe("Done."));
    const [, init] = vi.mocked(fetch).mock.lastCall!;
    expect(init?.headers).toEqual({ "Content-Type": "audio/wav", "X-Session": "tablet-test", "X-Listen": "direct" });
  });

  it("session ended: the mic goes off, the reply stops, and the card offers a new session", async () => {
    const { socket, receive, $, mic, audio } = await renderPhone();
    act(() => socket().open());
    voiceAnswer = () => new Response(JSON.stringify({ transcript: "t", reply: "r", audio: "UklGRg==" }));
    fireEvent.change($("#typed"), { target: { value: "brass tap" } });
    fireEvent.submit($("#typeForm"));
    await vi.waitFor(() => expect(audio.play).toHaveBeenCalled());
    await vi.waitFor(() => expect($("#mic").className).toBe("listening"));
    const card = $("#ended");
    expect(card.hidden).toBe(true);
    receive({ type: "session-ended" });
    expect(card.hidden).toBe(false);
    expect(document.activeElement?.id).toBe("restart");
    expect(mic.tracks[0].stop).toHaveBeenCalled();
    expect(mic.ctx.close).toHaveBeenCalled();
    expect(audio.pause).toHaveBeenCalled();
    const reload = vi.fn();
    vi.stubGlobal("location", { ...location, reload });
    fireEvent.click(screen.getByRole("button", { name: "Start a new session" }));
    expect(reload).toHaveBeenCalled();
  });
});
