ALTER TABLE audit_events
  ADD CONSTRAINT audit_events_template_id_set_null_fkey
  FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL;

ALTER TABLE audit_events
  DROP CONSTRAINT audit_events_template_id_fkey;
