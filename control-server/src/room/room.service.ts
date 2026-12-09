// The visitor's room: one option per item and the undo history. Changed only through named commands (set,
// undo, end) that enforce the rules; one command is one undo step (rules §4.2). Plain values in, the set
// messages to send out: the controller sends them. An object, not module state, so one server can later hold
// one room per site (rules §4.1).
import { CATEGORIES, type Category } from "../catalogue";
import type { Choices } from "../generated/room/choices";
import type { SetMessage } from "../generated/room/set";
import { pairing, type Choice } from "./pairing";

// What the room needs from the catalogue: each item's option values (the first is the scene's default) and
// their names (for the pairing note). app.ts passes the loaded catalogue's.
export interface CatalogueView {
  options: Record<Category, readonly string[]>;
  name: (category: Category, value: string) => string;
}

export const MAX_HISTORY = 100; // a long demo can't grow this forever

// One item an undo step puts back: what it showed before (undefined: never chosen).
export type Undone = { category: Category; previous: string | undefined };

const setMessage = (category: Category, value: string): SetMessage => ({ type: "set", category, value });

export class RoomSession {
  private readonly chosen: Choices = {};
  // One entry per command; a command can change two items (the pairing rule).
  private readonly history: Undone[][] = [];

  constructor(
    private readonly catalogue: CatalogueView,
    private readonly maxHistory = MAX_HISTORY,
  ) {}

  /** A copy of the choices so far (items never chosen are absent). */
  choices(): Choices {
    return { ...this.chosen };
  }

  isOption(category: Category, value: string): boolean {
    return this.catalogue.options[category].includes(value);
  }

  private shown(category: Category): string {
    return this.chosen[category] ?? this.catalogue.options[category][0];
  }

  /** Chooses an option; the pairing rule may change a second item, in the same undo step. Returns the set
   *  messages to send and the pairing's note (null when it didn't apply). */
  set(choice: Choice): { messages: SetMessage[]; note: string | null } {
    if (!this.isOption(choice.category, choice.value))
      throw new RangeError(`"${choice.value}" isn't a ${choice.category} option`);
    const pair = pairing(choice, { tap: this.shown("tap"), washbasin: this.shown("washbasin") }, this.catalogue.name);
    const changes = pair ? [choice, pair.change] : [choice];
    this.history.push(changes.map((c) => ({ category: c.category, previous: this.chosen[c.category] })));
    if (this.history.length > this.maxHistory) this.history.shift();
    for (const c of changes) this.chosen[c.category] = c.value;
    return { messages: changes.map((c) => setMessage(c.category, c.value)), note: pair?.note ?? null };
  }

  /** Reverts the last command. Returns the set messages to send and the first item put back (what the voice
   *  reply names), or null when there is nothing to undo. */
  undo(): { messages: SetMessage[]; undone: Undone } | null {
    const changes = this.history.pop();
    if (!changes) return null;
    for (const c of changes) {
      if (c.previous === undefined) delete this.chosen[c.category];
      else this.chosen[c.category] = c.previous;
    }
    // Back to "never chosen" = the scene's default, which is the first option.
    const messages = changes.map((c) => setMessage(c.category, c.previous ?? this.catalogue.options[c.category][0]));
    return { messages, undone: changes[0] };
  }

  /** The end of a visitor's session: nothing chosen, nothing to undo. Returns a set message per item, to its
   *  first option, in catalogue order. */
  end(): SetMessage[] {
    for (const c of CATEGORIES) delete this.chosen[c];
    this.history.length = 0;
    return CATEGORIES.map((c) => setMessage(c, this.catalogue.options[c][0]));
  }
}
