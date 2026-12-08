// The room's entry points: GET /state, and the set, undo and end-session messages, each checked against its
// schema in schema/room/ by the hub before the controller runs.
import type { Router } from "express";
import { createRouter, notFound } from "../core/http";
import type { WsHub } from "../core/ws-hub";
import type { EndSessionMessage } from "../generated/room/end-session";
import type { SetMessage } from "../generated/room/set";
import type { UndoMessage } from "../generated/room/undo";
import type { RoomController } from "./room.controller";

export function roomRouter(controller: RoomController, hub: WsHub): Router {
  hub.on<SetMessage>("set", controller.onSet, "room/set.schema.json");
  hub.on<UndoMessage>("undo", controller.onUndo, "room/undo.schema.json");
  hub.on<EndSessionMessage>("end-session", controller.onEndSession, "room/end-session.schema.json");

  const router = createRouter();
  router.head("/state", notFound); // GET only, as before Express (which would answer HEAD from the GET route)
  router.get("/state", controller.getState);
  return router;
}
