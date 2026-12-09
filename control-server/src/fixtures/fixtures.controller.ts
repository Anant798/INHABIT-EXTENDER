// Runs the fixtures' messages: changes the session and tells every screen. On the room's session-ended it straightens
// the shower head and turns the shower and the tap off, and tells the screens (angle, water, then tap).
import type { WebSocket } from "ws";
import type { WsHub } from "../core/ws-hub";
import type { AngleMessage } from "../generated/fixtures/angle";
import type { FlushMessage } from "../generated/fixtures/flush";
import type { TapMessage } from "../generated/fixtures/tap";
import type { WaterMessage } from "../generated/fixtures/water";
import type { FixturesSession, Running } from "./fixtures.service";

export type FixturesController = ReturnType<typeof fixturesController>;

export function fixturesController(session: FixturesSession, hub: Pick<WsHub, "broadcast">) {
  const tellWater = () => hub.broadcast({ type: "water", on: session.running().water } satisfies WaterMessage);
  const tellTap = () => hub.broadcast({ type: "tap", on: session.running().tap } satisfies TapMessage);
  const tellAngle = () => hub.broadcast({ type: "angle", ...session.running().angle } satisfies AngleMessage);

  return {
    /** The fixtures' part of the state a screen gets when it connects. */
    state: (): Running => session.running(),

    // Messages, already checked against their schemas by the hub.
    onWater: (_ws: WebSocket, msg: WaterMessage): void => {
      session.water(msg.on);
      tellWater();
    },
    onTap: (_ws: WebSocket, msg: TapMessage): void => {
      session.tap(msg.on);
      tellTap();
    },
    /** Both angles go to every screen, as kept by the rule. */
    onAngle: (_ws: WebSocket, msg: AngleMessage): void => {
      session.aim({ pitch: msg.pitch, yaw: msg.yaw });
      tellAngle();
    },
    /** Passed on to every screen as it came (without any extra fields): the TV page plays the sound. */
    onFlush: (_ws: WebSocket, _msg: FlushMessage): void => {
      hub.broadcast({ type: "flush" } satisfies FlushMessage);
    },

    // Room event: the visitor's session ended.
    onSessionEnded: (): void => {
      session.reset();
      tellAngle();
      tellWater();
      tellTap();
    },
  };
}
