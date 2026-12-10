// The snapshot on its own: a hub on a real server (random port) with stand-in parts. The whole server's state
// message is tested from the outside in src/integration/view.test.ts and layout.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import * as http from "http";
import type { AddressInfo } from "net";
import WebSocket from "ws";
import { createWsHub } from "../core/ws-hub";
import { snapshotController } from "./snapshot.controller";
import { snapshotRoutes } from "./snapshot.routes";
import { SnapshotService } from "./snapshot.service";

test("snapshot: each screen that connects gets the state as it is then, first", async (t) => {
  const hub = createWsHub();
  let tap = "A";
  snapshotRoutes(
    snapshotController(
      new SnapshotService({
        choices: () => ({ tap }),
        view: () => ({ camera: { yaw: 0, pitch: 0 }, view: "3d" }),
        layout: () => ({ layout: {}, room: null }),
        headtrack: () => ({ headtrack: false }),
        fixtures: () => ({ water: false, tap: false, angle: { pitch: 0, yaw: 0 } }),
        tile: () => ({ tile: { type: "tile", on: false, image: "/tile-image" } }),
      }),
      hub,
    ),
    hub,
  );
  const server = http.createServer();
  hub.attach(server);
  server.listen(0);
  await new Promise((r) => server.once("listening", r));
  const url = `ws://localhost:${(server.address() as AddressInfo).port}`;
  const connect = () => {
    const ws = new WebSocket(url);
    t.after(() => ws.close());
    return new Promise<unknown>((r) => ws.once("message", (m) => r(JSON.parse(m.toString()))));
  };
  t.after(() => server.close());

  const expected = (value: string) => ({
    type: "state",
    state: { tap: value },
    camera: { yaw: 0, pitch: 0 },
    view: "3d",
    layout: {},
    room: null,
    headtrack: false,
    water: false,
    tap: false,
    angle: { pitch: 0, yaw: 0 },
    tile: { type: "tile", on: false, image: "/tile-image" },
  });
  assert.deepEqual(await connect(), expected("A"));
  tap = "B";
  assert.deepEqual(await connect(), expected("B"));
});
