// The room's running water and the shower head's aim: whether the shower and the basin tap are on, and the head's
// angle. None is a design choice, so none is undone; end-session turns both off and straightens the head. A flush is
// a moment, not a state, so nothing here keeps it. An object, not module state, so one server can later hold one room
// per site (rules §4.1).
import { STRAIGHT, aim, type HeadAngle } from "./angle";

export interface Running {
  water: boolean;
  tap: boolean;
  angle: HeadAngle;
}

export class FixturesSession {
  private shower = false;
  private basinTap = false;
  private head: HeadAngle = STRAIGHT;

  running(): Running {
    return { water: this.shower, tap: this.basinTap, angle: { ...this.head } };
  }

  /** The shower on or off. */
  water(on: boolean): void {
    this.shower = on;
  }

  /** The basin tap on or off. */
  tap(on: boolean): void {
    this.basinTap = on;
  }

  /** Tilts or swivels the shower head (either alone); returns its angle now. */
  aim(to: { pitch?: number; yaw?: number }): HeadAngle {
    this.head = aim(this.head, to);
    return { ...this.head };
  }

  /** The end of a visitor's session: both off, the head straight. */
  reset(): void {
    this.shower = false;
    this.basinTap = false;
    this.head = STRAIGHT;
  }
}
