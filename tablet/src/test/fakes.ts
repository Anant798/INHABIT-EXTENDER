// Stand-ins for the network and the plain plan scripts, for the page tests. Nothing here talks to a real server:
// fetch answers only plan.json and /catalogue and fails the test for anything else.
import { vi } from "vitest";
import { Connection } from "../core/connection";
import type { ServerMessage } from "../core/messages";
import { RoomStore } from "../core/room-store";
import type { InhabitPlanScript, PlanController } from "../features/plan";

export class FakeSocket {
  readyState = 0; // CONNECTING
  bufferedAmount = 0;
  sent: unknown[] = [];
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;

  send(data: unknown): void {
    this.sent.push(typeof data === "string" ? JSON.parse(data) : data);
  }
  open(): void {
    this.readyState = 1;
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
