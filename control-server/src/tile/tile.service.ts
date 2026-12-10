// The custom wall tile's session: the uploaded picture (kept in memory only, so nothing a visitor uploads stays on
// disk), how many pictures have come (each upload is a new version, so Unreal fetches it again), and the tile on the
// walls (null: the chosen catalogue tile). Not a design choice, so not undone; end-session turns it off and forgets the
// picture. An object, not module state, so one server can later hold one room per site (rules §4.1).
import type { TileMessage } from "../generated/tile/tile";
import { tileLook, type PictureType, type TileLook } from "./look";

/** Where Unreal and the phone fetch the picture. */
export const TILE_IMAGE = "/tile-image";

export interface Picture {
  data: Buffer;
  type: PictureType;
}

export class TileSession {
  private picture: Picture | null = null;
  private version = 0;
  private look: TileLook | null = null;

  /** A new picture (already checked); returns its version. The tile on the walls, if on, keeps its old version until
   *  the next tile message. */
  upload(data: Buffer, type: PictureType): number {
    this.picture = { data, type };
    this.version += 1;
    return this.version;
  }

  /** The picture, or null when none was uploaded (or end-session forgot it). */
  image(): Picture | null {
    return this.picture;
  }

  /** A tile message: on with the latest picture, or off. False (nothing changed) when it is on with no picture. */
  show(msg: TileMessage): boolean {
    if (!msg.on) {
      this.look = null;
      return true;
    }
    if (!this.picture) return false;
    this.look = tileLook(msg, this.version);
    return true;
  }

  /** The catalogue tile again (one was chosen or undone); true if the custom tile was on. */
  clear(): boolean {
    const was = this.look !== null;
    this.look = null;
    return was;
  }

  /** The end of a visitor's session: the catalogue tile, and the picture forgotten. Versions keep counting. */
  reset(): void {
    this.look = null;
    this.picture = null;
  }

  /** The tile message every screen gets: on with every number, or off. */
  message(): TileMessage {
    return { type: "tile", ...(this.look ?? { on: false }), image: TILE_IMAGE };
  }
}
