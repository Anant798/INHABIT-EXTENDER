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
const IDENTITY_SYNC_MIGRATION = `ALTER TABLE customers ADD COLUMN username TEXT;
ALTER TABLE customers ADD COLUMN global_customer_id TEXT;
ALTER TABLE customers ADD COLUMN account_state TEXT NOT NULL DEFAULT 'local_pending' CHECK(account_state IN ('local_pending','activation_pending','linked','conflict','disabled'));
ALTER TABLE customers ADD COLUMN sync_eligible INTEGER NOT NULL DEFAULT 0 CHECK(sync_eligible IN (0,1));
ALTER TABLE templates ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);
CREATE UNIQUE INDEX customers_showroom_username ON customers(showroom_id,username) WHERE username IS NOT NULL;
CREATE TABLE sync_outbox (
 id TEXT PRIMARY KEY, event_type TEXT NOT NULL CHECK(event_type IN ('customer.created','customer.linked','template.upserted','template.deleted')),
 entity_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), created_at TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, acknowledged_at TEXT, last_error TEXT
);
CREATE INDEX sync_outbox_pending ON sync_outbox(acknowledged_at,next_attempt_at,created_at);
CREATE TRIGGER customer_new_sync_eligible AFTER INSERT ON customers BEGIN
 UPDATE customers SET sync_eligible=1 WHERE id=NEW.id;
END;
CREATE TRIGGER customer_template_sync AFTER INSERT ON customer_templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(substr(hex(randomblob(16)),1,8)||'-'||substr(hex(randomblob(16)),9,4)||'-'||substr(hex(randomblob(16)),13,4)||'-'||substr(hex(randomblob(16)),17,4)||'-'||substr(hex(randomblob(16)),21,12)),'customer.created',c.id,
 json_object('local_customer_id',c.id,'username',coalesce(c.username,'inhabit-'||substr(replace(c.id,'-',''),1,12)),'display_name',c.name,'email',c.email),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customers c WHERE c.id=NEW.customer_id AND c.global_customer_id IS NULL AND c.sync_eligible=1;
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',t.id,
 json_object('local_template_id',t.id,'template_id',t.id,'local_customer_id',c.id,'revision',t.revision,'name',t.name,'choices',json(t.choices),'product_snapshot',json(t.product_snapshot),'preview_images',json(t.preview_images),'created_at',t.created_at,'updated_at',t.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM templates t JOIN customers c ON c.id=NEW.customer_id WHERE t.id=NEW.template_id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_update AFTER UPDATE OF name,choices,product_snapshot,preview_images,revision ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',NEW.id,
 json_object('local_template_id',NEW.id,'template_id',NEW.id,'local_customer_id',c.id,'revision',NEW.revision,'name',NEW.name,'choices',json(NEW.choices),'product_snapshot',json(NEW.product_snapshot),'preview_images',json(NEW.preview_images),'created_at',NEW.created_at,'updated_at',NEW.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customer_templates ct JOIN customers c ON c.id=ct.customer_id WHERE ct.template_id=NEW.id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_delete BEFORE DELETE ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.deleted',OLD.id,json_object('template_id',OLD.id,'revision',OLD.revision+1),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE EXISTS(SELECT 1 FROM customer_templates WHERE template_id=OLD.id);
END;`;

const PUBLIC_TEMPLATE_MIGRATION = `
ALTER TABLE templates ADD COLUMN published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1));
DROP TRIGGER customer_template_sync;
DROP TRIGGER template_sync_update;
DROP TRIGGER template_sync_delete;
DROP INDEX sync_outbox_pending;
ALTER TABLE sync_outbox RENAME TO sync_outbox_v4;
CREATE TABLE sync_outbox (
 id TEXT PRIMARY KEY, event_type TEXT NOT NULL CHECK(event_type IN ('customer.created','customer.linked','template.upserted','template.deleted','template.publish','template.unpublish')),
 entity_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), created_at TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, acknowledged_at TEXT, last_error TEXT
);
INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,attempts,next_attempt_at,acknowledged_at,last_error)
 SELECT id,event_type,entity_id,payload,created_at,attempts,next_attempt_at,acknowledged_at,last_error FROM sync_outbox_v4;
DROP TABLE sync_outbox_v4;
CREATE INDEX sync_outbox_pending ON sync_outbox(acknowledged_at,next_attempt_at,created_at);
CREATE TRIGGER customer_template_sync AFTER INSERT ON customer_templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(substr(hex(randomblob(16)),1,8)||'-'||substr(hex(randomblob(16)),9,4)||'-'||substr(hex(randomblob(16)),13,4)||'-'||substr(hex(randomblob(16)),17,4)||'-'||substr(hex(randomblob(16)),21,12)),'customer.created',c.id,
 json_object('local_customer_id',c.id,'username',coalesce(c.username,'inhabit-'||substr(replace(c.id,'-',''),1,12)),'display_name',c.name,'email',c.email),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customers c WHERE c.id=NEW.customer_id AND c.global_customer_id IS NULL AND c.sync_eligible=1;
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',t.id,
 json_object('local_template_id',t.id,'template_id',t.id,'local_customer_id',c.id,'revision',t.revision,'name',t.name,'choices',json(t.choices),'product_snapshot',json(t.product_snapshot),'preview_images',json(t.preview_images),'created_at',t.created_at,'updated_at',t.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM templates t JOIN customers c ON c.id=NEW.customer_id WHERE t.id=NEW.template_id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_update AFTER UPDATE OF name,choices,product_snapshot,preview_images,revision ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',NEW.id,
 json_object('local_template_id',NEW.id,'template_id',NEW.id,'local_customer_id',c.id,'revision',NEW.revision,'name',NEW.name,'choices',json(NEW.choices),'product_snapshot',json(NEW.product_snapshot),'preview_images',json(NEW.preview_images),'created_at',NEW.created_at,'updated_at',NEW.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customer_templates ct JOIN customers c ON c.id=ct.customer_id WHERE ct.template_id=NEW.id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_delete BEFORE DELETE ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.deleted',OLD.id,json_object('template_id',OLD.id,'revision',OLD.revision+1),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE EXISTS(SELECT 1 FROM customer_templates WHERE template_id=OLD.id);
END;
`;

