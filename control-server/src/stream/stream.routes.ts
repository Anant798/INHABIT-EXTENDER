// The stream pass-through's entry points: GET /stream/... (the player page and its files) and WebSocket upgrades
// under /stream-ws (signalling), taken from the hub before it sees them. GET only, as before Express. Nothing is
// validated: the bytes are the stream server's business.
import type { Router } from "express";
import { createRouter, notFound } from "../core/http";
import type { WsHub } from "../core/ws-hub";
import type { StreamController } from "./stream.controller";

const STREAM = /^\/stream\//;

export function streamRoutes(controller: StreamController, hub: WsHub): Router {
  hub.upgrade("/stream-ws", controller.onUpgrade);
  const router = createRouter();
  router.head(STREAM, notFound);
  router.get(STREAM, controller.get);
  return router;
}
