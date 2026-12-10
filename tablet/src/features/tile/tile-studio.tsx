// The Tile studio, under the wall tiles' card: a picture of one tile, its real size, grout and finish; the 3D room
// repeats it across every wall. The picture goes to the server first (POST /tile-image), then {"type":"tile"} turns it
// on; every change after that is sent a moment after the last one. What the server says shows here too (another
// phone's tile, the state, a catalogue tile chosen, the end of a session, which forgets the picture).
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { postTileImage } from "../../core/api";
import { useConnection, useRoom } from "../../core/context";
import type { TileMessage } from "../../core/messages";
import { shrinkInBrowser, startHeight, type Shrink } from "./picture";

/** Wait after the last change before sending, so typing or dragging sends a few messages, not one per step. */
export const SEND_AFTER_MS = 120;

/** The two timers the studio uses; the browser's by default, a test's stand-in in tests. */
export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

const BROWSER_TIMERS: Timers = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (t) => window.clearTimeout(t as number),
};

/** The studio's fields, as the inputs hold them. The server's defaults; the slider limits are the page's. */
interface Look {
  w: string;
  h: string;
  grout: string;
  groutColor: string;
  roughness: string;
  luster: string;
  brightness: string;
}

const START: Look = {
  w: "600",
  h: "600",
  grout: "0",
  groutColor: "#999999",
  roughness: "0.3",
  luster: "0",
  brightness: "1",
};

export const HINT =
  "Pick a picture, then set the real tile size: the walls repeat it from the floor up, the same on every wall.";
export const KEPT = "The walls show the catalogue tile. Your picture is kept: tap Put on the walls to bring it back.";

/** "Your tile is on the walls: 600 × 300 mm, 2 mm grout." */
export function onWalls(tile: TileMessage): string {
  return `Your tile is on the walls: ${tile.w} × ${tile.h} mm${tile.grout ? `, ${tile.grout} mm grout` : ""}.`;
}

const fixed = (v: string) => Number(v).toFixed(2);

function lookOf(tile: TileMessage): Look {
  const s = (v: number | string | undefined, d: string) => (v === undefined ? d : String(v));
  return {
    w: s(tile.w, START.w),
    h: s(tile.h, START.h),
    grout: s(tile.grout, START.grout),
    groutColor: s(tile.groutColor, START.groutColor),
    roughness: s(tile.roughness, START.roughness),
    luster: s(tile.luster, START.luster),
    brightness: s(tile.brightness, START.brightness),
  };
}

function message(look: Look): TileMessage {
  return {
    type: "tile",
    on: true,
    w: Number(look.w),
    h: Number(look.h),
    grout: Number(look.grout),
    groutColor: look.groutColor,
    roughness: Number(look.roughness),
    luster: Number(look.luster),
    brightness: Number(look.brightness),
  };
}

