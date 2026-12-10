// Generated from schema/snapshot/state.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * From the server, to one client, once, right after it connects: everything it needs to show the room as it is now. Apply all of it. Put together from the room's choices, the view's camera and mode, the layout's plan moves, room size and 3D moves, whether head tracking is on, whether the shower and the basin tap are running, the shower head's angle, and the custom wall tile.
 */
export interface StateMessage {
  type: "state";
  state: Choices;
  camera: StateCamera;
  /**
   * What the TV page shows, as the view message's mode.
   */
  view: "3d" | "plan";
  layout: Layout;
  /**
   * The uploaded room's size, or null for the room as built.
   */
  room: null | RoomSize;
  /**
   * Whether head tracking is on.
   */
  headtrack: boolean;
  /**
   * Whether the shower is running, as the water message's on.
   */
  water: boolean;
  /**
   * Whether the basin tap is running, as the tap message's on.
   */
  tap: boolean;
  angle: StateAngle;
  tile: TileMessage;
  /**
   * Only when something is moved or the room is resized: where every object stands in the 3D room, as the moves message.
   */
  moves?: UnrealMove[];
}
/**
 * The visitor's choices: the GET /state reply, and the "state" field of the state message sent on connect. One option value per item chosen so far; an item never chosen (or undone back to never chosen) is absent and shows its first catalogue option.
 */
export interface Choices {
  tap?: string;
  commode?: string;
  washbasin?: string;
  showerhead?: string;
  walltile?: string;
  lighting?: string;
  tapfinish?: string;
  showerheadfinish?: string;
  commodefinish?: string;
  commodelidfinish?: string;
  washbasinfinish?: string;
  screenfinish?: string;
}
/**
 * The look-around angles, as the last camera message sent them.
 */
export interface StateCamera {
  yaw: number;
  pitch: number;
}
/**
 * Keyed by category or plan item id (doors door-0, door-1; camera moves the 3D view's spot). At most 40 keys of 1-32 letters, digits, _ or -.
 */
export interface Layout {
  [k: string]: PlanOffset;
}
/**
 * How far one thing moved on the plan (mm, x east, y north), and its turn.
 */
export interface PlanOffset {
  dx: number;
  dy: number;
  /**
   * Quarter turns clockwise (a door: its swing). Absent = 0.
   */
  r?: 0 | 1 | 2 | 3;
}
/**
 * Inside width and depth and ceiling height, mm, within what the 3D room can be stretched to.
 */
export interface RoomSize {
  w: number;
  d: number;
  h: number;
  /**
   * Where the door is; absent or null: where it was built.
   */
  door?: null | RoomDoor;
}
export interface RoomDoor {
  wall: "S" | "N" | "W" | "E";
  /**
   * The door's middle, mm from the wall's west / south end.
   */
  at: number;
}
/**
 * The shower head's angle, as the last angle message sent it (0, 0: straight).
 */
export interface StateAngle {
  pitch: number;
  yaw: number;
}
/**
 * The custom wall tile, as the last tile message sent it (on false: the catalogue tile).
 */
export interface TileMessage {
  type: "tile";
  /**
   * true: the custom tile on every wall; false: the chosen catalogue tile.
   */
  on: boolean;
  /**
   * From the server, when on: the picture's version (each upload is a new one, so Unreal fetches it again).
   */
  v?: number;
  /**
   * One tile's width, mm.
   */
  w?: number;
  /**
   * One tile's height, mm.
   */
  h?: number;
  /**
   * Grout width, mm; 0: none.
   */
  grout?: number;
  /**
   * Grout colour, #rrggbb (sRGB).
   */
  groutColor?: string;
  /**
   * 0 glossy to 1 matte.
   */
  roughness?: number;
  /**
   * Metallic sheen, 0 to 1.
   */
  luster?: number;
  /**
   * Multiplies the picture's colour.
   */
  brightness?: number;
  /**
   * From the server: where the picture is, /tile-image.
   */
  image?: string;
}
export interface UnrealMove {
  /**
   * Unreal actor names (_ for . in the plan's names).
   */
  objects: string[];
  /**
   * cm, Unreal axes.
   */
  x: number;
  /**
   * cm, Unreal axes (the plan's y flipped).
   */
  y: number;
  /**
   * Degrees about the vertical; a quarter turn clockwise on the plan is +90.
   */
  yaw: number;
  /**
   * Stretch along.
   */
  sx: number;
  /**
   * Stretch across; negative = mirrored (a door hinged on its other side).
   */
  sy: number;
  /**
   * cm up; wall blocks only.
   */
  z?: number;
  /**
   * Stretch in height; wall blocks only.
   */
  sz?: number;
}
