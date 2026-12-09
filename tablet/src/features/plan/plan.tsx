// The 2D floor plan: it replaces the room on screen (the stream keeps running underneath, nothing is reset). It
// follows the design through the same messages Unreal gets; dragging on it moves things for every screen. The
// geometry is re-read each time the plan is shown, so a re-exported room shows straight away.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { fetchCatalogue, fetchPlan } from "../../core/api";
import { useConnection, useRoom, useRoomStore } from "../../core/context";
import type { Catalogue, Layout, ViewMode } from "../../core/messages";
import { planScript, type PlanController } from "./plan-script";

/** Plan or 3D: through the server, so a phone that switched it sees the change too; here only if it's down. */
export function useToggleView(): () => void {
  const connection = useConnection();
  const store = useRoomStore();
  return useCallback(() => {
    const mode: ViewMode = store.getState().view === "plan" ? "3d" : "plan";
    if (!connection.send({ type: "view", mode })) store.apply({ type: "view", mode });
  }, [connection, store]);
}

export function ViewToggle({ mode, onToggle }: { mode: ViewMode; onToggle: () => void }) {
  return (
    <button
      id="viewToggle"
      type="button"
      title="Switch between the 3D room and the 2D floor plan (P)"
      onClick={onToggle}
    >
      {mode === "plan" ? "3D View" : "2D Floor Plan"}
    </button>
  );
}

/** The plan and its side panel. `controllerRef` gets the plan's selection and undo, for the page's keys; `children`
 * go after the drawing (the upload button). */
export function PlanView({
  controllerRef,
  children,
}: {
  controllerRef: RefObject<PlanController | null>;
  children?: ReactNode;
}) {
  const connection = useConnection();
  const store = useRoomStore();
  const { view, viewSeq, choices, layout, room, camera } = useRoom();
  const svg = useRef<SVGSVGElement>(null);
  const side = useRef<HTMLElement>(null);
  const catalogue = useRef<Catalogue | null>(null);
  const [data, setData] = useState<{ plan: unknown; catalogue: Catalogue } | null>(null);

  // Drag to move on the plan; every screen gets the new layout through the server.
  useEffect(() => {
    if (!svg.current || controllerRef.current) return;
    controllerRef.current = planScript().interact(svg.current, {
      send(l: Layout) {
        store.apply({ type: "layout", layout: l });
        connection.send({ type: "layout", layout: l });
      },
    });
  }, [connection, store, controllerRef]);

  // Each time the view is set to the plan: the geometry fresh, the catalogue once.
  useEffect(() => {
    if (view !== "plan") return;
    Promise.all([fetchPlan(Date.now()), catalogue.current ?? fetchCatalogue()]).then(
      ([plan, cat]) => {
        catalogue.current = cat;
        setData({ plan, catalogue: cat });
      },
      // eslint-disable-next-line no-console -- as the old page: the plan keeps its last drawing (see the plan's handoff)
      (e: unknown) => console.error("[plan]", e),
    );
  }, [view, viewSeq]);

  useEffect(() => {
    if (view !== "plan" || !data || !svg.current || !side.current) return;
    const p = planScript();
    p.render(svg.current, side.current, p.resize(data.plan, room), choices, data.catalogue, "/assets/", layout);
  }, [view, data, choices, layout, room]);

  // The plan's camera faces the way the room looks, without a redraw.
  useEffect(() => {
    if (svg.current) planScript().look(svg.current, camera.yaw);
  }, [camera]);

  return (
    <div id="plan" className="inhabit-plan" aria-label="2D floor plan of the room">
      <svg ref={svg} role="img" aria-label="Floor plan drawing" />
      <aside ref={side} />
      {children}
    </div>
  );
}
