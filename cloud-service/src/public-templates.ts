import { createHash } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { pool, transaction } from "./db";

const CATEGORIES = [
  "tap", "commode", "washbasin", "showerhead", "walltile", "lighting",
  "tapfinish", "showerheadfinish", "commodefinish", "commodelidfinish",
  "washbasinfinish", "screenfinish",
] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET = /^\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const sha = (value: string): string => createHash("sha256").update(value).digest("hex");
type PublicTemplateInput = {
  name: string;
  choices: Record<string, string>;
  product_snapshot: Record<string, Record<string, unknown>>;
  preview_images: string[];
  revision: number;
  created_at: string;
  updated_at: string;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function param(req: Request, name: string): string {
  const value = req.params[name];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}
function parseTemplate(value: unknown): PublicTemplateInput | null {
  if (!record(value)) return null;
  const { name, choices, product_snapshot: snapshot, preview_images: previews, revision, created_at: createdAt, updated_at: updatedAt } = value;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) return null;
  if (!record(choices) || Object.keys(choices).length !== CATEGORIES.length || CATEGORIES.some((key) => typeof choices[key] !== "string")) return null;
  if (!record(snapshot) || Object.keys(snapshot).length !== CATEGORIES.length || CATEGORIES.some((key) => !record(snapshot[key]))) return null;
  if (!Array.isArray(previews) || previews.length > 6 || previews.some((image) => typeof image !== "string" || image.length > 512 || (image !== "/tile-image" && !ASSET.test(image)))) return null;
  if (!Number.isSafeInteger(revision) || (revision as number) < 1) return null;
  if (typeof createdAt !== "string" || Number.isNaN(Date.parse(createdAt)) || typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) return null;
  return { name: name.trim(), choices: choices as Record<string, string>, product_snapshot: snapshot as Record<string, Record<string, unknown>>, preview_images: previews as string[], revision: revision as number, created_at: createdAt, updated_at: updatedAt };
}
async function isTrustedDevice(req: Request, showroomId: string): Promise<boolean> {
  const token = req.get("x-inhabit-device") ?? "";
  if (token.length < 32 || token.length > 128) return false;
  const result = await pool.query("SELECT 1 FROM showroom_devices WHERE showroom_id=$1 AND credential_hash=$2 AND revoked_at IS NULL", [showroomId, sha(token)]);
  return result.rowCount === 1;
}
function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res, next).catch(next); };
}

export const publicTemplateRouter = Router();
publicTemplateRouter.get("/templates", asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT id,name,choices,product_snapshot,preview_images,created_at,updated_at FROM templates WHERE published=true AND customer_id IS NULL ORDER BY updated_at DESC,id",
  );
  res.json({ templates: result.rows });
}));
publicTemplateRouter.get("/templates/:id", asyncRoute(async (req, res) => {
  const id = param(req, "id");
  if (!UUID.test(id)) { res.status(404).json({ error: "Template not found." }); return; }
  const result = await pool.query(
    "SELECT id,name,choices,product_snapshot,preview_images,created_at,updated_at FROM templates WHERE id=$1 AND published=true AND customer_id IS NULL",
    [id],
  );
  if (!result.rows[0]) { res.status(404).json({ error: "Template not found." }); return; }
  res.json(result.rows[0]);
}));

publicTemplateRouter.put("/v1/showrooms/:showroomId/templates/:id", asyncRoute(async (req, res) => {
  const showroomId = param(req, "showroomId");
  const id = param(req, "id");
  if (!UUID.test(showroomId) || !UUID.test(id)) { res.status(400).json({ error: "Template identifier is invalid." }); return; }
  if (!await isTrustedDevice(req, showroomId)) { res.status(401).json({ error: "Device authentication required." }); return; }
  const input = parseTemplate(req.body);
  if (!input) { res.status(400).json({ error: "Template payload is invalid." }); return; }
  const result = await transaction(async (client) => {
    const tombstone = await client.query("SELECT revision FROM template_tombstones WHERE origin_showroom_id=$1 AND local_template_id=$2 FOR UPDATE", [showroomId, id]);
    if (tombstone.rows[0] && Number(tombstone.rows[0].revision) >= input.revision) return { stale: true };
    await client.query("DELETE FROM template_tombstones WHERE origin_showroom_id=$1 AND local_template_id=$2 AND revision<$3", [showroomId, id, input.revision]);
    const old = await client.query("SELECT id,revision,customer_id FROM templates WHERE origin_showroom_id=$1 AND local_template_id=$2 FOR UPDATE", [showroomId, id]);
    if (old.rows[0]?.customer_id) return { conflict: true };
    if (old.rows[0] && Number(old.rows[0].revision) >= input.revision) return { stale: true, id: old.rows[0].id };
    const saved = await client.query(
      "INSERT INTO templates(id,customer_id,origin_showroom_id,local_template_id,name,choices,product_snapshot,preview_images,revision,created_at,updated_at,published) VALUES($1,NULL,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9,$10,true) ON CONFLICT(origin_showroom_id,local_template_id) DO UPDATE SET name=excluded.name,choices=excluded.choices,product_snapshot=excluded.product_snapshot,preview_images=excluded.preview_images,revision=excluded.revision,updated_at=excluded.updated_at,published=true WHERE templates.customer_id IS NULL AND templates.revision<excluded.revision RETURNING id",
      [id, showroomId, id, input.name, JSON.stringify(input.choices), JSON.stringify(input.product_snapshot), JSON.stringify(input.preview_images), input.revision, input.created_at, input.updated_at],
    );
    if (!saved.rows[0]) throw Object.assign(new Error("Template is already owned by a private customer record."), { status: 409 });
    await client.query("INSERT INTO audit_events(showroom_id,template_id,actor,action) VALUES($1,$2,$3,'template.published')", [showroomId, id, "trusted-store-device"]);
    return { id, revision: input.revision, published: true };
  });
  if ("conflict" in result) { res.status(409).json({ error: "Template is already owned by a private customer record." }); return; }
  res.json(result);
}));

publicTemplateRouter.delete("/v1/showrooms/:showroomId/templates/:id", asyncRoute(async (req, res) => {
  const showroomId = param(req, "showroomId");
  const id = param(req, "id");
  if (!UUID.test(showroomId) || !UUID.test(id)) { res.status(400).json({ error: "Template identifier is invalid." }); return; }
  if (!await isTrustedDevice(req, showroomId)) { res.status(401).json({ error: "Device authentication required." }); return; }
  const revision = req.body?.revision;
  if (!Number.isSafeInteger(revision) || revision < 1) { res.status(400).json({ error: "Unpublish revision is invalid." }); return; }
  const result = await transaction(async (client) => {
    const row = await client.query("SELECT id,revision FROM templates WHERE origin_showroom_id=$1 AND local_template_id=$2 FOR UPDATE", [showroomId, id]);
    if (!row.rows[0]) return { unpublished: true, missing: true };
    if (Number(row.rows[0].revision) >= revision) return { unpublished: !row.rows[0].published, stale: true };
    await client.query("UPDATE templates SET published=false,revision=$1,updated_at=now() WHERE id=$2", [revision, row.rows[0].id]);
    await client.query("INSERT INTO audit_events(showroom_id,template_id,actor,action) VALUES($1,$2,$3,'template.unpublished')", [showroomId, row.rows[0].id, "trusted-store-device"]);
    return { unpublished: true, revision };
  });
  res.json(result);
}));
