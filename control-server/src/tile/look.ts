// The custom wall tile, the pure rules: what a tile message turns on (the numbers not given take their defaults), and
// whether an upload is the picture it says it is. The schema (schema/tile/tile.schema.json) has already refused a
// number out of range.
import type { TileMessage } from "../generated/tile/tile";

/** What the Tile studio starts from, as the build checked live had it: a 600 mm square tile, no grout, a mid grey
 *  for when grout is added, a soft sheen, the picture's own colours. */
export const DEFAULT_LOOK = {
  w: 600,
  h: 600,
  grout: 0,
  groutColor: "#999999",
  roughness: 0.3,
  luster: 0,
  brightness: 1,
} as const;

/** The custom tile on the walls: its picture's version and every number. */
export interface TileLook {
  on: true;
  v: number;
  w: number;
  h: number;
  grout: number;
  groutColor: string;
  roughness: number;
  luster: number;
  brightness: number;
}

/** The tile a message turns on, with the picture `version` (from 1); each number not given takes its default. */
export function tileLook(msg: TileMessage, version: number): TileLook {
  return {
    on: true,
    v: version,
    w: msg.w ?? DEFAULT_LOOK.w,
    h: msg.h ?? DEFAULT_LOOK.h,
    grout: msg.grout ?? DEFAULT_LOOK.grout,
    groutColor: msg.groutColor ?? DEFAULT_LOOK.groutColor,
    roughness: msg.roughness ?? DEFAULT_LOOK.roughness,
    luster: msg.luster ?? DEFAULT_LOOK.luster,
    brightness: msg.brightness ?? DEFAULT_LOOK.brightness,
  };
}

/** The picture types an upload may say it is (its Content-Type, without parameters). */
export type PictureType = "image/png" | "image/jpeg";

/** The upload's declared type if it is one Unreal can show, else null. */
export function pictureType(contentType: string | undefined): PictureType | null {
  const type = (contentType ?? "").split(";")[0].trim();
  return type === "image/png" || type === "image/jpeg" ? type : null;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Whether the bytes are what they say: Unreal decodes them, and a wrong file there is only a log line. A PNG's
 *  8-byte signature, a JPEG's FF D8; under 100 bytes is no picture. */
export function isPicture(bytes: Uint8Array, type: PictureType): boolean {
  if (bytes.length < 100) return false;
  return type === "image/png" ? PNG.every((b, i) => bytes[i] === b) : bytes[0] === 0xff && bytes[1] === 0xd8;
}
