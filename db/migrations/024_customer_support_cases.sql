-- 024: customer support cases and conversation history.
CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text NOT NULL UNIQUE,
  customer_user_id uuid NOT NULL REFERENCES app_users(id),
  store_order_id uuid REFERENCES store_orders(id) ON DELETE SET NULL,
  repair_order_id uuid REFERENCES repair_orders(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('technical_service','order_issue','wrong_model','cancellation','delivery','other')),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 4 AND 160),
  customer_message text NOT NULL CHECK (char_length(customer_message) BETWEEN 10 AND 5000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','waiting_customer','resolved','closed')),
  customer_name_snapshot text NOT NULL,
  customer_email_snapshot text NOT NULL,
  customer_phone_snapshot text,
  order_snapshot jsonb,
  resolution_summary text,
  assigned_admin_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS support_tickets_customer_recent_idx ON support_tickets(customer_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_recent_idx ON support_tickets(status,updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_order_idx ON support_tickets(store_order_id) WHERE store_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  author_role text NOT NULL CHECK (author_role IN ('customer','admin','system')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_ticket_messages_ticket_idx ON support_ticket_messages(ticket_id,created_at ASC);

INSERT INTO schema_migrations(version) VALUES ('024_customer_support_cases')
ON CONFLICT (version) DO NOTHING;