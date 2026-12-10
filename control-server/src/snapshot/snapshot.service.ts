// The state message a screen gets once, when it connects: one message put together from each feature's part
// (the room's choices, the view, the layout, head tracking, the running water, the shower head's angle and the custom
// wall tile), in the order it always had. The parts are passed in as functions (app.ts gives each feature's state()),
// so this folder needs none of those features.
import type { StateMessage } from "../generated/snapshot/state";

type Parts = Omit<StateMessage, "type">;

export interface SnapshotSources {
  choices(): Parts["state"];
  view(): Pick<Parts, "camera" | "view">;
  layout(): Pick<Parts, "layout" | "room" | "moves">;
  headtrack(): Pick<Parts, "headtrack">;
  fixtures(): Pick<Parts, "water" | "tap" | "angle">;
  tile(): Pick<Parts, "tile">;
}

export class SnapshotService {
  constructor(private readonly sources: SnapshotSources) {}

  /** The whole state now. `moves` only when the layout gives them (something moved or the room resized). */
  current(): StateMessage {
    const { camera, view } = this.sources.view();
    const plan = this.sources.layout();
    return {
      type: "state",
      state: this.sources.choices(),
      camera,
      view,
      layout: plan.layout,
      room: plan.room,
      headtrack: this.sources.headtrack().headtrack,
      ...this.sources.fixtures(),
      ...this.sources.tile(),
      ...(plan.moves ? { moves: plan.moves } : {}),
    };
  }
}
