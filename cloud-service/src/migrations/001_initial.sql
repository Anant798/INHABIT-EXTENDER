CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE customers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text NOT NULL, username_norm text NOT NULL UNIQUE,
 display_name text NOT NULL, email text, email_verified_at timestamptz, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','disabled')),
 password_hash text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((status='active' AND password_hash IS NOT NULL) OR status<>'active')
);
CREATE TABLE showrooms(id uuid PRIMARY KEY, name text NOT NULL, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE showroom_devices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), showroom_id uuid NOT NULL REFERENCES showrooms(id), name text NOT NULL,
 credential_hash text NOT NULL UNIQUE, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz);
CREATE TABLE showroom_staff(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), showroom_id uuid NOT NULL REFERENCES showrooms(id), staff_subject text NOT NULL,
 role text NOT NULL CHECK(role IN ('manager','designer','viewer')), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(showroom_id,staff_subject));
CREATE TABLE customer_showroom_links(customer_id uuid NOT NULL REFERENCES customers(id), showroom_id uuid NOT NULL REFERENCES showrooms(id),
 local_customer_id text NOT NULL, state text NOT NULL CHECK(state IN ('pending','linked','conflict','disabled')), actor text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(showroom_id,local_customer_id), UNIQUE(customer_id,showroom_id,local_customer_id));
CREATE TABLE templates(id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES customers(id), origin_showroom_id uuid NOT NULL REFERENCES showrooms(id),
 local_template_id text NOT NULL, name text NOT NULL, choices jsonb NOT NULL, product_snapshot jsonb NOT NULL, preview_images jsonb NOT NULL DEFAULT '[]',
 revision integer NOT NULL CHECK(revision>0), created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, UNIQUE(origin_showroom_id,local_template_id));
CREATE INDEX templates_customer_recent ON templates(customer_id,updated_at DESC);
CREATE TABLE template_products(id uuid PRIMARY KEY, template_id uuid NOT NULL REFERENCES templates(id) ON DELETE CASCADE, category text NOT NULL,
 option_value text NOT NULL, product_snapshot jsonb NOT NULL, UNIQUE(template_id,category));
CREATE FUNCTION rebuild_template_products() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item record;
BEGIN
 DELETE FROM template_products WHERE template_id=NEW.id;
 FOR item IN SELECT key,value FROM jsonb_each(NEW.product_snapshot) LOOP
  INSERT INTO template_products(id,template_id,category,option_value,product_snapshot)
  VALUES(gen_random_uuid(),NEW.id,item.key,coalesce(NEW.choices->>item.key,item.value->>'value',item.key),item.value);
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER templates_products_sync AFTER INSERT OR UPDATE OF choices,product_snapshot ON templates
 FOR EACH ROW EXECUTE FUNCTION rebuild_template_products();
CREATE TABLE account_activations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX account_activations_customer ON account_activations(customer_id,expires_at);
CREATE TABLE contact_verifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE customer_claims(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX customer_claims_customer ON customer_claims(customer_id,expires_at);
CREATE TABLE auth_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 token_hash bytea NOT NULL UNIQUE, csrf_hash bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 revoked_at timestamptz, last_seen_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX auth_sessions_customer ON auth_sessions(customer_id,expires_at);
CREATE TABLE auth_attempts(username_norm text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, locked_until timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE sync_events(id uuid PRIMARY KEY, showroom_id uuid NOT NULL REFERENCES showrooms(id), device_id uuid NOT NULL REFERENCES showroom_devices(id),
 event_type text NOT NULL CHECK(event_type IN ('customer.created','template.upserted','template.deleted','customer.linked')), payload jsonb NOT NULL,
 payload_hash text NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), result jsonb NOT NULL);
CREATE TABLE template_tombstones(origin_showroom_id uuid NOT NULL REFERENCES showrooms(id),local_template_id text NOT NULL,revision integer NOT NULL,
 deleted_at timestamptz NOT NULL,PRIMARY KEY(origin_showroom_id,local_template_id));
CREATE TABLE audit_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), showroom_id uuid REFERENCES showrooms(id), customer_id uuid REFERENCES customers(id),
 template_id uuid REFERENCES templates(id), actor text NOT NULL, action text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations(version) VALUES(1) ON CONFLICT DO NOTHING;
