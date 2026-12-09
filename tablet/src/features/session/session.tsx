// End session: the button asks first; the server then resets everything and tells every screen: the TV shows a
// thank-you card for a few seconds, the phone a card to start afresh.
import { useEffect, useRef, useState, type Ref } from "react";
import { useConnection } from "../../core/context";
import { useSessionEnded } from "./session-ended";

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

/** "Thank you" for a few seconds after every session-ended, from whichever screen ended it (the TV). */
export function SessionEnded() {
  const [shown, setShown] = useState(false);
  const timers = useRef(new Set<number>());
  useSessionEnded(() => {
    setShown(true);
    const t = window.setTimeout(() => {
      timers.current.delete(t);
      setShown(false);
    }, THANKS_MS);
    timers.current.add(t);
  });
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const t of pending) window.clearTimeout(t);
    };
  }, []);
  return (
    <div className="panel" id="ended" role="status" hidden={!shown}>
      <div className="card">
        <h2>Thank you</h2>
        <p>The room is ready for the next visitor.</p>
      </div>
    </div>
  );
}

/** The phone's card once the session has ended: it stays (the microphone is off, voice switches it off) until the
 * visitor starts afresh, which reloads the page. */
export function SessionOver() {
  const [shown, setShown] = useState(false);
  const restart = useRef<HTMLButtonElement>(null);
  useSessionEnded(() => setShown(true));
  useEffect(() => {
    if (shown) restart.current?.focus();
  }, [shown]);
  return (
    <div id="ended" role="dialog" aria-modal="true" aria-labelledby="endedTitle" hidden={!shown}>
      <div>
        <h2 id="endedTitle">Session ended</h2>
        <p>Thank you for visiting. The microphone is off.</p>
        <button type="button" id="restart" ref={restart} onClick={() => location.reload()}>
          Start a new session
        </button>
      </div>
    </div>
  );
}
