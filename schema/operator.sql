-- Tour operator itinerary builder.
--
-- Additive schema for the Sites Postgres fallback. Production normally runs on
-- Firestore (functions/firestore.mjs lists the same tables for the one-time
-- migration); this file keeps the legacy backend usable.
--
-- Applied state: the Sites migration flow accepts only a restricted DDL subset
-- (no quotes, CHECK, DEFAULT or foreign keys; no numeric/date types; plain
-- column indexes only; at most 20 statements per batch), so the tables were
-- applied in two batches: tables first, then indexes. Columns are snake_case
-- as in every other table; functions/operator.mjs maps them to the camelCase
-- API keys. Calendar dates are ISO text, and monetary/coordinate values are
-- stored as JSON numbers in jsonb so reads keep numeric types.
--
-- No existing table is altered or removed.

CREATE TABLE app.op_operators (
  id uuid PRIMARY KEY,
  owner_email text NOT NULL UNIQUE,
  company_name text NOT NULL,
  contact_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  website text NOT NULL,
  address text NOT NULL,
  country text NOT NULL,
  logo_url text NOT NULL,
  brand_color text NOT NULL,
  footer_note text NOT NULL,
  settings jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.op_members (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  uid text,
  email text NOT NULL,
  role text NOT NULL,
  status text NOT NULL,
  invited_by text,
  created_at timestamptz NOT NULL,
  accepted_at timestamptz,
  updated_at timestamptz NOT NULL,
  UNIQUE (operator_id, email)
);

CREATE TABLE app.op_clients (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  country text NOT NULL,
  notes text NOT NULL,
  archived boolean NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.op_itineraries (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  reference text NOT NULL,
  title text NOT NULL,
  status text NOT NULL,
  client_id uuid,
  client_name text NOT NULL,
  client_email text NOT NULL,
  client_phone text NOT NULL,
  adults integer NOT NULL,
  children integer NOT NULL,
  children_ages jsonb NOT NULL,
  start_date text NOT NULL,
  end_date text NOT NULL,
  days_count integer NOT NULL,
  nights_count integer NOT NULL,
  country text NOT NULL,
  regions jsonb NOT NULL,
  destinations jsonb NOT NULL,
  travel_style text NOT NULL,
  language text NOT NULL,
  currency text NOT NULL,
  introduction text NOT NULL,
  internal_notes text NOT NULL,
  highlights jsonb NOT NULL,
  hero_image text NOT NULL,
  rooms integer NOT NULL,
  single_rooms integer NOT NULL,
  vehicles integer NOT NULL,
  auto_dates boolean NOT NULL,
  requires_traveler_info boolean NOT NULL,
  days jsonb NOT NULL,
  costs jsonb NOT NULL,
  pricing jsonb NOT NULL,
  inclusions jsonb NOT NULL,
  policies jsonb NOT NULL,
  optional_activities jsonb NOT NULL,
  quote jsonb NOT NULL,
  summary jsonb NOT NULL,
  quote_updated_at timestamptz,
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  revision integer NOT NULL,
  archived boolean NOT NULL,
  issued_version integer,
  last_issued_at timestamptz,
  accepted_at timestamptz,
  booking_id uuid,
  UNIQUE (operator_id, reference)
);

CREATE TABLE app.op_templates (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  duration_days integer NOT NULL,
  travel_style text NOT NULL,
  currency text NOT NULL,
  days jsonb NOT NULL,
  costs jsonb NOT NULL,
  pricing jsonb NOT NULL,
  inclusions jsonb NOT NULL,
  policies jsonb NOT NULL,
  highlights jsonb NOT NULL,
  hero_image text NOT NULL,
  visibility text NOT NULL,
  active boolean NOT NULL,
  source_itinerary_id uuid,
  created_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.op_library (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  kind text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  location text NOT NULL,
  country text NOT NULL,
  region text NOT NULL,
  images jsonb NOT NULL,
  duration_min integer NOT NULL,
  price jsonb NOT NULL,
  currency text NOT NULL,
  supplier text NOT NULL,
  included jsonb NOT NULL,
  notes text NOT NULL,
  availability text NOT NULL,
  latitude jsonb,
  longitude jsonb,
  active boolean NOT NULL,
  visibility text NOT NULL,
  source_item_id uuid,
  created_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.proposal_versions (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  version integer NOT NULL,
  status text NOT NULL,
  snapshot jsonb NOT NULL,
  totals jsonb NOT NULL,
  internal jsonb NOT NULL,
  valid_until timestamptz,
  notes text NOT NULL,
  created_at timestamptz NOT NULL,
  created_by text,
  accepted_at timestamptz,
  accepted_by text,
  declined_at timestamptz,
  declined_by text,
  UNIQUE (itinerary_id, version)
);

CREATE TABLE app.proposal_links (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  version_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  token_hint text NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  requires_traveler_info boolean NOT NULL,
  view_count integer NOT NULL,
  last_viewed_at timestamptz,
  created_at timestamptz NOT NULL,
  created_by text
);

CREATE TABLE app.proposal_events (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  version_id uuid NOT NULL,
  link_id uuid,
  type text NOT NULL,
  actor_name text NOT NULL,
  actor_email text NOT NULL,
  message text NOT NULL,
  payload jsonb,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL,
  dedupe_key text NOT NULL UNIQUE
);

CREATE TABLE app.op_bookings (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  version_id uuid,
  reference text NOT NULL,
  client_name text NOT NULL,
  client_email text NOT NULL,
  start_date text,
  end_date text,
  currency text NOT NULL,
  total jsonb NOT NULL,
  deposit jsonb NOT NULL,
  balance jsonb NOT NULL,
  paid_total jsonb NOT NULL,
  payment_status text NOT NULL,
  status text NOT NULL,
  deposit_due_date text,
  balance_due_date text,
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  history jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE app.op_payments (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  amount jsonb NOT NULL,
  currency text NOT NULL,
  method text NOT NULL,
  reference text NOT NULL,
  note text NOT NULL,
  paid_at text NOT NULL,
  status text NOT NULL,
  provider text,
  created_by text,
  created_at timestamptz NOT NULL,
  void_reason text,
  voided_at timestamptz,
  voided_by text
);

CREATE TABLE app.op_documents (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  version_id uuid,
  kind text NOT NULL,
  format text NOT NULL,
  mode text NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL
);

CREATE TABLE app.op_notifications (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  reference_type text,
  reference_id text,
  status text NOT NULL,
  created_at timestamptz NOT NULL,
  read_at timestamptz,
  dedupe_key text NOT NULL UNIQUE
);

CREATE TABLE app.op_audit (
  id uuid PRIMARY KEY,
  operator_id uuid NOT NULL,
  actor_uid text,
  actor_email text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  detail jsonb,
  created_at timestamptz NOT NULL
);

CREATE INDEX op_members_uid_idx ON app.op_members (uid);
CREATE INDEX op_members_email_idx ON app.op_members (email);
CREATE INDEX op_clients_operator_idx ON app.op_clients (operator_id, updated_at);
CREATE INDEX op_itineraries_desk_idx ON app.op_itineraries (operator_id, archived, updated_at);
CREATE INDEX op_itineraries_start_idx ON app.op_itineraries (operator_id, start_date);
CREATE INDEX op_templates_operator_idx ON app.op_templates (operator_id, updated_at);
CREATE INDEX op_templates_market_idx ON app.op_templates (visibility, active);
CREATE INDEX op_library_operator_idx ON app.op_library (operator_id, kind, updated_at);
CREATE INDEX op_library_market_idx ON app.op_library (visibility, active, kind);
CREATE INDEX proposal_versions_operator_idx ON app.proposal_versions (operator_id, created_at);
CREATE INDEX proposal_events_version_idx ON app.proposal_events (version_id, created_at);
CREATE INDEX op_bookings_operator_idx ON app.op_bookings (operator_id, status, created_at);
CREATE INDEX op_bookings_itinerary_idx ON app.op_bookings (itinerary_id);
CREATE INDEX op_payments_booking_idx ON app.op_payments (booking_id, created_at);
CREATE INDEX op_notifications_operator_idx ON app.op_notifications (operator_id, status, created_at);
CREATE INDEX op_audit_operator_idx ON app.op_audit (operator_id, created_at);
