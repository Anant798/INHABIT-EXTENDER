// Every session-ended (from whichever screen ended it) reaches each page's own reaction: the TV's thank-you, the
// phone's microphone going off.
import { useEffect, useRef } from "react";
import { useRoomStore } from "../../core/context";

/** Calls `onEnded` (its latest version) once for each session-ended that arrives while the component is shown. */
export function useSessionEnded(onEnded: () => void): void {
  const store = useRoomStore();
  const latest = useRef(onEnded);
  useEffect(() => {
    latest.current = onEnded;
  });
  useEffect(() => {
    let seen = store.getState().endedSeq;
    return store.subscribe(() => {
      const seq = store.getState().endedSeq;
      if (seq === seen) return;
      seen = seq;
      latest.current();
    });
  }, [store]);
}
