// The catalogue on the phone: the ready-made designs (Mockups), then a card per fitting (its models as rows, then its finishes, and the commode's lid
// colours) and a card each for the wall tiles, the lighting (each mood's colour and brightness, and a table of its
// lights) and the shower frame. A tap sends {"type":"set"}; what's in the room is ticked once the server's state has
// arrived (every screen sees the same).
import { useState, type ReactNode } from "react";
import { useConnection, useRoom } from "../../core/context";
import { saveTemplate } from "../../core/api";
import type { Catalogue, CatalogueOption, LightingSchedule, Mockups } from "../../core/messages";
import { CHIP_SECTIONS, FITTINGS, chipTitle, chosen, dotBackground, lidNote, numbered, type Fitting } from "./fittings";
import { moodLine } from "./lighting";
import { LightingTable } from "./lighting-schedule";
import { mockupOn, mockupSets } from "./mockups";

export function Dot({ background }: { background: string | undefined }) {
  return <span className="dot" style={{ background }} />;
}

/** Whether `value` is the one in the room; undefined until the server's state has arrived (nothing ticked yet). While
 *  the Tile studio's own tile is on the walls, no catalogue wall tile is. */
function useSelected(catalogue: Catalogue) {
  const { synced, choices, tile } = useRoom();
  return (category: keyof Catalogue, value: string) =>
    synced ? !(category === "walltile" && tile.on) && chosen(catalogue, choices, category) === value : undefined;
}

