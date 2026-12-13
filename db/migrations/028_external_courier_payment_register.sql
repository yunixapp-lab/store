-- 028: Registro administrativo de pagos a mandaditos externos
-- Aditivo: conserva intacto el historial COD existente.
CREATE TABLE IF NOT EXISTS delivery_courier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES repair_delivery_assignments(id) ON DELETE RESTRICT,
  repair_order_id uuid NOT NULL REFERENCES repair_orders(id) ON DELETE RESTRICT,
  courier_name_snapshot text NOT NULL CHECK (length(trim(courier_name_snapshot)) BETWEEN 2 AND 120),
  courier_phone_snapshot text,
  amount_mxn numeric(12,2) NOT NULL CHECK (amount_mxn > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('cash','transfer')),
  payment_reference text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  recorded_by uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_courier_payment_reference_check
    CHECK (payment_method <> 'transfer' OR NULLIF(trim(payment_reference),'') IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_delivery_courier_payments_assignment
  ON delivery_courier_payments(assignment_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_delivery_courier_payments_order
  ON delivery_courier_payments(repair_order_id, paid_at DESC);
