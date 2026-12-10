// Generated from schema/tile/tile.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * Both ways. A custom wall tile from the phone's Tile studio: a picture of one tile (uploaded first with POST /tile-image) repeated across every wall at its real size, with grout and a finish. From a client: on true with any of the numbers (a number not given takes its default: 600 x 600 mm, no grout, #999999, roughness 0.3, luster 0, brightness 1), refused (bad_command) while no picture is uploaded; or on false for the catalogue tile again. From the server, to every client (after every tile message; on false after a catalogue wall tile is chosen or undone while the custom tile is on, and after end-session, which also forgets the picture): on false, or on true with every number and v, the picture's version. image is always /tile-image, where Unreal fetches the picture (with ?v=). Not a design choice, so not undone. Extra fields from a client are ignored.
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
