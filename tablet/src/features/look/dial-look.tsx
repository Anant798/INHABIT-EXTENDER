// The phone's look-around: a round dial to turn (drag round as far as you like) and an upright slider to tilt. Every
// screen shows the same view: the phone follows the server's angles, except while a finger is on the dial or the
// slider, and sends {"type":"camera"} as it turns (see LookThrottle).
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Connection } from "../../core/connection";
import { useConnection } from "../../core/context";
import type { ServerMessage } from "../../core/messages";
import { PITCH_MAX, PITCH_MIN, type Look } from "./look";
import {
  DIAL_CENTRE,
  DIAL_KEYS,
  DIAL_TICKS,
  LookThrottle,
  dialAngle,
  pitchText,
  sliderPitch,
  yawText,
  wrap,
  type Clock,
} from "./dial";

const BROWSER_CLOCK: Clock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (t) => window.clearTimeout(t as number),
};

export interface DialLook {
  /** The view as this phone shows it. */
  look: Look;
  /** Back to the room's default view, for every screen. */
  centre: () => void;
  /** For the dial and the slider (DialLookControls). */
  controls: DialSession;
}

/** The phone's view between drawings: where it faces now, whether a finger is on the dial or the slider, and the
 * camera messages it sends. Each change is handed to `shown` for the page to draw. */
export class DialSession {
  private view: Look = { yaw: 0, pitch: 0 };
  private looking = false;
  private readonly throttle: LookThrottle;

  constructor(
    private readonly connection: Pick<Connection, "send">,
    private readonly shown: (look: Look) => void,
    clock: Clock,
  ) {
    this.throttle = new LookThrottle(() => this.sendNow(), clock);
  }

  setYaw = (yaw: number): void => this.set({ yaw });
  /** Turns from where the view is now (not from the last drawing: moves come faster than redraws). */
  turn = (dYaw: number): void => this.set({ yaw: this.view.yaw + dYaw });
  setPitch = (pitch: number): void => this.set({ pitch });
  /** Sends soon (see LookThrottle). */
  changed = (): void => this.throttle.changed();
  /** Sends at once: the finger lifted, a key, Centre. */
  sendNow = (): void => {
    const view = { yaw: Math.round(this.view.yaw), pitch: sliderPitch(this.view.pitch) };
    this.set(view);
    this.connection.send({ type: "camera", ...view });
  };
  setLooking = (on: boolean): void => {
    this.looking = on;
  };

  /** The server's angles: followed, except a camera message while a finger is on the controls. */
  heard = (msg: ServerMessage): void => {
    if (msg.type === "camera" && !this.looking) this.set({ yaw: msg.yaw, pitch: msg.pitch });
    if (msg.type === "state" && msg.camera) this.set(msg.camera);
  };

  stop(): void {
    this.throttle.cancel();
  }

  private set(to: Partial<Look>): void {
    if (typeof to.yaw === "number") this.view = { ...this.view, yaw: wrap(to.yaw) };
    if (typeof to.pitch === "number") this.view = { ...this.view, pitch: to.pitch };
    this.shown(this.view);
  }
}

export function useDialLook(clock: Clock = BROWSER_CLOCK): DialLook {
  const connection = useConnection();
  const [look, setLook] = useState<Look>({ yaw: 0, pitch: 0 });
  const [session] = useState(() => new DialSession(connection, setLook, clock));

  useEffect(() => {
    const off = connection.subscribe(session.heard);
    return () => {
      off();
      session.stop();
    };
  }, [connection, session]);

  return {
    look,
    centre: () => {
      session.setYaw(0);
      session.setPitch(0);
      session.sendNow();
    },
    controls: session,
  };
}

/** The dial and the tilt slider, side by side. */
export function DialLookControls({ dial: { look, controls } }: { dial: DialLook }) {
  const from = useRef<number | null>(null);
  const tilt = useRef<HTMLInputElement>(null);
  const yawShown = yawText(look.yaw);
  const pitchShown = pitchText(look.pitch);

  // The slider's "change" (the finger lifted, or a key) sends the final position at once.
  useEffect(() => {
    const el = tilt.current;
    if (!el) return;
    const onChange = () => controls.sendNow();
    el.addEventListener("change", onChange);
    return () => el.removeEventListener("change", onChange);
  }, [controls]);

  const lift = () => {
    if (from.current !== null) {
      from.current = null;
      controls.sendNow();
    }
    controls.setLooking(false);
  };

  return (
    <div className="look">
      <div className="dialBox">
        <svg
          id="dial"
          viewBox="-30 -16 250 244"
          role="slider"
          tabIndex={0}
          aria-label="Turn the view, all the way round (arrow keys turn it)"
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={Math.round(look.yaw)}
          aria-valuetext={yawShown.spoken}
          onPointerDown={(e: PointerEvent<SVGSVGElement>) => {
            from.current = dialAngle(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // the pointer is gone already
            }
            controls.setLooking(true);
          }}
          onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
            if (from.current === null) return;
            const a = dialAngle(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            controls.turn(wrap(a - from.current));
            from.current = a;
            controls.changed();
          }}
          onPointerUp={lift}
          onPointerCancel={lift}
          onKeyDown={(e: KeyboardEvent<SVGSVGElement>) => {
            const step = DIAL_KEYS[e.key];
            if (step) {
              e.preventDefault();
              controls.turn(step);
              controls.sendNow();
            }
            if (e.key === "Home") {
              e.preventDefault();
              controls.setYaw(0);
              controls.sendNow();
            }
          }}
        >
          <circle cx={DIAL_CENTRE} cy={DIAL_CENTRE} r="80" fill="none" stroke="var(--stone)" strokeWidth="14" />
          <g id="dialTicks">
            {DIAL_TICKS.map((t, i) => (
              <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="var(--muted)" strokeWidth={t.width} />
            ))}
          </g>
          <text x="95" y="-4" textAnchor="middle">
            ahead
          </text>
          <text x="186" y="99">
            right
          </text>
          <text x="4" y="99" textAnchor="end">
            left
          </text>
          <text x="95" y="198" textAnchor="middle">
            behind
          </text>
          <g id="dialKnob" transform={`rotate(${look.yaw} ${DIAL_CENTRE} ${DIAL_CENTRE})`}>
            <line x1="95" y1="95" x2="95" y2="26" stroke="var(--charcoal)" strokeWidth="2" />
            <circle cx="95" cy="15" r="11" fill="var(--brass)" />
          </g>
          <circle cx="95" cy="95" r="34" fill="var(--card)" stroke="var(--stone)" />
          <text id="dialDeg" x="95" y="100" textAnchor="middle">
            {yawShown.short}
          </text>
        </svg>
        <div>Drag round to turn</div>
      </div>
      <div className="tiltCol">
        <span aria-hidden="true">Up</span>
        <input
          id="tilt"
          ref={tilt}
          type="range"
          min={PITCH_MIN}
          max={PITCH_MAX}
          step="1"
          value={sliderPitch(look.pitch)}
          aria-label="Tilt the view down or up"
          aria-valuetext={pitchShown.spoken}
          onChange={(e) => {
            controls.setPitch(Number(e.target.value));
            controls.changed();
          }}
          onPointerDown={() => controls.setLooking(true)}
          onPointerUp={() => controls.setLooking(false)}
          onPointerCancel={() => controls.setLooking(false)}
        />
        <span aria-hidden="true">Down</span>
        <span id="tiltOut" aria-hidden="true">
          {pitchShown.short}
        </span>
      </div>
    </div>
  );
}
