// Builds the control server: the only place that constructs and wires things (rules §4.1). Express serves
// HTTP; the WebSocket hub shares its server and port. Migrated features are mounted first; everything not yet
// migrated still goes to the old handler in server.ts, mounted behind them (the strangler pattern).
import * as http from "http";
import * as os from "os";
import * as path from "path";
import { randomUUID } from "crypto";
import express from "express";
import { config } from "./core/config";
import { componentLogger } from "./core/logger";
import { errorHandler } from "./core/errors";
import { notFound } from "./core/http";
import { createEventBus } from "./core/events";
import { createWsHub } from "./core/ws-hub";
import { CATALOGUE, OPTIONS, catalogueRouter, optionName } from "./catalogue";
import { FloorplanService, floorplanController, floorplanRouter, planReader } from "./floorplan";
import { HeadTracker, headtrackController, headtrackRoutes, launchTracker } from "./headtrack";
import { appVersion, createHealthService, healthRouter } from "./health";
import { LayoutSession, layoutController, layoutRoutes, planFiles } from "./layout";
import { RoomSession, roomController, roomRouter, type RoomEvents } from "./room";
import { createLegacy, proxyStreamSocket } from "./server";
import { ViewSession, viewController, viewRoutes } from "./view";
import { VoiceService, speech, voiceController, voiceRouter } from "./voice";

// The pages' assets: the plan's code and geometry (layout/) come from here, so the 2D plan and the 3D room agree.
const ASSETS = path.join(__dirname, "..", "..", "tablet", "assets");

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

  const view = viewController(new ViewSession(), hub);
  viewRoutes(view, hub);
  const layout = layoutController(new LayoutSession(planFiles(ASSETS), componentLogger("layout")), room, hub);
  layoutRoutes(layout, hub);

  const voiceLog = componentLogger("voice");
  const voice = voiceController(new VoiceService(room, speech, Date.now, voiceLog), hub);
  app.use(voiceRouter(voice, voiceLog));

  // Head tracking and the floor plan reader: Python tools (tools/headtrack/, tools/floorplan/).
  const headtrackLog = componentLogger("headtrack");
  const headtrack = headtrackController(
    new HeadTracker(launchTracker(config.python, config.toolsDir), hub.broadcast, headtrackLog), hub);
  headtrackRoutes(headtrack, hub);
  const floorplanLog = componentLogger("floorplan");
  const floorplan = floorplanController(new FloorplanService(planReader(config.python, config.toolsDir), os.tmpdir(), randomUUID));
  app.use(floorplanRouter(floorplan, floorplanLog));

  // Listeners run in this order, and so do their messages: on end-session voice forgets its questions (it sends
  // nothing), then headtrack, camera and view, then layout, room and moves; session-ended comes last (room/).
  roomEvents.on("session-ended", voice.onSessionEnded);
  roomEvents.on("session-ended", headtrack.onSessionEnded);
  roomEvents.on("session-ended", view.onSessionEnded);
  roomEvents.on("session-ended", layout.onSessionEnded);
  roomEvents.on("changed", layout.onChanged);
  // The old handler, until it is empty (phase 8).
  app.use(createLegacy(hub, room, view, layout, headtrack));
  app.use(notFound);
  app.use(errorHandler(componentLogger("http")));

  const server = http.createServer(app);
  hub.upgrade("/stream-ws", proxyStreamSocket); // the room's picture: Pixel Streaming's signalling
  hub.attach(server);
  return server;
}
