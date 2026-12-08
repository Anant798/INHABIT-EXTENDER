// What the server keeps and sends of a plan layout or a room size, the pure rule: the schemas in schema/layout/
// have already checked the ranges; this rounds to whole mm and drops what the screens don't need (extra fields,
// a zero turn, a null door).
import type { Layout } from "../generated/layout/layout";
import type { RoomSize } from "../generated/layout/room";

export function normaliseLayout(layout: Layout): Layout {
  const out: Layout = {};
  for (const [key, { dx, dy, r }] of Object.entries(layout)) {
    out[key] = r ? { dx: Math.round(dx), dy: Math.round(dy), r } : { dx: Math.round(dx), dy: Math.round(dy) };
  }
  return out;
}

export function normaliseRoom(room: RoomSize | null): RoomSize | null {
  if (room === null) return null;
  const out: RoomSize = { w: Math.round(room.w), d: Math.round(room.d), h: Math.round(room.h) };
  if (room.door) out.door = { wall: room.door.wall, at: Math.round(room.door.at) };
  return out;
}
