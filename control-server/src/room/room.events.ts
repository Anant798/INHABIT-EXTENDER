// What the room tells other features (through core/events, so it never imports them). Listeners, subscribed in
// app.ts: layout/ (3D moves on changed; clears the plan on session-ended), view/ (camera and view back), and
// server.ts for head tracking and voice questions until they move to headtrack/ and voice/ (overview §9.2).
import type { Category } from "../catalogue";

export type RoomEvents = {
  /** Items now show other options: a set (with its pairing change) or an undo. Emitted after their set messages. */
  changed: { categories: Category[] };
  /** The visitor's session ended: every item is back to its first option and the undo history is empty.
   *  Features with their own state reset it and tell the screens; session-ended goes out after the listeners. */
  "session-ended": Record<string, never>;
};
