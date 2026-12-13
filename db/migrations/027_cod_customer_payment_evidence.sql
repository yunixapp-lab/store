-- 027: add customer transfer proof to private delivery evidence.
ALTER TABLE delivery_evidence DROP CONSTRAINT IF EXISTS delivery_evidence_evidence_type_check;
ALTER TABLE delivery_evidence ADD CONSTRAINT delivery_evidence_evidence_type_check
  CHECK (evidence_type IN ('advance_transfer','device_pickup','technician_handover','technician_receipt','ready_device_pickup','customer_delivery','customer_payment','store_settlement'));
INSERT INTO schema_migrations(version) VALUES ('027_cod_customer_payment_evidence')
ON CONFLICT (version) DO NOTHING;
