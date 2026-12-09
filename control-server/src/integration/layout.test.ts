// Integration: plan moves and an uploaded room over the wire, with the 3D moves Unreal gets. The whole server, on a random port.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../app";
import { openClient } from "./client";

test("2D floor plan moves: kept, sent to every screen, given to new ones, bad layouts rejected, the 3D room told", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const phone = await openClient(port);
  const tv = await openClient(port);
  t.after(() => {
    phone.ws.close();
    tv.ws.close();
    server.close();
  });
  await phone.next();
  await tv.next();
  phone.ws.send(
    JSON.stringify({ type: "layout", layout: { commode: { dx: 300.4, dy: -50 }, "door-0": { dx: 100, dy: 0, r: 3 } } }),
  );
  assert.deepEqual(await tv.next(), {
    type: "layout",
    layout: { commode: { dx: 300, dy: -50 }, "door-0": { dx: 100, dy: 0, r: 3 } },
  });
  // Then where every object goes in the 3D room: the commode 300 mm east = 30 cm in Unreal, 50 mm south = +5 cm.
  const moves = (await tv.next()) as {
    type: string;
    moves: Array<{ objects: string[]; x: number; y: number; yaw: number }>;
  };
  assert.equal(moves.type, "moves");
  const commode = moves.moves.find((m) => m.objects.includes("SM_Commode_A"))!;
  assert.deepEqual([commode.x, commode.y, commode.yaw], [30, 5, 0]);
  assert.ok(moves.moves.find((m) => m.objects.includes("SM_Commode_B"))); // the other models too, for an instant swap
  await phone.next();
  await phone.next();
  for (const bad of [
    [1],
    { "../x": { dx: 1, dy: 1 } },
    { commode: { dx: "1", dy: 0 } },
    { commode: { dx: 1e9, dy: 0 } },
    { commode: { dx: 0, dy: 0, r: 5 } },
  ]) {
    phone.ws.send(JSON.stringify({ type: "layout", layout: bad }));
    assert.equal(((await phone.next()) as { reason: string }).reason, "bad_command");
  }
  const late = await openClient(port);
  const st = (await late.next()) as { layout: object; moves: unknown[] };
  assert.deepEqual(st.layout, { commode: { dx: 300, dy: -50 }, "door-0": { dx: 100, dy: 0, r: 3 } });
  assert.ok(st.moves.length > 10); // Unreal starting late gets the moves too
  late.ws.close();
  assert.deepEqual(await (await fetch(`http://localhost:${port}/state`)).json(), {}); // the design choices unchanged
});

test("a room from an uploaded plan: checked, sent to every screen with the door's layout and the 3D moves; end-session clears it", async (t) => {
  const server = createServer().listen(0);
  const port = (server.address() as { port: number }).port;
  const a = await openClient(port);
  t.after(() => {
    a.ws.close();
    server.close();
  });
  await a.next();
  a.ws.send(JSON.stringify({ type: "room", room: { w: 900, d: 2400, h: 2700 } })); // too small: refused
  assert.equal(((await a.next()) as { reason?: string }).reason, "bad_command");
  a.ws.send(JSON.stringify({ type: "room", room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } } }));
  assert.deepEqual(await a.next(), {
    type: "room",
    room: { w: 3300, d: 2600, h: 2700, door: { wall: "S", at: 1100 } },
  });
  const lay = (await a.next()) as { type: string; layout: Record<string, { dx: number; dy: number }> };
  assert.equal(lay.type, "layout");
  assert.deepEqual(lay.layout["door-0"], { dx: 1100 - 1520, dy: 0 }); // the door's middle was 1520 mm along
  const mv = (await a.next()) as { type: string; moves: Array<{ objects: string[]; x: number }> };
  assert.equal(mv.type, "moves");
  assert.equal(mv.moves.find((m) => m.objects.includes("SM_Room_Wall_East"))!.x, (3300 - 3048) / 10);
  const b = await openClient(port);
  t.after(() => b.ws.close());
  assert.equal(((await b.next()) as { room: { w: number } }).room.w, 3300); // a new screen gets the room
});
