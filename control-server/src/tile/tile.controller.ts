// Runs the custom wall tile: the picture's upload and download, the tile message, and the room's events. Every change
// goes to every screen as a tile message.
import type { Request, Response } from "express";
import type { WebSocket } from "ws";
import { MessageRefused, UnsupportedType } from "../core/errors";
import { sendJson } from "../core/http";
import type { WsHub } from "../core/ws-hub";
import type { Category } from "../catalogue";
import type { TileMessage } from "../generated/tile/tile";
import type { TileUpload } from "../generated/tile/upload";
import { isPicture, pictureType } from "./look";
import type { TileSession } from "./tile.service";

export type TileController = ReturnType<typeof tileController>;

export function tileController(session: TileSession, hub: Pick<WsHub, "broadcast">) {
  const tell = () => hub.broadcast(session.message());

  return {
    /** The tile's part of the state a screen gets when it connects. */
    state: (): { tile: TileMessage } => ({ tile: session.message() }),

    // POST /tile-image: the route has checked the declared type and read the body (a Buffer, 10 MB at most).
    upload: (req: Request, res: Response): void => {
      const type = pictureType(req.headers["content-type"])!;
      if (!isPicture(req.body as Buffer, type)) throw new UnsupportedType("That file isn't a PNG or JPEG picture.");
      sendJson(res, 200, { v: session.upload(req.body as Buffer, type) } satisfies TileUpload);
    },

    // GET /tile-image (any ?v=): the picture as it came, never cached (a new one has the same address); 404 without.
    image: (_req: Request, res: Response): void => {
      const picture = session.image();
      if (!picture) return void res.writeHead(404).end();
      res.writeHead(200, {
        "Content-Type": picture.type,
        "Content-Length": picture.data.length,
        "Cache-Control": "no-store",
      });
      res.end(picture.data);
    },

    // The tile message, already checked against its schema by the hub.
    onTile: (_ws: WebSocket, msg: TileMessage): void => {
      if (!session.show(msg)) throw new MessageRefused("bad_command"); // on, with no picture uploaded
      tell();
    },

    // Room events. A catalogue wall tile chosen or undone replaces the custom one (told only if it was on).
    onChanged: ({ categories }: { categories: Category[] }): void => {
      if (categories.includes("walltile") && session.clear()) tell();
    },
    onSessionEnded: (): void => {
      session.reset();
      tell();
    },
  };
}
