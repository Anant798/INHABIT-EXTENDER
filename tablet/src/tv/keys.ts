// The TV page's keys, in the order they win: typing in the upload card is left alone; while the end-session
// question is open only Esc (closes it) counts; F full screen, P plan or 3D; in 3D only, H head tracking, W the shower,
// T the basin tap, L a flush; on the plan
// the arrows nudge the selected item 50 mm (Shift: 500), R turns it, Esc deselects, Ctrl+Z / Ctrl+Y undo and redo;
// in 3D the arrows look around and Home re-centres.
import type { ViewMode } from "../core/messages";
import { KEY_TURNS } from "../features/look";
import type { PlanController } from "../features/plan";

/** Which way an arrow nudges on the plan (x east, y north). */
const NUDGES: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

export interface TvKeyActions {
  uploadOpen(): boolean;
  confirming: boolean;
  closeConfirm(): void;
  toggleFullscreen(): void;
  toggleView(): void;
  toggleHead(): void;
  toggleShower(): void;
  toggleTap(): void;
  flush(): void;
  mode: ViewMode;
  plan: PlanController | null;
  move(dYaw: number, dPitch: number): void;
  home(): void;
}

export type TvKey = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault">;

export function onTvKey(e: TvKey, a: TvKeyActions): void {
  if (a.uploadOpen()) return;
  if (a.confirming) {
    if (e.key === "Escape") a.closeConfirm();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === "f") {
    e.preventDefault();
    a.toggleFullscreen();
    return;
  }
  if (k === "p") {
    e.preventDefault();
    a.toggleView();
    return;
  }
  if (k === "h" && a.mode !== "plan") {
    e.preventDefault();
    a.toggleHead();
    return;
  }
  if (k === "w" && a.mode !== "plan") {
    e.preventDefault();
    a.toggleShower();
    return;
  }
  if (k === "t" && a.mode !== "plan") {
    e.preventDefault();
    a.toggleTap();
    return;
  }
  if (k === "l" && a.mode !== "plan") {
    e.preventDefault();
    a.flush();
    return;
  }
  if (a.mode === "plan") {
    const command = e.ctrlKey || e.metaKey;
    if (command && k === "z") {
      e.preventDefault();
      if (e.shiftKey) a.plan?.redo();
      else a.plan?.undo();
      return;
    }
    if (command && k === "y") {
      e.preventDefault();
      a.plan?.redo();
      return;
    }
    if (e.key === "Escape") {
      a.plan?.deselect();
      return;
    }
    if (k === "r" && !command) {
      e.preventDefault();
      a.plan?.rotate(); // a quarter turn (doors: their swing)
      return;
    }
    const dir = Object.hasOwn(NUDGES, e.key) ? NUDGES[e.key] : undefined;
    const mm = e.shiftKey ? 500 : 50;
    if (dir && a.plan?.selected()) {
      e.preventDefault();
      a.plan.nudge(dir[0] * mm, dir[1] * mm);
    }
    return; // the look-around keys only move the 3D camera
  }
  const step = Object.hasOwn(KEY_TURNS, e.key) ? KEY_TURNS[e.key] : undefined;
  if (step) {
    e.preventDefault();
    a.move(...step);
  }
  if (e.key === "Home") a.home();
}
