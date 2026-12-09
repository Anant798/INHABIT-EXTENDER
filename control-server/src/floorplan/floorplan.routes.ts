// The floor plan feature's entry point: POST /floorplan. The type is checked first (a wrong one is refused before
// the body is read), then the body is read whole (10 MB at most). Errors keep the replies the phone page read
// before the refactor ({"error": "A sentence."}, schema/floorplan/error.schema.json), answered by this router's
// own error handler.
import type { RequestHandler, Router } from "express";
import { UnsupportedType, errorHandler, oldReply } from "../core/errors";
import { createRouter, rawBody } from "../core/http";
import type { Logger } from "../core/logger";
import type { FloorplanController } from "./floorplan.controller";
import { planExtension } from "./plan-types";

const planType: RequestHandler = (req, _res, next) => {
  if (!planExtension(req.headers["content-type"])) {
    throw oldReply(new UnsupportedType("The upload isn't a PDF, PNG or JPEG."), {
      error: "Upload a PDF, PNG or JPEG floor plan.",
    });
  }
  next();
};

export function floorplanRouter(controller: FloorplanController, log: Logger): Router {
  const router = createRouter();
  router.post("/floorplan", planType, rawBody({ tooLarge: { error: "That file is over 10 MB." } }), controller.post);
  router.use(errorHandler(log, { what: "Floor plan upload failed", internal: { error: "internal" } }));
  return router;
}
