// Runs the room's commands: calls the session, sends the set messages to every screen and tells other features
// (room events). The same commands serve the WebSocket messages here and, through RoomCommands, voice/.
import type { Request, Response } from "express";
import type { WebSocket } from "ws";
import { MessageRefused } from "../core/errors";
import type { EventBus } from "../core/events";
import { sendJson } from "../core/http";
import type { WsHub } from "../core/ws-hub";
import type { Choices } from "../generated/room/choices";
import type { SessionEndedMessage } from "../generated/room/session-ended";
import type { SetMessage } from "../generated/room/set";
import type { VoiceMessage } from "../generated/voice/voice";
import type { Choice } from "./pairing";
import type { RoomEvents } from "./room.events";
import type { RoomSession, Undone } from "./room.service";

// What other features may do to the room (voice: change it by speech).
export interface RoomCommands {
  choices: () => Choices;
  /** Returns the pairing's note, or null. */
  set(choice: Choice): string | null;
  /** Returns the item put back, or null when there was nothing to undo. */
  undo(): Undone | null;
  endSession(): void;
}

export type RoomController = ReturnType<typeof roomController>;

export function roomController(session: RoomSession, hub: Pick<WsHub, "broadcast">, events: EventBus<RoomEvents>) {
  const tell = (messages: SetMessage[]) => {
    for (const m of messages) hub.broadcast(m);
    events.emit("changed", { categories: messages.map((m) => m.category) });
  };

  const commands: RoomCommands = {
    choices: () => session.choices(),
    set: (choice) => {
      const { messages, note } = session.set(choice);
      tell(messages);
      return note;
    },
    undo: () => {
      const result = session.undo();
      if (!result) return null;
      tell(result.messages);
      return result.undone;
    },
    // Back to the default room, nothing remembered, and every screen told (phones switch their microphones off).
    endSession: () => {
      for (const m of session.end()) hub.broadcast(m);
      events.emit("session-ended", {}); // the other features reset and tell the screens
      hub.broadcast({ type: "session-ended" } satisfies SessionEndedMessage);
    },
  };

  return {
    ...commands,

    // GET /state: the choices only (Unreal reads it on start).
    getState: (_req: Request, res: Response): void => {
      sendJson(res, 200, session.choices());
    },

    // Messages, already checked against their schemas by the hub.
    onSet: (_ws: WebSocket, msg: SetMessage): void => {
      if (!session.isOption(msg.category, msg.value)) throw new MessageRefused("bad_command");
      const note = commands.set({ category: msg.category, value: msg.value });
      if (note) hub.broadcast({ type: "voice", transcript: "", reply: note } satisfies VoiceMessage); // tablet taps see why
    },
    onUndo: (): void => {
      if (commands.undo() === null) throw new MessageRefused("nothing_to_undo");
    },
    onEndSession: (): void => {
      commands.endSession();
    },
  };
}
