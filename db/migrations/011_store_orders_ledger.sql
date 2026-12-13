CREATE TABLE IF NOT EXISTS store_catalog_products (
  product_id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  repair_unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (repair_unit_price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  published boolean NOT NULL DEFAULT false,
  supplier_inventory_id uuid REFERENCES supplier_screen_inventory(id),
  supplier_user_id uuid REFERENCES app_users(id),
  supplier_unit_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (supplier_unit_cost >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_user_id uuid REFERENCES app_users(id),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  shipping_address text NOT NULL,
  shipping_city text NOT NULL,
  shipping_postal_code text NOT NULL,
  delivery_label text NOT NULL,
  shipping_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  repair_total numeric(12,2) NOT NULL DEFAULT 0 CHECK (repair_total >= 0),
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('stp','card')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','cancelled')),
  order_status text NOT NULL DEFAULT 'awaiting_payment' CHECK (order_status IN ('awaiting_payment','preparing','shipped','delivered','cancelled')),
  payment_reference text,
  paid_at timestamptz,
  verified_by uuid REFERENCES app_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_orders_customer_recent_idx ON store_orders(customer_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS store_orders_status_recent_idx ON store_orders(payment_status,created_at DESC);

CREATE TABLE IF NOT EXISTS store_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES store_orders(id),
  product_id text NOT NULL,
  product_name text NOT NULL,
  category text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  repair_unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (repair_unit_price >= 0),
  supplier_user_id uuid REFERENCES app_users(id),
  supplier_inventory_id uuid REFERENCES supplier_screen_inventory(id),
  supplier_unit_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (supplier_unit_cost >= 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0)
);
CREATE INDEX IF NOT EXISTS store_order_lines_order_idx ON store_order_lines(order_id);
CREATE INDEX IF NOT EXISTS store_order_lines_supplier_idx ON store_order_lines(supplier_user_id);

INSERT INTO schema_migrations(version) VALUES ('011_store_orders_ledger') ON CONFLICT (version) DO NOTHING;
