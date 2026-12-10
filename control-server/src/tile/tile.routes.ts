// The custom wall tile's entry points: POST and GET /tile-image, and the tile message (checked against
// schema/tile/tile.schema.json by the hub). The upload's type is checked first (a wrong one is refused before the body
// is read), then the body is read whole (10 MB at most). A new route, so errors are {"message", "code", "details"}
// (rules §5).
import type { RequestHandler, Router } from "express";
import { UnsupportedType, errorHandler, type ErrorBody } from "../core/errors";
import { createRouter, rawBody } from "../core/http";
import type { Logger } from "../core/logger";
import type { WsHub } from "../core/ws-hub";
import type { TileMessage } from "../generated/tile/tile";
import { pictureType } from "./look";
import type { TileController } from "./tile.controller";
import { TILE_IMAGE } from "./tile.service";

const pictureOnly: RequestHandler = (req, _res, next) => {
  if (!pictureType(req.headers["content-type"])) throw new UnsupportedType("Upload a PNG or JPEG picture of the tile.");
  next();
};

// rawBody's own 413 names the limit in bytes; a visitor gets a sentence, in the same {message, code, details} shape.
const TOO_LARGE = {
  message: "That picture is over 10 MB.",
  code: "PAYLOAD_TOO_LARGE",
  details: [],
} satisfies ErrorBody;

export function tileRouter(controller: TileController, hub: WsHub, log: Logger): Router {
  hub.on<TileMessage>("tile", controller.onTile, "tile/tile.schema.json");
  const router = createRouter();
  router.get(TILE_IMAGE, controller.image);
  router.post(TILE_IMAGE, pictureOnly, rawBody({ tooLarge: TOO_LARGE }), controller.upload);
  router.use(errorHandler(log, { what: "Tile picture upload failed" }));
  return router;
}