// Repair triggers left bound to the temporary sync_outbox_v4 table by older installs of migration 5.
// SQLite rewrites trigger references when a table is renamed, so these need to be recreated after the
// replacement table exists. This migration only changes trigger definitions; it preserves all stored rows.
const OUTBOX_TRIGGER_REPAIR_MIGRATION = `
DROP TRIGGER IF EXISTS customer_template_sync;
DROP TRIGGER IF EXISTS template_sync_update;
DROP TRIGGER IF EXISTS template_sync_delete;
CREATE TRIGGER customer_template_sync AFTER INSERT ON customer_templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(substr(hex(randomblob(16)),1,8)||'-'||substr(hex(randomblob(16)),9,4)||'-'||substr(hex(randomblob(16)),13,4)||'-'||substr(hex(randomblob(16)),17,4)||'-'||substr(hex(randomblob(16)),21,12)),'customer.created',c.id,
 json_object('local_customer_id',c.id,'username',coalesce(c.username,'inhabit-'||substr(replace(c.id,'-',''),1,12)),'display_name',c.name,'email',c.email),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customers c WHERE c.id=NEW.customer_id AND c.global_customer_id IS NULL AND c.sync_eligible=1;
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',t.id,
 json_object('local_template_id',t.id,'template_id',t.id,'local_customer_id',c.id,'revision',t.revision,'name',t.name,'choices',json(t.choices),'product_snapshot',json(t.product_snapshot),'preview_images',json(t.preview_images),'created_at',t.created_at,'updated_at',t.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM templates t JOIN customers c ON c.id=NEW.customer_id WHERE t.id=NEW.template_id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_update AFTER UPDATE OF name,choices,product_snapshot,preview_images,revision ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.upserted',NEW.id,
 json_object('local_template_id',NEW.id,'template_id',NEW.id,'local_customer_id',c.id,'revision',NEW.revision,'name',NEW.name,'choices',json(NEW.choices),'product_snapshot',json(NEW.product_snapshot),'preview_images',json(NEW.preview_images),'created_at',NEW.created_at,'updated_at',NEW.updated_at),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM customer_templates ct JOIN customers c ON c.id=ct.customer_id WHERE ct.template_id=NEW.id AND (c.global_customer_id IS NOT NULL OR c.sync_eligible=1);
END;
CREATE TRIGGER template_sync_delete BEFORE DELETE ON templates BEGIN
 INSERT INTO sync_outbox(id,event_type,entity_id,payload,created_at,next_attempt_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(2))||'-'||hex(randomblob(6))),'template.deleted',OLD.id,json_object('template_id',OLD.id,'revision',OLD.revision+1),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE EXISTS(SELECT 1 FROM customer_templates WHERE template_id=OLD.id);
END;
`;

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
  const identityMigration = db.prepare("SELECT version FROM schema_migrations WHERE version = 4").get();
  if (!identityMigration) db.transaction(() => {
    db.exec(IDENTITY_SYNC_MIGRATION);
    db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (4,?)").run(new Date().toISOString());
  })();
  const publicTemplateMigration = db.prepare("SELECT version FROM schema_migrations WHERE version = 5").get();
  if (!publicTemplateMigration) db.transaction(() => {
    db.exec(PUBLIC_TEMPLATE_MIGRATION);
    db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (5,?)").run(new Date().toISOString());
  })();
  const outboxTriggerRepair = db.prepare("SELECT version FROM schema_migrations WHERE version = 6").get();
  if (!outboxTriggerRepair) db.transaction(() => {
    db.exec(OUTBOX_TRIGGER_REPAIR_MIGRATION);
    db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (6,?)").run(new Date().toISOString());
  })();
  const outboxEligibilityRepair = db.prepare("SELECT version FROM schema_migrations WHERE version = 7").get();
  if (!outboxEligibilityRepair) db.transaction(() => {
    const customerColumns = db.pragma("table_info(customers)") as Array<{ name: string }>;
    if (!customerColumns.some((column) => column.name === "sync_eligible")) {
      db.exec("ALTER TABLE customers ADD COLUMN sync_eligible INTEGER NOT NULL DEFAULT 0 CHECK(sync_eligible IN (0,1))");
    }
    db.exec("DROP TRIGGER IF EXISTS customer_new_sync_eligible; CREATE TRIGGER customer_new_sync_eligible AFTER INSERT ON customers BEGIN UPDATE customers SET sync_eligible=1 WHERE id=NEW.id; END;");
    db.exec(OUTBOX_TRIGGER_REPAIR_MIGRATION);
    db.prepare("INSERT INTO schema_migrations(version,applied_at) VALUES (7,?)").run(new Date().toISOString());
  })();
  const showroom = db.prepare("SELECT id FROM showrooms ORDER BY created_at LIMIT 1").get() as { id: string } | undefined;
  if (!showroom) throw new Error("Local showroom identity is missing; database was preserved.");
  return { db, showroomId: showroom.id };
}

export function shareTokenHash(token: string): string { return createHash("sha256").update(token).digest("hex"); }
