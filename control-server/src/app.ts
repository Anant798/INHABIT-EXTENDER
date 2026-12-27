// Builds the control server: the only place that constructs and wires things (rules §4.1). Express serves
// HTTP; the WebSocket hub shares its server and port. Every route and message belongs to a feature folder
// (overview §9.2); what no feature answers gets an empty 404.
import * as http from "http";
import * as os from "os";
import * as path from "path";
import { randomUUID } from "crypto";
import express from "express";
import { config } from "./core/config";
import { componentLogger } from "./core/logger";
import { errorHandler } from "./core/errors";
import { notFound } from "./core/http";
import { requestLog } from "./core/requests";
import { securityHeaders } from "./core/security";
import { createEventBus } from "./core/events";
import { createWsHub } from "./core/ws-hub";
import { CATALOGUE, MOCKUPS, OPTIONS, catalogueRouter, optionName } from "./catalogue";
import { FixturesSession, fixturesController, fixturesRoutes } from "./fixtures";
import { FloorplanService, floorplanController, floorplanRouter, planReader } from "./floorplan";
import { HeadTracker, headtrackController, headtrackRoutes, launchTracker } from "./headtrack";
import { appVersion, createHealthService, healthRouter } from "./health";
import { LayoutSession, layoutController, layoutRoutes, planFiles } from "./layout";
import { RoomSession, roomController, roomRouter, type RoomEvents } from "./room";
import { NOT_BUILT, PagesService, pagesController, pagesRouter } from "./pages";
import { SnapshotService, snapshotController, snapshotRoutes } from "./snapshot";
import { StreamUpstream, streamController, streamRoutes } from "./stream";
import { TileSession, tileController, tileRouter } from "./tile";
import { ViewSession, viewController, viewRoutes } from "./view";
import { VoiceService, speech, voiceController, voiceRouter } from "./voice";
import { openTemplateDatabase, templateService, templateRouter } from "./templates";

// The phone and TV pages, and their assets: the plan's code and geometry (layout/) come from there too, so the
// 2D plan and the 3D room agree. The pages are built by Vite into tablet/dist (npm run build in tablet/).
const TABLET = path.join(__dirname, "..", "..", "tablet");
const ASSETS = path.join(TABLET, "assets");
const TABLET_BUILD = path.join(TABLET, "dist");

export interface ServerOptions {
  /** Where the built pages are; tests pass a stand-in so they don't need the tablet built. */
  pagesBuild?: string;
}

export function createServer(options: ServerOptions = {}): http.Server {
  const hub = createWsHub();
  const app = express();
  // Replies stay as they were before Express: no X-Powered-By, no ETags, paths matched exactly.
  app.disable("x-powered-by");
  app.set("etag", false);
  app.set("strict routing", true);
  app.set("case sensitive routing", true);

  // Every request gets an id (X-Request-Id) and one log line; health checks aren't logged.
  const httpLog = componentLogger("http");
  app.use(requestLog(httpLog));
  app.use(securityHeaders()); // not on /stream/: Pixel Streaming's replies pass through as they are

  app.use(healthRouter(createHealthService({ version: appVersion(), now: Date.now })));
  app.use(catalogueRouter(CATALOGUE, MOCKUPS));
  const templateDb = openTemplateDatabase(config.dataDir);
  app.use(templateRouter(templateService(templateDb.db, templateDb.showroomId, CATALOGUE), config.templateWriteCidrs,config.customerSyncUrl,config.customerSyncDeviceToken));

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
    new HeadTracker(launchTracker(config.python, config.toolsDir), hub.broadcast, headtrackLog),
    hub,
  );
  headtrackRoutes(headtrack, hub);
  const fixtures = fixturesController(new FixturesSession(), hub);
  fixturesRoutes(fixtures, hub);
  // The custom wall tile: its picture (POST and GET /tile-image) and the tile message.
  const tile = tileController(new TileSession(), hub);
  app.use(tileRouter(tile, hub, componentLogger("tile")));
  const floorplanLog = componentLogger("floorplan");
  const floorplan = floorplanController(
    new FloorplanService(planReader(config.python, config.toolsDir), os.tmpdir(), randomUUID),
  );
  app.use(floorplanRouter(floorplan, floorplanLog));

  // Listeners run in this order, and so do their messages: on end-session voice forgets its questions (it sends
  // nothing), then headtrack, the shower head's angle, water and tap, the custom tile, camera and view, then layout,
  // room and moves; session-ended comes last (room/). A catalogue wall tile chosen or undone clears the custom tile.
  roomEvents.on("session-ended", voice.onSessionEnded);
  roomEvents.on("session-ended", headtrack.onSessionEnded);
  roomEvents.on("session-ended", fixtures.onSessionEnded);
  roomEvents.on("session-ended", tile.onSessionEnded);
  roomEvents.on("session-ended", view.onSessionEnded);
  roomEvents.on("session-ended", layout.onSessionEnded);
  roomEvents.on("changed", layout.onChanged);
  roomEvents.on("changed", tile.onChanged);

  // A screen that connects gets the whole state once, from each feature's part.
  const snapshot = new SnapshotService({
    choices: room.choices,
    view: view.state,
    layout: layout.state,
    headtrack: headtrack.state,
    fixtures: fixtures.state,
    tile: tile.state,
  });
  snapshotRoutes(snapshotController(snapshot, hub), hub);

  // The pages, and the room's picture (Pixel Streaming's player page and signalling) passed through.
  const built = options.pagesBuild ?? TABLET_BUILD;
  const pages = new PagesService({ built, assets: ASSETS });
  if (!pages.built()) componentLogger("pages").error({ dir: built }, NOT_BUILT);
  app.use(pagesRouter(pagesController(pages)));
  app.use(streamRoutes(streamController(new StreamUpstream(config.streamPort)), hub));
  app.use(notFound);
  app.use(errorHandler(httpLog));

  const server = http.createServer(app);
  hub.attach(server);
  return server;
}
