// End session: the button asks first; the server then resets everything and tells every screen, and each shows a
// thank-you card for a few seconds.
import { useEffect, useRef, useState, type Ref } from "react";
import { useConnection, useRoomStore } from "../../core/context";

export const THANKS_MS = 4000;

export function EndSessionButton({ ref, onClick }: { ref?: Ref<HTMLButtonElement>; onClick: () => void }) {
  return (
    <button id="endSession" type="button" ref={ref} onClick={onClick}>
      End session
    </button>
  );
}

/** The question before ending: Keep going (focused first) or End session. Esc is handled with the page's keys. */
export function ConfirmEnd({ open, onClose }: { open: boolean; onClose: (focusButton: boolean) => void }) {
  const connection = useConnection();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) cancel.current?.focus();
  }, [open]);
  return (
    <div
      className="panel"
      id="confirmEnd"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmTitle"
      hidden={!open}
    >
      <div className="card">
        <h2 id="confirmTitle">End this session?</h2>
        <p>The room goes back to its default design and view, and connected phones switch their microphones off.</p>
        <button type="button" className="secondary" id="cancelEnd" ref={cancel} onClick={() => onClose(true)}>
          Keep going
        </button>{" "}
        {/* the space between the buttons, as the HTML page had */}
        <button
          type="button"
          className="primary"
          id="confirmEndBtn"
          onClick={() => {
            onClose(false);
            connection.send({ type: "end-session" });
          }}
        >
          End session
        </button>
      </div>
    </div>
  );
}

/** "Thank you" for a few seconds after every session-ended, from whichever screen ended it. */
export function SessionEnded() {
  const store = useRoomStore();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let seen = store.getState().endedSeq;
    const timers = new Set<number>();
    const unsubscribe = store.subscribe(() => {
      const seq = store.getState().endedSeq;
      if (seq === seen) return;
      seen = seq;
      setShown(true);
      const t = window.setTimeout(() => {
        timers.delete(t);
        setShown(false);
      }, THANKS_MS);
      timers.add(t);
    });
    return () => {
      unsubscribe();
      for (const t of timers) window.clearTimeout(t);
    };
  }, [store]);
  return (
    <div className="panel" id="ended" role="status" hidden={!shown}>
      <div className="card">
        <h2>Thank you</h2>
        <p>The room is ready for the next visitor.</p>
      </div>
    </div>
  );
}
