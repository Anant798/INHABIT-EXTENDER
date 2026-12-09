// Runs the plan's messages: changes the session, then tells every screen the layout or room and the 3D room its
// moves. Listens to the room: a new model of a moved item is placed again, and end-session clears the plan.
import type { WebSocket } from "ws";
import type { WsHub } from "../core/ws-hub";
import type { Layout, LayoutMessage } from "../generated/layout/layout";
import type { MovesMessage, UnrealMove } from "../generated/layout/moves";
import type { RoomMessage, RoomSize } from "../generated/layout/room";
import type { RoomCommands, RoomEvents } from "../room";
import type { LayoutSession } from "./layout.service";
import { MOVING } from "./moves";

export type LayoutController = ReturnType<typeof layoutController>;

/** The plan's part of the state a screen gets when it connects; moves only when something is moved. */
export type LayoutState = { layout: Layout; room: RoomSize | null; moves?: UnrealMove[] };

export function layoutController(
  session: LayoutSession,
  room: Pick<RoomCommands, "choices">,
  hub: Pick<WsHub, "broadcast">,
) {
  const tellLayout = () => hub.broadcast({ type: "layout", layout: session.layout() } satisfies LayoutMessage);
  const tellRoom = () => hub.broadcast({ type: "room", room: session.room() } satisfies RoomMessage);
  const tellMoves = () => hub.broadcast({ type: "moves", moves: session.moves(room.choices()) } satisfies MovesMessage);

  return {
    state: (): LayoutState => {
      const out: LayoutState = { layout: session.layout(), room: session.room() };
      if (session.anyMoves()) out.moves = session.moves(room.choices());
      return out;
    },

    // Messages, already checked against their schemas by the hub.
    onLayout: (_ws: WebSocket, msg: LayoutMessage): void => {
      session.setLayout(msg.layout);
      tellLayout();
      tellMoves();
    },
    onRoom: (_ws: WebSocket, msg: RoomMessage): void => {
      session.setRoom(msg.room);
      tellRoom();
      tellLayout();
      tellMoves();
    },

    // Room events.
    onChanged: ({ categories }: RoomEvents["changed"]): void => {
      if (session.anyMoves() && categories.some((c) => MOVING.includes(c))) tellMoves(); // a new model stands where the old one was moved to
    },
    onSessionEnded: (): void => {
      session.reset();
      tellLayout();
      tellRoom();
      tellMoves();
    },
  };
}
