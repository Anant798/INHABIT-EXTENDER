// Over the stream (which takes no input): drag to look around; a double-click is full screen. The arrow keys and
// Home are the page's (tv/keys.ts).
import { useEffect, useRef, useState } from "react";
import { useConnection, useRoomStore } from "../../core/context";
import { LookController } from "./look-controller";
import { dragTurn } from "./look";

/** This screen's look-around controller, following the server's angles while the page is open. */
export function useLook(): LookController {
  const connection = useConnection();
  const store = useRoomStore();
  const [look] = useState(() => new LookController(connection, store.getState().camera));
  useEffect(() => look.attach(), [look]);
  return look;
}

export function Lookpad({ look, onDoubleClick }: { look: LookController; onDoubleClick: () => void }) {
  const last = useRef<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const end = () => {
    last.current = null;
    setDragging(false);
  };
  return (
    <div
      id="lookpad"
      className={dragging ? "dragging" : undefined}
      role="application"
      aria-label="Drag, or use the arrow keys, to look around the room"
      tabIndex={0}
      onPointerDown={(e) => {
        last.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        look.move(...dragTurn(e.clientX - last.current.x, e.clientY - last.current.y, innerWidth, innerHeight));
        last.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onDoubleClick}
    />
  );
}
