// The floor plan on the phone: full screen, scrolls, pinch to zoom, the same drawing as the TV, redrawn on every
// change while it's open. A finger on a fitting drags it (every screen and the 3D room follow through the server);
// a finger on the floor still scrolls. The geometry is re-read each time it opens.
import { useEffect, useRef, useState } from "react";
import { fetchPlan } from "../../core/api";
import { useConnection, useRoom, useRoomStore } from "../../core/context";
import type { Catalogue, Layout } from "../../core/messages";
import { planScript, type PlanController } from "./plan-script";

export function PlanSheet({
  open,
  catalogue,
  yaw,
  onClose,
}: {
  open: boolean;
  /** Null until the page has it: the plan isn't drawn before. */
  catalogue: Catalogue | null;
  /** Which way the phone's dial faces: the plan's camera faces the same way. */
  yaw: number;
  onClose: () => void;
}) {
  const connection = useConnection();
  const store = useRoomStore();
  const { choices, layout, room } = useRoom();
  const svg = useRef<SVGSVGElement>(null);
  const side = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const controller = useRef<PlanController | null>(null);
  // The geometry, and how many times it was asked for: each opening draws (and focuses Close) once its read is done,
  // even when the read failed and the last geometry is drawn again.
  const [plan, setPlan] = useState<{ data: unknown; reads: number }>({ data: null, reads: 0 });

  useEffect(() => {
    if (!svg.current || controller.current) return;
    controller.current = planScript().interact(svg.current, {
      send(l: Layout) {
        store.apply({ type: "layout", layout: l });
        connection.send({ type: "layout", layout: l });
      },
    });
  }, [connection, store]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    const done = (data?: unknown) => {
      if (current) setPlan((p) => ({ data: data === undefined ? p.data : data, reads: p.reads + 1 }));
    };
    fetchPlan(Date.now()).then(done, (e: unknown) => {
      // eslint-disable-next-line no-console -- as the old page (owner's choice, phase 12): the plan keeps its last drawing
      console.error("[plan]", e);
      done();
    });
    return () => {
      current = false;
    };
  }, [open]);

  useEffect(() => {
    if (open && plan.reads > 0) close.current?.focus();
  }, [open, plan.reads]);

  useEffect(() => {
    if (!open || plan.reads === 0 || plan.data === null || !catalogue || !svg.current || !side.current) return;
    const p = planScript();
    p.render(svg.current, side.current, p.resize(plan.data, room), choices, catalogue, "/assets/", layout);
  }, [open, plan, catalogue, choices, layout, room]);

  useEffect(() => {
    if (svg.current) planScript().look(svg.current, yaw);
  }, [yaw]);

  return (
    <div
      id="planSheet"
      className="inhabit-plan"
      role="dialog"
      aria-modal="true"
      aria-label="2D floor plan"
      hidden={!open}
    >
      <div className="bar">
        <strong>Floor plan</strong>
        <span className="barBtns">
          <button type="button" id="planUndo" onClick={() => controller.current?.undo()}>
            Undo
          </button>
          <button type="button" id="planReset" onClick={() => controller.current?.reset()}>
            Reset
          </button>
          <button type="button" id="planClose" ref={close} onClick={onClose}>
            Close
          </button>
        </span>
      </div>
      <svg ref={svg} role="img" aria-label="Floor plan drawing" />
      <aside ref={side} />
    </div>
  );
}

/** The TV shows the room or the plan: this asks the server to switch (every screen sees it). */
export function ScreenViewButton() {
  const connection = useConnection();
  const { view } = useRoom();
  const plan = view === "plan";
  return (
    <button
      type="button"
      className="pill"
      id="planView"
      aria-pressed={plan}
      onClick={() => connection.send({ type: "view", mode: plan ? "3d" : "plan" })}
    >
      {plan ? "3D room on the screen" : "2D plan on the screen"}
    </button>
  );
}
