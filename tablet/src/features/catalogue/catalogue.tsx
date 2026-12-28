// The catalogue on the phone: the ready-made designs (Mockups), then a card per fitting (its models as rows, then its finishes, and the commode's lid
// colours) and a card each for the wall tiles, the lighting (each mood's colour and brightness, and a table of its
// lights) and the shower frame. A tap sends {"type":"set"}; what's in the room is ticked once the server's state has
// arrived (every screen sees the same).
import { useState, type ReactNode } from "react";
import { useConnection, useRoom } from "../../core/context";
import {
  associateStoreTemplate,
  claimStoreCustomer,
  createStoreCustomer,
  issueStoreActivation,
  listStoreCustomers,
  publishStoreTemplate,
  saveTemplate,
  type StoreCustomer,
} from "../../core/api";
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
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [manage] = useState(false);
  const [customers, setCustomers] = useState<StoreCustomer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [claim, setClaim] = useState("");
  const [activation, setActivation] = useState("");
  const [customerMessage, setCustomerMessage] = useState("");
  const [customerBusy, setCustomerBusy] = useState(false);
  async function save() {
    if (saving || !synced) return;
    setSaving(true);
    setMessage("");
    try {
      const complete = Object.fromEntries(
        Object.keys(catalogue).map((k) => [
          k,
          (choices as Record<string, string>)[k] ?? catalogue[k as keyof Catalogue][0].value,
        ]),
      );
      const saved = await saveTemplate(name, complete);
      setTemplateId(saved.id);
      setName("");
      setPublishing(true);
      try {
        await publishStoreTemplate(saved.id);
        setMessage("Template saved locally and queued for Showcase.");
      } catch (publishError) {
        setMessage(`Saved locally. Cloud publication could not be queued: ${publishError instanceof Error ? publishError.message : "Please try again."}`);
      } finally {
        setPublishing(false);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save template.");
    } finally {
      setSaving(false);
    }
  }
  async function loadCustomers() {
    setCustomerMessage("");
    try {
      const list = await listStoreCustomers();
      setCustomers(list);
      if (!customerId && list[0]) setCustomerId(list[0].id);
    } catch (e) {
      setCustomerMessage(e instanceof Error ? e.message : "Customer records are unavailable from this network.");
    }
  }
  async function associate(customer: StoreCustomer) {
    if (!templateId) return;
    setCustomerBusy(true);
    setCustomerMessage("");
    try {
      await associateStoreTemplate(templateId, customer.id);
      setCustomerMessage(
        `Design associated with ${customer.name}. It will sync when the cloud connection is available.`,
      );
    } catch (e) {
      setCustomerMessage(e instanceof Error ? e.message : "Could not associate design.");
    } finally {
      setCustomerBusy(false);
    }
  }
  async function createAndAssociate() {
    setCustomerBusy(true);
    setCustomerMessage("");
    try {
      const customer = await createStoreCustomer(customerName, customerEmail);
      setCustomers((current) => [customer, ...current]);
      setCustomerId(customer.id);
      await associateStoreTemplate(templateId, customer.id);
      setCustomerMessage(`Customer ${customer.name} created and design associated. Username: ${customer.username}.`);
      setCustomerName("");
      setCustomerEmail("");
    } catch (e) {
      setCustomerMessage(e instanceof Error ? e.message : "Could not create customer.");
    } finally {
      setCustomerBusy(false);
    }
  }
  async function linkCustomer() {
    if (!customerId) return;
    const customer = customers.find((item) => item.id === customerId);
    if (
      !customer ||
      !window.confirm(
        `Link ${customer.name} to the account claim the customer just presented? This will sync their associated designs to that account.`,
      )
    )
      return;
    setCustomerBusy(true);
    setCustomerMessage("");
    try {
      await claimStoreCustomer(customerId, claim);
      setClaim("");
      await loadCustomers();
      setCustomerMessage("Customer account linked. Associated designs will sync to their account.");
    } catch (e) {
      setCustomerMessage(e instanceof Error ? e.message : "Could not link customer account.");
    } finally {
      setCustomerBusy(false);
    }
  }
  async function generateActivation() {
    if (!customerId) return;
    setCustomerBusy(true);
    setCustomerMessage("");
    try {
      const result = await issueStoreActivation(customerId);
      setActivation(`${result.username}\n${result.activation_credential}`);
      setCustomerMessage("One-time activation credential. Give it to the customer now; it will not be shown again.");
    } catch (e) {
      setCustomerMessage(e instanceof Error ? e.message : "Account activation is not ready yet.");
    } finally {
      setCustomerBusy(false);
    }
  }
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
        <label>
          Save current design{" "}
          <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Template name" />
        </label>
        <button type="button" className="pill" disabled={!synced || saving || !name.trim()} onClick={() => void save()}>
          {saving ? "Saving…" : "Save Template"}
        </button>
        {message && <p role="status">{message}</p>}
        {templateId && (
          <button
            type="button"
            className="pill"
            disabled={publishing}
            onClick={() => void publishStoreTemplate(templateId).then(() => setMessage("Template publication queued for Showcase.")).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not queue template publication."))}
          >
            {publishing ? "Publishing…" : "Publish to Showcase"}
          </button>
        )}
      </div>
      {import.meta.env.DEV && import.meta.env.VITE_CUSTOMER_PHASE === "enabled" && manage && templateId && (
        <div className="templateSave">
          <h3>Associate this design</h3>
          <label>
            Existing local customer
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">Choose customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · {customer.account_state}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="pill"
            disabled={!customerId || customerBusy}
            onClick={() => {
              const customer = customers.find((item) => item.id === customerId);
              if (customer) void associate(customer);
            }}
          >
            Associate saved design
          </button>
          <label>
            New customer name
            <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={160} />
          </label>
          <label>
            Customer email (optional)
            <input
              type="email"
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              maxLength={320}
            />
          </label>
          <button
            type="button"
            className="pill"
            disabled={!customerName.trim() || customerBusy}
            onClick={() => void createAndAssociate()}
          >
            Create customer and associate
          </button>
          <label>
            Existing account claim code
            <input
              value={claim}
              onChange={(event) => setClaim(event.target.value)}
              maxLength={43}
              placeholder="Customer generates this in Showcase"
            />
          </label>
          <button
            type="button"
            className="pill"
            disabled={!customerId || claim.length !== 43 || customerBusy}
            onClick={() => void linkCustomer()}
          >
            Link to existing account
          </button>
          <button
            type="button"
            className="pill"
            disabled={!customerId || customerBusy}
            onClick={() => void generateActivation()}
          >
            Issue one-time activation credential
          </button>
          {activation && <pre role="status">{activation}</pre>}
          {customerMessage && <p role="status">{customerMessage}</p>}
        </div>
      )}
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
