ALTER TABLE templates
  ALTER COLUMN customer_id DROP NOT NULL;

ALTER TABLE templates
  ADD COLUMN published boolean NOT NULL DEFAULT false;

DROP INDEX templates_customer_recent;
CREATE INDEX templates_customer_recent
  ON templates(customer_id, updated_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE INDEX templates_public_recent
  ON templates(updated_at DESC, id)
  WHERE published = true AND customer_id IS NULL;

ALTER TABLE sync_events DROP CONSTRAINT sync_events_event_type_check;
ALTER TABLE sync_events ADD CONSTRAINT sync_events_event_type_check
  CHECK (event_type IN ('customer.created','template.upserted','template.deleted','customer.linked','template.published','template.unpublished'));
