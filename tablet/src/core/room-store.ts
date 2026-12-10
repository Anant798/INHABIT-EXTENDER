// What a page knows about the room, kept from the server's messages (and a few local changes, made as the
// same messages): the choices, the plan's moves and room size, the view, the camera's angles, head tracking, the
// running water (shower, tap, a count of flushes), the shower head's angle, the custom wall tile and a count of ended
// sessions. reduce() is
// pure; RoomStore holds the current state for React.
import type { Choices, Layout, RoomSize, ServerMessage, TileMessage, ViewMode } from "./messages";

export interface RoomState {
  /** Whether the server's full state has arrived (until then the page knows no choices, not even the defaults). */
  synced: boolean;
  /** Category -> chosen option; unset = the scene's default (first option). */
  choices: Choices;
  /** Positions moved on the 2D plan (the 3D room follows them). */
  layout: Layout;
  /** The room's size from an uploaded floor plan; null: as built. */
  room: RoomSize | null;
  view: ViewMode;
  /** Counts every time the view is set, even to the mode it already had: the plan re-reads its geometry then. */
  viewSeq: number;
  camera: { yaw: number; pitch: number };
  /** seq counts every headtrack message: each one that says off stops this screen's camera. */
  headtrack: { on: boolean; error?: string; seq: number };
  /** The shower and the basin tap running. */
  water: boolean;
  tap: boolean;
  /** The shower head's angle, degrees from how it was placed (0, 0: straight). */
  angle: { pitch: number; yaw: number };
  /** The custom wall tile from the Tile studio, as the server last sent it (on false: the catalogue tile). */
  tile: TileMessage;
  /** Counts flushes: each one is heard once, on the TV page. */
  flushSeq: number;
  /** Counts session-ended messages; each shows the thank-you card. */
  endedSeq: number;
}

const TILE_OFF: TileMessage = { type: "tile", on: false };

export const INITIAL_STATE: RoomState = {
  synced: false,
  choices: {},
  layout: {},
  room: null,
  view: "3d",
  viewSeq: 0,
  camera: { yaw: 0, pitch: 0 },
  headtrack: { on: false, seq: 0 },
  water: false,
  tap: false,
  angle: { pitch: 0, yaw: 0 },
  tile: TILE_OFF,
  flushSeq: 0,
  endedSeq: 0,
};

export function reduce(s: RoomState, msg: ServerMessage): RoomState {
  switch (msg.type) {
    case "state":
      return {
        ...s,
        synced: true,
        choices: { ...s.choices, ...msg.state }, // merged, as the old page did
        layout: msg.layout ?? {},
        room: msg.room ?? null,
        view: msg.view ?? "3d",
        viewSeq: s.viewSeq + 1,
        camera: msg.camera ? { yaw: msg.camera.yaw, pitch: msg.camera.pitch } : s.camera,
        headtrack: { on: !!msg.headtrack, seq: s.headtrack.seq + 1 },
        water: !!msg.water, // a server from before the water sends neither: off
        tap: !!msg.tap,
        angle: msg.angle ? { pitch: msg.angle.pitch, yaw: msg.angle.yaw } : { pitch: 0, yaw: 0 }, // older server: straight
        tile: msg.tile ?? TILE_OFF, // a server from before the Tile studio sends none: the catalogue tile
      };
    case "camera":
      return { ...s, camera: { yaw: msg.yaw ?? s.camera.yaw, pitch: msg.pitch ?? s.camera.pitch } };
    case "view":
      return { ...s, view: msg.mode, viewSeq: s.viewSeq + 1 };
    case "set":
      return { ...s, choices: { ...s.choices, [msg.category]: msg.value } };
    case "layout":
      return { ...s, layout: msg.layout ?? {} };
    case "room":
      return { ...s, room: msg.room ?? null };
    case "headtrack":
      return { ...s, headtrack: { on: !!msg.on, error: msg.error, seq: s.headtrack.seq + 1 } };
    case "water":
      return { ...s, water: msg.on };
    case "tap":
      return { ...s, tap: msg.on };
    case "flush":
      return { ...s, flushSeq: s.flushSeq + 1 };
    case "angle":
      return { ...s, angle: { pitch: msg.pitch ?? s.angle.pitch, yaw: msg.yaw ?? s.angle.yaw } };
    case "tile":
      return { ...s, tile: msg };
    case "session-ended":
      return { ...s, endedSeq: s.endedSeq + 1 };
    case "voice":
      return s; // a caption: the phone's voice feature shows it, nothing in the room changes
  }
}

/** The current RoomState, for useSyncExternalStore. */
export class RoomStore {
  private state: RoomState = INITIAL_STATE;
  private readonly listeners = new Set<() => void>();

  getState = (): RoomState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  apply = (msg: ServerMessage): void => {
    this.state = reduce(this.state, msg);
    for (const listener of this.listeners) listener();
  };
}
