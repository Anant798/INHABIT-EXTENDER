// The room's plan: positions moved on the 2D floor plan and the room's size from an uploaded plan, and where
// that puts every object in the 3D room. Neither is a design choice, so neither is undone here (the plan screens
// keep their own undo); end-session clears both. Plain values in and out: the controller sends the messages.
// An object, not module state, so one server can later hold one room per site (rules §4.1).
import type { Logger } from "../core/logger";
import type { Layout } from "../generated/layout/layout";
import type { UnrealMove } from "../generated/layout/moves";
import type { RoomSize } from "../generated/layout/room";
import { toUnrealMove } from "./moves";
import { normaliseLayout, normaliseRoom } from "./normalise";
import type { PlanSource } from "./plan-files";

export class LayoutSession {
  private moved: Layout = {};
  private size: RoomSize | null = null;

  constructor(
    private readonly plan: PlanSource,
    private readonly log: Pick<Logger, "warn">,
  ) {}

  layout(): Layout {
    return this.moved;
  }

  room(): RoomSize | null {
    return this.size;
  }

  /** Something is moved or the room resized: the 3D room needs moves. */
  anyMoves(): boolean {
    return Object.keys(this.moved).length > 0 || this.size !== null;
  }

  /** Replaces the whole layout; returns it as kept (whole mm). */
  setLayout(layout: Layout): Layout {
    this.moved = normaliseLayout(layout);
    return this.moved;
  }

  /** A new room (null: as built). Earlier plan moves were for the old room, so they go; the door goes where the
   *  plan has it. Returns the room and the new layout, as kept. */
  setRoom(room: RoomSize | null): { room: RoomSize | null; layout: Layout } {
    this.size = normaliseRoom(room);
    const { code, plan } = this.plan(this.size);
    this.moved = this.size?.door && code ? { "door-0": code.doorLayout(plan, this.size.door) } : {};
    return { room: this.size, layout: this.moved };
  }

  /** The end of a visitor's session: nothing moved, the room as built. */
  reset(): void {
    this.moved = {};
    this.size = null;
  }

  /** Where every object of every model stands in the 3D room for these choices. Never throws: if the plan can't
   *  be worked out the 2D plan still works, so this logs and gives no moves. */
  moves(choices: object): UnrealMove[] {
    try {
      const { code, plan } = this.plan(this.size);
      return (code?.moves3d(plan, choices, this.moved) ?? []).map(toUnrealMove);
    } catch (e) {
      this.log.warn({ err: e }, "Can't work out the 3D moves");
      return [];
    }
  }
}
