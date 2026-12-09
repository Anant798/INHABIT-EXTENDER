// The 2D plan's drawing and dragging are still a plain script both pages load (/assets/plan.js, on top of
// plan-core.js, which the server also runs); index.html and tv.html load both before the page's own code. This is
// its typed front: what the pages call.
import type { Catalogue, Choices, Layout, RoomSize } from "../../core/messages";

/** What InhabitPlan.interact() returns: the plan's own selection, moves and undo. */
export interface PlanController {
  reset(): void;
  deselect(): void;
  rotate(): void;
  selected(): string | null | undefined;
  /** mm, from the arrow keys. */
  nudge(dx: number, dy: number): void;
  undo(): void;
  redo(): void;
}

export interface InhabitPlanScript {
  render(
    svg: SVGSVGElement,
    side: HTMLElement,
    plan: unknown,
    config: Choices,
    catalogue: Catalogue,
    assets: string,
    layout: Layout,
  ): void;
  interact(svg: SVGSVGElement, opts: { send(layout: Layout): void }): PlanController;
  look(svg: SVGSVGElement, yaw: number): void;
  resize(plan: unknown, room: RoomSize | null): unknown;
}

declare global {
  interface Window {
    InhabitPlan?: InhabitPlanScript;
  }
}

export function planScript(): InhabitPlanScript {
  if (!window.InhabitPlan) throw new Error("/assets/plan.js isn't loaded");
  return window.InhabitPlan;
}
