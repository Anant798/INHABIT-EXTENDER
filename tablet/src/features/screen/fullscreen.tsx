// Full screen: the button (top left), F, or a double-click on the room. Esc leaves (the browser's own key).
import { useCallback, useEffect, useState } from "react";

export function useFullscreen(): { on: boolean; toggle: () => void } {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const changed = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const toggle = useCallback(() => {
    // Refused (no user gesture, or not allowed): nothing to do, the button stays as it is.
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }, []);
  return { on, toggle };
}

const ENTER = "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5";
const EXIT = "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5";

export function FullscreenButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      id="fullscreen"
      type="button"
      aria-label={on ? "Exit full screen" : "Full screen"}
      title={on ? "Exit full screen (F or Esc)" : "Full screen (F)"}
      onClick={onToggle}
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d={on ? EXIT : ENTER} />
      </svg>
    </button>
  );
}
