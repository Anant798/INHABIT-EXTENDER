// Builds the control server: the only place that constructs and wires things (rules §4.1). Express serves
// HTTP; the WebSocket hub shares its server and port. Migrated features are mounted first; everything not yet
// migrated still goes to the old handler in server.ts, mounted behind them (the strangler pattern).
import * as http from "http";
import express from "express";
import { componentLogger } from "./core/logger";
import { errorHandler } from "./core/errors";
import { notFound } from "./core/http";
import { createEventBus } from "./core/events";
import { createWsHub } from "./core/ws-hub";
import { CATALOGUE, OPTIONS, catalogueRouter, optionName } from "./catalogue";
import { appVersion, createHealthService, healthRouter } from "./health";
import { RoomSession, roomController, roomRouter, type RoomEvents } from "./room";
import { createLegacy, proxyStreamSocket } from "./server";

export function createServer(): http.Server {
  const hub = createWsHub();
  const app = express();
  // Replies stay as they were before Express: no X-Powered-By, no ETags, paths matched exactly.
  app.disable("x-powered-by");
  app.set("etag", false);
  app.set("strict routing", true);
  app.set("case sensitive routing", true);

  app.use(healthRouter(createHealthService({ version: appVersion(), now: Date.now })));
  app.use(catalogueRouter(CATALOGUE));

  const roomEvents = createEventBus<RoomEvents>();
  const room = roomController(new RoomSession({ options: OPTIONS, name: optionName }), hub, roomEvents);
  app.use(roomRouter(room, hub));

  app.use(createLegacy(hub, room, roomEvents)); // until it is empty (phase 8); listens to the room's events
  app.use(notFound);
  app.use(errorHandler(componentLogger("http")));

  const server = http.createServer(app);
  hub.upgrade("/stream-ws", proxyStreamSocket); // the room's picture: Pixel Streaming's signalling
  hub.attach(server);
  return server;
}
