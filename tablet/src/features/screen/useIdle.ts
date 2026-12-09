// The screen goes "idle" when the mouse (or a finger) rests: the buttons fade so the room fills the screen.
import { useEffect, useState } from "react";

export const IDLE_MS = 2500;

export function useIdle(ms = IDLE_MS): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), ms);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), ms);
    };
    const types = ["pointermove", "mousemove", "touchstart"] as const;
    for (const t of types) window.addEventListener(t, wake, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const t of types) window.removeEventListener(t, wake);
    };
  }, [ms]);
  return idle;
}
