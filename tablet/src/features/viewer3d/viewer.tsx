// One fitting in 3D, full screen: drag to turn it, pinch to zoom, pick its finish (sent to the room at once), and
// "Put this in the room" when it isn't already. Opened from a catalogue row; Close takes it away.
import { useEffect, useRef, useState } from "react";
import { useConnection, useRoom } from "../../core/context";
import type { Catalogue, CatalogueOption } from "../../core/messages";
import { Dot, chosen, numbered, type Fitting } from "../catalogue";
import { loadModelScript, type InhabitModelScript } from "./model-script";
import { ModelStage } from "./model-stage";

/** Arrow keys turn the model this far. */
export const KEY_TURN = 15;

export function FittingViewer({
  catalogue,
  fitting: f,
  option: opt,
  onClose,
  load = loadModelScript,
}: {
  catalogue: Catalogue;
  fitting: Fitting;
  option: CatalogueOption;
  onClose: () => void;
  /** For tests: the viewer script's stand-in. */
  load?: () => Promise<InhabitModelScript>;
}) {
  const connection = useConnection();
  const { choices } = useRoom();
  const spin = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [stage, setStage] = useState<ModelStage | null>(null);
  const [loading, setLoading] = useState(false);

  // The finish shown: the room's when it opens; then the last one picked, here (it shows before the server's answer)
  // or from any screen (every set of this finish, even one repeating the room's value).
  const [finish, setFinish] = useState(() => chosen(catalogue, choices, f.finish));
  useEffect(
    () =>
      connection.subscribe((msg) => {
        if (msg.type === "set" && msg.category === f.finish) setFinish(msg.value);
      }),
    [connection, f.finish],
  );
  const inRoom = chosen(catalogue, choices, f.key) === opt.value;

  useEffect(() => {
    if (!spin.current) return;
    const s = new ModelStage(spin.current, load, setLoading);
    setStage(s);
    close.current?.focus();
    return () => s.close();
  }, [load]);

  useEffect(() => {
    void stage?.show(f.key, opt.value, finish);
  }, [stage, f.key, opt.value, finish]);

  return (
    <div id="viewer" role="dialog" aria-modal="true" aria-labelledby="viewerName">
      <div className="bar">
        <strong id="viewerTitle">{f.label}</strong>
        <button type="button" id="viewerClose" ref={close} onClick={onClose}>
          Close
        </button>
      </div>
      <div
        id="spin"
        ref={spin}
        className={loading ? "loading" : undefined}
        role="img"
        aria-label="The fitting in 3D: drag to turn it, pinch to zoom, arrow keys turn it"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          if (stage?.turn(e.key === "ArrowLeft" ? -KEY_TURN : KEY_TURN)) e.preventDefault();
        }}
      >
        <div className="hint">Drag to turn · pinch to zoom</div>
      </div>
      <div className="info">
        <div className="name" id="viewerName" style={{ fontSize: "20px", fontWeight: 600 }}>
          {`${numbered(catalogue, f, opt)} (${opt.name})`}
        </div>
        <div className="model" id="viewerModel">{`${opt.brand} ${opt.model} · ${opt.label}`}</div>
      </div>
      <div className="chips" id="viewerFinishes" role="group" aria-label="Finish">
        {catalogue[f.finish].map((o) => (
          <button
            key={o.value}
            type="button"
            className={o.value === finish ? "chip selected" : "chip"}
            onClick={() => {
              connection.send({ type: "set", category: f.finish, value: o.value });
              setFinish(o.value);
            }}
          >
            <Dot background={o.swatch} />
            {o.name}
          </button>
        ))}
      </div>
      <div className="actions">
        <button
          type="button"
          className="pill dark"
          id="viewerUse"
          disabled={inRoom}
          onClick={() => connection.send({ type: "set", category: f.key, value: opt.value })}
        >
          {inRoom ? "✓ In the room" : "Put this in the room"}
        </button>
      </div>
    </div>
  );
}
