// The fixtures' entry points: the water, tap, flush and angle messages, each checked against its schema in
// schema/fixtures/ by the hub before the controller runs. No HTTP routes.
import type { WsHub } from "../core/ws-hub";
import type { AngleMessage } from "../generated/fixtures/angle";
import type { FlushMessage } from "../generated/fixtures/flush";
import type { TapMessage } from "../generated/fixtures/tap";
import type { WaterMessage } from "../generated/fixtures/water";
import type { FixturesController } from "./fixtures.controller";

export function fixturesRoutes(controller: FixturesController, hub: WsHub): void {
  hub.on<WaterMessage>("water", controller.onWater, "fixtures/water.schema.json");
  hub.on<TapMessage>("tap", controller.onTap, "fixtures/tap.schema.json");
  hub.on<FlushMessage>("flush", controller.onFlush, "fixtures/flush.schema.json");
  hub.on<AngleMessage>("angle", controller.onAngle, "fixtures/angle.schema.json");
}
