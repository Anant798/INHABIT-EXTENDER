// The room's running water: whether the shower and the basin tap are on. Neither is a design choice, so neither is
// undone; end-session turns both off. A flush is a moment, not a state, so nothing here keeps it. An object, not
// module state, so one server can later hold one room per site (rules §4.1).
export interface Running {
  water: boolean;
  tap: boolean;
}

export class FixturesSession {
  private shower = false;
  private basinTap = false;

  running(): Running {
    return { water: this.shower, tap: this.basinTap };
  }

  /** The shower on or off. */
  water(on: boolean): void {
    this.shower = on;
  }

  /** The basin tap on or off. */
  tap(on: boolean): void {
    this.basinTap = on;
  }

  /** The end of a visitor's session: both off. */
  reset(): void {
    this.shower = false;
    this.basinTap = false;
  }
}
