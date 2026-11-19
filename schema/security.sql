-- Request protection for the public API: rate-limit counters, pseudonymous
-- security events and temporary network blocks. Apply through the Sites
-- reviewed migration flow before relying on the studio Security tab.
--
-- Privacy: network addresses are never stored in clear. security_events and
-- security_blocks only keep a SHA-256 hash of the address, and the user agent
-- is truncated. Do not add columns for raw addresses, names or emails.

CREATE TABLE app.security_events (
  id uuid PRIMARY KEY,
  kind text NOT NULL,
  route text NOT NULL,
  method text NOT NULL,
  ip_hash text,
  user_agent text,
  detail text,
  severity text NOT NULL DEFAULT 'info',
  created_at timestamptz NOT NULL
);

CREATE INDEX security_events_created_at_idx ON app.security_events (created_at DESC);
CREATE INDEX security_events_kind_idx ON app.security_events (kind);

-- One row per blocked network (hash of the address). Blocks always expire.
CREATE TABLE app.security_blocks (
  ip_hash text PRIMARY KEY,
  note text,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  created_by uuid
);

CREATE INDEX security_blocks_expires_at_idx ON app.security_blocks (expires_at);

-- Fixed-window counters keyed by bucket + hashed address.
CREATE TABLE app.security_limiter (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL
);

-- Single-row configuration edited from the studio Security tab.
CREATE TABLE app.security_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  overlay_enabled boolean NOT NULL DEFAULT false,
  overlay_text text NOT NULL DEFAULT '© James Mbise Photography',
  overlay_opacity integer NOT NULL DEFAULT 16,
  rate_limit_enabled boolean NOT NULL DEFAULT true,
  log_retention_days integer NOT NULL DEFAULT 30,
  updated_at timestamptz NOT NULL
);

INSERT INTO app.security_settings (id, updated_at)
VALUES (1, now())
ON CONFLICT (id) DO NOTHING;
