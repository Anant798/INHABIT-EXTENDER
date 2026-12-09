// The page's HTTP calls to the control server (same host).
import type { Catalogue } from "./messages";

/** The floor plan's geometry (blender/export_room.py), read fresh each time: a re-exported room shows straight
 * away. Its shape is plan.js's business, so it stays unknown here. */
export async function fetchPlan(now: number): Promise<unknown> {
  const r = await fetch(`/assets/plan.json?${now}`);
  return r.json();
}

export async function fetchCatalogue(): Promise<Catalogue> {
  const r = await fetch("/catalogue");
  return (await r.json()) as Catalogue;
}
