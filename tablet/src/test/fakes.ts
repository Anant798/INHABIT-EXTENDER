// Stand-ins for the network, the plain plan scripts, the microphone and the 3D viewer, for the page tests. Nothing
// here talks to a real server: fetch answers only plan.json and /catalogue and fails the test for anything else.
import { vi } from "vitest";
import { Connection } from "../core/connection";
import type { Catalogue, LightingSchedule, Mockups, ServerMessage } from "../core/messages";
import { RoomStore } from "../core/room-store";
import type { InhabitPlanScript, PlanController } from "../features/plan";

export class FakeSocket {
  readyState = 0; // CONNECTING
  bufferedAmount = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;

  send(data: unknown): void {
    this.sent.push(typeof data === "string" ? JSON.parse(data) : data);
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(msg: ServerMessage | string): void {
    this.onmessage?.({ data: typeof msg === "string" ? msg : JSON.stringify(msg) });
  }
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

/** A connection over fake sockets; `later` holds the reconnect timers, run them to reconnect. */
export function fakeConnection() {
  const sockets: FakeSocket[] = [];
  const later: Array<() => void> = [];
  const connection = new Connection({
    url: "ws://room.test",
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    },
    setTimeout: (fn) => later.push(fn),
  });
  return { connection, sockets, later, socket: () => sockets[sockets.length - 1] };
}

/** A connection, open, feeding a store, as the page's entry wires them. */
export function openCore() {
  const fake = fakeConnection();
  const store = new RoomStore();
  fake.connection.subscribe(store.apply);
  fake.connection.start();
  fake.socket().open();
  return { ...fake, store };
}

export const PLAN_JSON = { walls: [] };
export const CATALOGUE = { tap: { label: "Tap", options: [{ value: "A", name: "Tap A" }] } };

export function stubFetch() {
  const fetch = vi.fn((url: string) => {
    if (url.startsWith("/assets/plan.json?")) return Promise.resolve(new Response(JSON.stringify(PLAN_JSON)));
    if (url === "/catalogue") return Promise.resolve(new Response(JSON.stringify(CATALOGUE)));
    throw new Error(`unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

export function stubPlanScript() {
  const controller: { [K in keyof PlanController]: ReturnType<typeof vi.fn> } = {
    reset: vi.fn(),
    deselect: vi.fn(),
    rotate: vi.fn(),
    selected: vi.fn(() => "tap"),
    nudge: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
  };
  let send: ((layout: Record<string, { dx: number; dy: number }>) => void) | null = null;
  const plan = {
    render: vi.fn<InhabitPlanScript["render"]>(),
    interact: vi.fn((_svg: SVGSVGElement, opts: { send: typeof send }) => {
      send = opts.send;
      return controller;
    }),
    look: vi.fn(),
    resize: vi.fn((p: unknown, room: unknown) => ({ p, room })),
  };
  window.InhabitPlan = plan as unknown as InhabitPlanScript;
  return { plan, controller, drag: (layout: Record<string, { dx: number; dy: number }>) => send?.(layout) };
}

/** A small catalogue of the real shape (every item, a few options each), for the phone's tests. */
export function catalogueFixture(): Catalogue {
  const fitting = (key: string, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const value = "ABCD"[i];
      return {
        value,
        name: `${key} ${value} name`,
        label: `${key} ${value} label`,
        brand: "Kohler",
        model: `K-${i + 1}`,
        mount: i === 1 ? "wall" : "deck",
        image: `/assets/thumb-${key}-${value}.png`,
      };
    }) as Catalogue["tap"];
  const finishes = (): Catalogue["tapfinish"] => [
    { value: "Chrome", name: "Polished Chrome", label: "Polished Chrome", code: "CP", swatch: "#ccc" },
    { value: "Brass", name: "Vibrant Brass", label: "Vibrant Brass", code: "2MB", swatch: "#b08d57" },
  ];
  return {
    tap: fitting("tap", 3),
    // Commode C has a lid coloured apart from its base, as commodes D and E do in the real catalogue.
    commode: [
      ...fitting("commode", 2),
      { ...fitting("commode", 3)[2], mount: "Wall-hung, lid and base coloured apart" },
    ] as Catalogue["commode"],
    washbasin: fitting("washbasin", 2),
    showerhead: fitting("showerhead", 2),
    walltile: [
      { value: "Grey", name: "Grey stone" },
      { value: "Beige", name: "Beige stone" },
    ],
    lighting: [
      { value: "Daylight", name: "Daylight", swatch: "#fff", hex: "#FFFCF8" },
      { value: "Evening", name: "Evening", label: "Warm evening", swatch: "#fa0", hex: "#FFDDB8" },
    ],
    tapfinish: finishes(),
    showerheadfinish: finishes(),
    commodefinish: finishes(),
    commodelidfinish: [
      { value: "White", name: "White", label: "White", code: "-0", swatch: "#fff" },
      { value: "Black", name: "Black", label: "Black Black", code: "-7", swatch: "#000" },
    ],
    washbasinfinish: finishes(),
    screenfinish: finishes(),
  };
}

/** Two ready-made designs (GET /mockups) in the fixture catalogue's options. */
export function mockupsFixture(): Mockups {
  return [
    { name: "Warm Brass", choices: { lighting: "Evening", tap: "B", tapfinish: "Brass", walltile: "Beige" } },
    { name: "Plain", choices: { tap: "A", walltile: "Grey" } },
  ];
}

/** A lighting schedule (tablet/assets/lighting.json) for the fixture's two moods. */
export function lightingFixture(): LightingSchedule {
  const row = (light: string, qty: number, each: number) => ({
    light,
    qty,
    lumens_each: each,
    lumens_total: qty * each,
  });
  return {
    note: "Design values: 8 lm per scene unit; room lux = lumens x 0.5 / 7.43 m2 floor.",
    moods: {
      Daylight: {
        hex: "#FFFCF8",
        lumens: 4033,
        lux: 271,
        lights: [row("Downlights", 6, 192), row("Daylight panel", 1, 400)],
      },
      Evening: {
        hex: "#FFDDB8",
        lumens: 3113,
        lux: 209,
        lights: [row("Downlights", 6, 120), row("Daylight panel", 1, 0)],
      },
    },
  };
}

/** A stand-in microphone for the voice feature: an audio context whose frames the test plays in. */
export function fakeMic({ allowed = true, running = true } = {}) {
  let process: ((e: { inputBuffer: { getChannelData(): Float32Array } }) => void) | null = null;
  const tracks = [{ stop: vi.fn() }];
  const ctx = {
    state: running ? "running" : "suspended",
    sampleRate: 16000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    createMediaStreamSource: () => ({ connect: () => {} }),
    createScriptProcessor: () => {
      const node = {
        connect: () => {},
        set onaudioprocess(fn: typeof process) {
          process = fn;
        },
      };
      return node;
    },
  };
  let clock = 0;
  const deps = {
    getUserMedia: vi.fn(() =>
      allowed
        ? Promise.resolve({ getTracks: () => tracks } as unknown as MediaStream)
        : Promise.reject(new Error("no")),
    ),
    createContext: () => ctx as unknown as AudioContext,
    now: () => clock,
    wakeLock: undefined,
  };
  /** Plays `ms` of sound at `level` (0 silence, 0.2 speech) in 2048-sample frames, the clock moving with it. */
  const play = (ms: number, level: number) => {
    const frameMs = (2048 / ctx.sampleRate) * 1000;
    for (let t = 0; t < ms; t += frameMs) {
      clock += frameMs;
      process?.({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(level) } });
    }
  };
  return { deps, ctx, tracks, play, advance: (ms: number) => (clock += ms) };
}

/** A stand-in for /assets/model3d.js: records what is shown. */
export function fakeModelScript() {
  const shown: Array<{ url: string; finish: string; opts: unknown; view: Record<string, ReturnType<typeof vi.fn>> }> =
    [];
  const script = {
    show: vi.fn((_el: HTMLElement, url: string, finish: string, opts: unknown) => {
      const view = { finish: vi.fn(), turn: vi.fn(), dispose: vi.fn() };
      shown.push({ url, finish, opts, view });
      return { ...view, ready: Promise.resolve() };
    }),
  };
  return { script, shown, load: () => Promise.resolve(script) };
}
