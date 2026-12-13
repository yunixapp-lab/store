-- 013: First-party analytics and advertising attribution foundation.
-- Stores anonymous storefront events only. No IP address, customer name, email or phone.
CREATE TABLE IF NOT EXISTS site_analytics_events (
  id bigserial PRIMARY KEY,
  visitor_id text NOT NULL CHECK (length(visitor_id) BETWEEN 10 AND 80),
  event_type text NOT NULL CHECK (event_type IN (
    'page_view','product_view','search','add_to_cart','begin_checkout',
    'contact_whatsapp','repair_lead'
  )),
  page_path text NOT NULL DEFAULT '/' CHECK (length(page_path) <= 500),
  referrer_host text,
  timezone text,
  locale text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  gclid text,
  wbraid text,
  gbraid text,
  fbclid text,
  ttclid text,
  product_id text,
  product_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_analytics_events_type_date_idx
  ON site_analytics_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS site_analytics_events_visitor_date_idx
  ON site_analytics_events(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS site_analytics_events_path_date_idx
  ON site_analytics_events(page_path, created_at DESC);
CREATE INDEX IF NOT EXISTS site_analytics_events_campaign_idx
  ON site_analytics_events(utm_source, utm_medium, utm_campaign, created_at DESC);

INSERT INTO schema_migrations(version)
VALUES ('013_first_party_analytics')
ON CONFLICT (version) DO NOTHING;
