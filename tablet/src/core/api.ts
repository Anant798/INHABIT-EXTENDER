// The pages' HTTP calls to the control server (same host). Only core/ talks to the network.
import type { Catalogue, ErrorBody, LightingSchedule, Mockups, TileUpload, VoiceError, VoiceReply } from "./messages";

/** The floor plan's geometry (blender/export_room.py), read fresh each time: a re-exported room shows straight
 * away. Its shape is plan.js's business, so it stays unknown here. */
export async function fetchPlan(now: number): Promise<unknown> {
  const r = await fetch(`/assets/plan.json?${now}`);
  return r.json();
}

export async function fetchCatalogue(): Promise<Catalogue> {
  const r = await fetch("/catalogue");
  return (await r.json()) as Catalogue;
}

/** The lighting moods' colours and the lumens and lux of every light (tablet/assets/lighting.json, written by the
 * level build). Rejects when it can't be had. */
export async function fetchLighting(): Promise<LightingSchedule> {
  const r = await fetch("/assets/lighting.json");
  if (!r.ok) throw new Error(`lighting.json: ${r.status}`);
  return (await r.json()) as LightingSchedule;
}

/** The ready-made designs of the Mockups card (GET /mockups). Rejects when they can't be had (an older server). */
export async function fetchMockups(): Promise<Mockups> {
  const r = await fetch("/mockups");
  if (!r.ok) throw new Error(`mockups: ${r.status}`);
  return (await r.json()) as Mockups;
}

export async function saveTemplate(name: string, choices: Record<string, string>): Promise<{ id: string }> {
  const r = await fetch("/templates", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, choices }),
  });
  if (!r.ok) {
    const body = (await r.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Save failed (${r.status}).`);
  }
  return (await r.json()) as { id: string };
}

export async function publishStoreTemplate(templateId: string): Promise<{ id: string; revision: number; state: "queued" }> {
  const r = await fetch(`/templates/${encodeURIComponent(templateId)}/publish`, { method: "POST" });
  const data = (await r.json().catch(() => null)) as { id?: string; revision?: number; state?: string; error?: string } | null;
  if (!r.ok || !data || data.state !== "queued" || typeof data.revision !== "number") {
    throw new Error(data?.error ?? `Publish could not be queued (${r.status}).`);
  }
  return { id: data.id ?? templateId, revision: data.revision, state: "queued" };
}

export interface StoreCustomer {
  id: string;
  name: string;
  email: string | null;
  username: string | null;
  global_customer_id: string | null;
  account_state: string;
}
async function customerRequest<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok) throw new Error(data?.error ?? `Customer operation failed (${r.status}).`);
  return data as T;
}
export function listStoreCustomers(): Promise<StoreCustomer[]> {
  return customerRequest("/customers");
}
export function createStoreCustomer(name: string, email: string): Promise<StoreCustomer> {
  return customerRequest("/customers", "POST", { name, email: email || undefined });
}
export function associateStoreTemplate(templateId: string, customerId: string): Promise<void> {
  return customerRequest(`/templates/${encodeURIComponent(templateId)}/customer`, "POST", { customer_id: customerId });
}
export function claimStoreCustomer(customerId: string, claimToken: string): Promise<{ account_state: string }> {
  return customerRequest(`/customers/${encodeURIComponent(customerId)}/claim`, "POST", { claim_token: claimToken });
}
export function issueStoreActivation(
  customerId: string,
): Promise<{ username: string; activation_credential: string; expires_in: number }> {
  return customerRequest(`/customers/${encodeURIComponent(customerId)}/activation`, "POST", {});
}

/** What POST /voice answered: its reply, or its error with the status. Rejects when the server can't be reached
 * or the answer isn't JSON. */
export type VoiceAnswer = { ok: true; reply: VoiceReply } | { ok: false; status: number; error?: VoiceError["error"] };

/** A sentence (JSON `{text, session}`) or a stretch of speech (a WAV) for the voice rules. `session` says which phone
 * is talking (its open question); `ambient` marks speech the mic heard by itself, which the server may ignore. */
export async function postVoice(
  body: string | Blob,
  type: string,
  session: string,
  ambient: boolean,
  direct = false,
): Promise<VoiceAnswer> {
  const headers: Record<string, string> = { "Content-Type": type, "X-Session": session };
  // `direct`: heard by the always-on mic just after the visitor tapped it, so the sentence is for the system.
  if (ambient) headers["X-Listen"] = direct ? "direct" : "ambient";
  const res = await fetch("/voice", { method: "POST", headers, body });
  const data: unknown = await res.json();
  if (res.ok) return { ok: true, reply: data as VoiceReply };
  return { ok: false, status: res.status, error: (data as Partial<VoiceError> | null)?.error };
}

/** A picture of one tile for the Tile studio (POST /tile-image): its version, or the server's sentence why not.
 * Rejects when the server can't be reached or the answer isn't JSON. */
export type TileAnswer = { ok: true; v: number } | { ok: false; message: string };

export async function postTileImage(picture: Blob): Promise<TileAnswer> {
  const res = await fetch("/tile-image", { method: "POST", headers: { "Content-Type": picture.type }, body: picture });
  const data: unknown = await res.json();
  if (res.ok) return { ok: true, v: (data as TileUpload).v };
  return { ok: false, message: (data as Partial<ErrorBody> | null)?.message ?? "The picture was refused." };
}
