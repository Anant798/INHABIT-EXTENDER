import Database from "better-sqlite3";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";

const MIGRATION = `CREATE TABLE showrooms (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE templates (
 id TEXT PRIMARY KEY, showroom_id TEXT NOT NULL REFERENCES showrooms(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120), choices TEXT NOT NULL CHECK(json_valid(choices)),
 product_snapshot TEXT NOT NULL CHECK(json_valid(product_snapshot)), preview_images TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(preview_images)),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE template_products (
 id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
 category TEXT NOT NULL, option_value TEXT NOT NULL, product_snapshot TEXT NOT NULL CHECK(json_valid(product_snapshot)),
 UNIQUE(template_id, category)
);
CREATE INDEX templates_showroom_updated ON templates(showroom_id, updated_at DESC);
CREATE INDEX template_products_template ON template_products(template_id);`;

const CUSTOMER_MIGRATION = `CREATE TABLE customers (
 id TEXT PRIMARY KEY, showroom_id TEXT NOT NULL REFERENCES showrooms(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160), email TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX customers_showroom_name ON customers(showroom_id,name);
CREATE TABLE customer_templates (
 customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 template_id TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL, PRIMARY KEY(customer_id,template_id), UNIQUE(template_id)
);
CREATE INDEX customer_templates_template ON customer_templates(template_id);
CREATE TABLE template_shares (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, template_id TEXT NOT NULL,
 token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, revoked_at TEXT,
 FOREIGN KEY(customer_id,template_id) REFERENCES customer_templates(customer_id,template_id) ON DELETE CASCADE
);
CREATE INDEX template_shares_customer ON template_shares(customer_id,revoked_at);
CREATE INDEX template_shares_template ON template_shares(template_id,revoked_at);`;
const SHARE_EXPIRY_MIGRATION = `ALTER TABLE template_shares ADD COLUMN expires_at TEXT;
UPDATE template_shares SET expires_at=strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+30 days') WHERE expires_at IS NULL;
CREATE INDEX template_shares_expiry ON template_shares(expires_at,revoked_at);`;

export function openTemplateDatabase(dataDir?: string) {
  const dir = dataDir ?? (process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "Inhabit")
    : path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "inhabit"));
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, "templates.sqlite3"));
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const applied = db.prepare("SELECT version FROM schema_migrations WHERE version = 1").get();
  if (!applied) {
    const tx = db.transaction(() => {
      db.exec(MIGRATION);
      const now = new Date().toISOString();
      db.prepare("INSERT INTO showrooms (id,name,created_at,updated_at) VALUES (?,?,?,?)").run(randomUUID(), "Local showroom", now, now);
      db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (1,?)").run(now);
    });
    tx();
  }
  const customerMigration = db.prepare("SELECT version FROM schema_migrations WHERE version = 2").get();
  if (!customerMigration) {
    db.transaction(() => {
      db.exec(CUSTOMER_MIGRATION);
      db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (2,?)").run(new Date().toISOString());
    })();
  }
  const expiryMigration = db.prepare("SELECT version FROM schema_migrations WHERE version = 3").get();
  if (!expiryMigration) db.transaction(() => {
    db.exec(SHARE_EXPIRY_MIGRATION);
    db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (3,?)").run(new Date().toISOString());
  })();
  const showroom = db.prepare("SELECT id FROM showrooms ORDER BY created_at LIMIT 1").get() as { id: string } | undefined;
  if (!showroom) throw new Error("Local showroom identity is missing; database was preserved.");
  return { db, showroomId: showroom.id };
}

export function shareTokenHash(token: string): string { return createHash("sha256").update(token).digest("hex"); }
