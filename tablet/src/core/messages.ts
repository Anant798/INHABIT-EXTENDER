// The messages the pages exchange with the control server, typed from schema/ (the generated types in
// control-server/src/generated/; never written twice, rules §4.2). Docs: docs/architecture/command-protocol.md.
import type { StateMessage } from "@schema/snapshot/state";
import type { CameraMessage } from "@schema/view/camera";
import type { ViewMessage } from "@schema/view/view";
import type { SetMessage } from "@schema/room/set";
import type { EndSessionMessage } from "@schema/room/end-session";
import type { SessionEndedMessage } from "@schema/room/session-ended";
import type { LayoutMessage } from "@schema/layout/layout";
import type { RoomMessage } from "@schema/layout/room";
import type { HeadtrackMessage } from "@schema/headtrack/headtrack";
import type { VoiceMessage } from "@schema/voice/voice";
import type { WaterMessage } from "@schema/fixtures/water";
import type { TapMessage } from "@schema/fixtures/tap";
import type { FlushMessage } from "@schema/fixtures/flush";
import type { AngleMessage } from "@schema/fixtures/angle";
import type { TileMessage } from "@schema/tile/tile";

export type { Choices, Layout, RoomSize } from "@schema/snapshot/state";
export type { Catalogue, CatalogueOption } from "@schema/catalogue/catalogue";
export type { LightingSchedule } from "@schema/catalogue/lighting";
export type { Mockup, Mockups } from "@schema/catalogue/mockups";
export type { TileMessage } from "@schema/tile/tile";
export type { TileUpload } from "@schema/tile/upload";
export type { ErrorBody } from "@schema/common/error";
export type { VoiceReply } from "@schema/voice/reply";
export type { VoiceError } from "@schema/voice/error";
export type ViewMode = ViewMessage["mode"];

/** What the pages read from the server; anything else that arrives is ignored. */
export type ServerMessage =
  | StateMessage
  | CameraMessage
  | ViewMessage
  | SetMessage
  | LayoutMessage
  | RoomMessage
  | HeadtrackMessage
  | VoiceMessage
  | WaterMessage
  | TapMessage
  | FlushMessage
  | AngleMessage
  | TileMessage
  | SessionEndedMessage;

/** What the pages send. */
export type ClientMessage =
  | SetMessage
  | { type: "camera"; yaw: number; pitch: number }
  | ViewMessage
  | LayoutMessage
  | RoomMessage
  | { type: "headtrack"; on: boolean }
  | WaterMessage
  | TapMessage
  | FlushMessage
  | { type: "angle"; pitch: number; yaw: number }
  | TileMessage
  | EndSessionMessage;

const TYPES: ReadonlySet<string> = new Set<ServerMessage["type"]>([
  "state",
  "camera",
  "view",
  "set",
  "layout",
  "room",
  "headtrack",
  "voice",
  "water",
  "tap",
  "flush",
  "angle",
  "tile",
  "session-ended",
]);

/** A message from the server's text frame, or null for one the page doesn't read (or that isn't JSON). The server
 * checks what it sends against schema/, so the shape isn't checked again here. */
export function parseServerMessage(text: string): ServerMessage | null {
  let msg: unknown;
  try {
    msg = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof msg !== "object" || msg === null) return null;
  const type = (msg as { type?: unknown }).type;
  return typeof type === "string" && TYPES.has(type) ? (msg as ServerMessage) : null;
}