export function TileStudio({
  timers = BROWSER_TIMERS,
  shrink = shrinkInBrowser,
}: {
  timers?: Timers;
  shrink?: Shrink;
}) {
  const connection = useConnection();
  const { tile, endedSeq } = useRoom();
  const [look, setLook] = useState<Look>(START);
  const [ready, setReady] = useState(false); // a picture is on the server: changes are sent
  const [preview, setPreview] = useState<string | null>(null);
  const [own, setOwn] = useState(false); // the preview is this phone's own picture, shown before the server's
  const [fileName, setFileName] = useState<string | null>(null);
  const [status, setStatus] = useState(HINT);
  const [heard, setHeard] = useState({ tile, endedSeq });
  const local = useRef<string | null>(null); // this phone's own picture's object URL, to give back
  const timer = useRef<unknown>(null);

  // The end of a session: the server forgot the picture, so the studio starts afresh.
  if (heard.endedSeq !== endedSeq) {
    setHeard({ tile, endedSeq });
    setLook(START);
    setReady(false);
    setPreview(null);
    setOwn(false);
    setFileName(null);
    setStatus(HINT);
  } else if (heard.tile !== tile) {
    // A tile message or the state: on shows its numbers (and the server's picture if this phone has none); off says so.
    setHeard({ tile, endedSeq });
    if (tile.on) {
      setReady(true);
      setLook(lookOf(tile));
      if (!own) setPreview(`/tile-image?v=${tile.v}`);
      setStatus(onWalls(tile));
    } else setStatus(ready ? KEPT : HINT);
  }
  useEffect(() => {
    if (endedSeq && local.current) URL.revokeObjectURL(local.current);
    local.current = null;
  }, [endedSeq]);
  useEffect(
    () => () => {
      timers.clearTimeout(timer.current);
      if (local.current) URL.revokeObjectURL(local.current);
    },
    [timers],
  );

  const change = (field: keyof Look, value: string) => {
    const next = { ...look, [field]: value };
    setLook(next);
    if (!ready) return;
    timers.clearTimeout(timer.current);
    timer.current = timers.setTimeout(() => connection.send(message(next)), SEND_AFTER_MS);
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setStatus("Sending the picture…");
    try {
      const shrunk = await shrink(file);
      const answer = await postTileImage(shrunk.picture);
      if (!answer.ok) throw new Error(answer.message);
      if (local.current) URL.revokeObjectURL(local.current);
      local.current = URL.createObjectURL(shrunk.picture);
      setPreview(local.current);
      setOwn(true);
      setFileName(file.name);
      const next = { ...look, h: String(startHeight(Number(look.w), shrunk.width, shrunk.height)) };
      setLook(next);
      setReady(true);
      connection.send(message(next));
    } catch (err) {
      setStatus(`Couldn't use that picture: ${(err as Error).message}`);
    }
    input.value = "";
  };

  return (
    <div className="studio">
      <h3>
        Tile studio <small>your own tile on every wall</small>
      </h3>
      <label className="pick">
        <input type="file" accept="image/png,image/jpeg" onChange={(e) => void pick(e)} />
        {preview && <img src={preview} alt="" />}
        <span>{fileName ?? "Choose a picture of one tile (PNG or JPEG)"}</span>
      </label>
      <div className="two">
        <label>
          Tile width (mm)
          <input
            type="number"
            min={20}
            max={2400}
            step={10}
            inputMode="numeric"
            value={look.w}
            onChange={(e) => change("w", e.target.value)}
          />
        </label>
        <label>
          Tile height (mm)
          <input
            type="number"
            min={20}
            max={2400}
            step={10}
            inputMode="numeric"
            value={look.h}
            onChange={(e) => change("h", e.target.value)}
          />
        </label>
      </div>
      <label>
        Grout <output>{Number(look.grout) ? `${look.grout} mm` : "none"}</output>
        <input
          type="range"
          min={0}
          max={20}
          step={0.5}
          value={look.grout}
          aria-label="Grout width"
          onChange={(e) => change("grout", e.target.value)}
        />
      </label>
      <label>
        Grout colour
        <input type="color" value={look.groutColor} onChange={(e) => change("groutColor", e.target.value)} />
      </label>
      <label>
        Roughness <output>{fixed(look.roughness)}</output>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={look.roughness}
          aria-label="Roughness, glossy to matte"
          onChange={(e) => change("roughness", e.target.value)}
        />
      </label>
      <label>
        Luster (metallic sheen) <output>{fixed(look.luster)}</output>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={look.luster}
          onChange={(e) => change("luster", e.target.value)}
        />
      </label>
      <label>
        Brightness <output>{fixed(look.brightness)}</output>
        <input
          type="range"
          min={0.2}
          max={2}
          step={0.01}
          value={look.brightness}
          onChange={(e) => change("brightness", e.target.value)}
        />
      </label>
      <div className="viewBtns">
        <button
          type="button"
          className="pill dark"
          onClick={() => (ready ? connection.send(message(look)) : setStatus("Pick a picture first."))}
        >
          Put on the walls
        </button>
        <button type="button" className="pill" onClick={() => connection.send({ type: "tile", on: false })}>
          Back to the catalogue tile
        </button>
      </div>
      <p className="note" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