/** A row of chips; `sub` gives a chip a second, smaller line (the lighting moods' colour and brightness). */
function ChipRow({
  catalogue,
  category,
  sub,
}: {
  catalogue: Catalogue;
  category: keyof Catalogue;
  sub?: (o: CatalogueOption) => string;
}) {
  const connection = useConnection();
  const selected = useSelected(catalogue);
  return (
    <div className="chips" role="group">
      {catalogue[category].map((o) => {
        const on = selected(category, o.value);
        return (
          <button
            key={o.value}
            type="button"
            className={["chip", sub && "two-line", on && "selected"].filter(Boolean).join(" ")}
            aria-pressed={on}
            title={chipTitle(o)}
            onClick={() => connection.send({ type: "set", category, value: o.value })}
          >
            <Dot background={dotBackground(category, o)} />
            {sub ? (
              <span>
                {o.name}
                <span className="sub">{sub(o)}</span>
              </span>
            ) : (
              o.name
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The colours of a separate lid (commodes D and E), under the fitting's finishes. */
function LidRow({ catalogue, fitting, lid }: { catalogue: Catalogue; fitting: Fitting; lid: keyof Catalogue }) {
  const note = lidNote(catalogue, fitting);
  if (note === null) return null;
  return (
    <>
      <p className="lidNote">{note}</p>
      <ChipRow catalogue={catalogue} category={lid} />
    </>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>
        {title}
        {note && <small>{note}</small>}
      </h2>
      {children}
    </section>
  );
}

/** The lighting moods, each with its colour and brightness, and the table of the mood in the room (once `schedule`,
 *  tablet/assets/lighting.json, is in). */
function LightingChips({ catalogue, schedule }: { catalogue: Catalogue; schedule: LightingSchedule | null }) {
  const { choices } = useRoom();
  return (
    <>
      <ChipRow catalogue={catalogue} category="lighting" sub={(o) => moodLine(o, schedule)} />
      {schedule && <LightingTable schedule={schedule} mood={chosen(catalogue, choices, "lighting")} />}
    </>
  );
}

/** The ready-made designs, "Mockup 1" to "Mockup 4": a tap sends every item of the design; ticked when the room is it. */
function MockupsCard({ catalogue, mockups }: { catalogue: Catalogue; mockups: Mockups }) {
  const connection = useConnection();
  const selected = useSelected(catalogue);
  const { choices, synced } = useRoom();
  const [name,setName]=useState(""); const [saving,setSaving]=useState(false); const [message,setMessage]=useState("");
  async function save() { if(saving||!synced)return; setSaving(true);setMessage(""); try { const complete=Object.fromEntries(Object.keys(catalogue).map(k=>[k,(choices as Record<string,string>)[k]??catalogue[k as keyof Catalogue][0].value])); await saveTemplate(name,complete);setMessage("Template saved.");setName(""); } catch(e) { setMessage(e instanceof Error?e.message:"Could not save template."); } finally {setSaving(false);} }
  return (
    <Card title="Mockups" note="four finished looks · tap one to apply it">
      <div className="chips">
        {mockups.map((m, i) => {
          const on = mockupOn(m, selected);
          return (
            <button
              key={m.name}
              type="button"
              className={on ? "chip selected" : "chip"}
              aria-pressed={on}
              onClick={() => mockupSets(m).forEach((msg) => connection.send(msg))}
            >
              {`Mockup ${i + 1}`}
            </button>
          );
        })}
      </div>
      <div className="templateSave">
        <label>Save current design <input value={name} maxLength={120} onChange={e=>setName(e.target.value)} placeholder="Template name" /></label>
        <button type="button" className="pill" disabled={!synced||saving||!name.trim()} onClick={save}>{saving?"Saving…":"Save Template"}</button>
        {message&&<p role="status">{message}</p>}
      </div>
    </Card>
  );
}

/** Every card; `onOpen` shows a fitting in 3D (the row has already put it in the room); `extras` go at the end of a
 *  fitting's or a chip card (the shower head's angle, the Tile studio); `lighting` is the lighting schedule and
 *  `mockups` the ready-made designs (their card comes first), each null until (or unless) it's in. */
export function CatalogueCards({
  catalogue,
  onOpen,
  extras = {},
  lighting = null,
  mockups = null,
}: {
  catalogue: Catalogue;
  onOpen: (fitting: Fitting, option: CatalogueOption) => void;
  extras?: Partial<Record<keyof Catalogue, ReactNode>>;
  lighting?: LightingSchedule | null;
  mockups?: Mockups | null;
}) {
  const connection = useConnection();
  const selected = useSelected(catalogue);
  return (
    <>
      {mockups && <MockupsCard catalogue={catalogue} mockups={mockups} />}
      {FITTINGS.map((f) => (
        <Card key={f.key} title={f.label} note={`${catalogue[f.key].length} models · tap one to see it in 3D`}>
          <div className="rows">
            {catalogue[f.key].map((opt) => {
              const on = selected(f.key, opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={on ? "row selected" : "row"}
                  aria-pressed={on}
                  onClick={() => {
                    connection.send({ type: "set", category: f.key, value: opt.value });
                    onOpen(f, opt);
                  }}
                >
                  <img alt="" loading="lazy" src={opt.image} />
                  <span className="t">
                    {/* "Tap 2 (Purist Wall-Mount Tap)": the number is easy to say; voice takes either. */}
                    <span className="name">
                      {`${numbered(catalogue, f, opt)} `}
                      <span className="real">{`(${opt.name})`}</span>
                    </span>
                    <span className="model">{`${opt.brand} ${opt.model} · ${opt.mount}`}</span>
                  </span>
                  <span className="go" />
                </button>
              );
            })}
          </div>
          <ChipRow catalogue={catalogue} category={f.finish} />
          {f.lid && <LidRow catalogue={catalogue} fitting={f} lid={f.lid} />}
          {extras[f.key]}
        </Card>
      ))}
      {CHIP_SECTIONS.map((c) => (
        <Card key={c.key} title={c.label}>
          {c.key === "lighting" ? (
            <LightingChips catalogue={catalogue} schedule={lighting} />
          ) : (
            <ChipRow catalogue={catalogue} category={c.key} />
          )}
          {extras[c.key]}
        </Card>
      ))}
    </>
  );
}
