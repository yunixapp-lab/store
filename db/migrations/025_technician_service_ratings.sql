-- Customer feedback for completed technical service orders.
-- Additive only: does not modify existing orders or payment records.
CREATE TABLE IF NOT EXISTS technician_service_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_order_id uuid NOT NULL UNIQUE REFERENCES repair_orders(id) ON DELETE RESTRICT,
  customer_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  technician_user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  overall_score smallint NOT NULL CHECK (overall_score BETWEEN 1 AND 5),
  workmanship_score smallint NOT NULL CHECK (workmanship_score BETWEEN 1 AND 5),
  cleanliness_score smallint NOT NULL CHECK (cleanliness_score BETWEEN 1 AND 5),
  presentation_score smallint NOT NULL CHECK (presentation_score BETWEEN 1 AND 5),
  communication_score smallint NOT NULL CHECK (communication_score BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT technician_rating_comment_length CHECK (comment IS NULL OR char_length(comment) <= 1200)
);
CREATE INDEX IF NOT EXISTS technician_service_ratings_technician_created_idx
  ON technician_service_ratings(technician_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS technician_service_ratings_customer_created_idx
  ON technician_service_ratings(customer_user_id, created_at DESC);
INSERT INTO schema_migrations(version) VALUES ('025_technician_service_ratings')
ON CONFLICT (version) DO NOTHING;
