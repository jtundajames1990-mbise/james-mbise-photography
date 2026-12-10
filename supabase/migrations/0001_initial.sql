-- Initial Supabase port of the James Mbise site models.
-- Source of truth: the live Sites database catalog (30 tables), mirrored 1:1
-- with schema `app` folded into `public` for PostgREST. Types, nullability,
-- defaults, foreign keys and indexes match the catalog; timestamp columns the
-- catalog reported without a default get now() so inserts that omit them stay
-- valid (explicit values always win).
--
-- Provision-only: no data is copied here. Every table is RLS-enabled with no
-- policies (default deny); only service_role can read or write until the
-- cut-over adds storefront policies.

create table public.admins (
  id text primary key,
  user_id text not null,
  email text not null,
  created_at timestamptz not null default now()
);
create index admins_user_idx on public.admins (user_id);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  body text not null,
  recipient_count integer not null,
  sent_count integer not null default 0,
  channel text not null default 'email',
  status text not null default 'queued',
  created_at timestamptz not null default now()
);
create index campaigns_created_idx on public.campaigns (created_at);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  phone text,
  source text not null,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  topic text,
  message text
);
create unique index contacts_email_key on public.contacts (email);
create index contacts_created_idx on public.contacts (created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  visitor_key uuid not null,
  name text,
  email text,
  phone text,
  unread_for_owner integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index conversations_visitor_key_key on public.conversations (visitor_key);
create index conversations_last_message_idx on public.conversations (last_message_at);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null,
  order_number text not null,
  customer_name text not null,
  email text not null,
  phone text,
  address text not null,
  notes text,
  items jsonb not null,
  subtotal integer not null,
  shipping integer not null,
  total integer not null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create unique index orders_idempotency_key_key on public.orders (idempotency_key);
create index orders_created_idx on public.orders (created_at);

create table public.customer_notices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  order_number text not null,
  email text not null,
  phone text,
  subject text not null,
  body text not null,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);
create index customer_notices_order_idx on public.customer_notices (order_id);
create index customer_notices_status_idx on public.customer_notices (status);

create table public.invoice_profiles (
  id uuid primary key,
  profile_key text not null,
  business_name text not null,
  logo_url text,
  email text not null,
  phone text,
  website text,
  address text,
  footer_note text,
  payment_instructions text,
  currency text not null default 'USD',
  invoice_prefix text not null default 'INV',
  default_due_days integer not null default 14,
  tax_label text not null default 'VAT',
  default_tax_rate_bp integer not null default 0,
  tax_inclusive boolean not null default false,
  shipping_taxable boolean not null default false,
  default_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index invoice_profiles_profile_key_key on public.invoice_profiles (profile_key);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  invoice_number text not null,
  customer_name text not null,
  email text not null,
  phone text,
  address text not null,
  items jsonb not null,
  subtotal integer not null,
  shipping integer not null,
  total integer not null,
  status text not null default 'issued',
  notes text,
  issued_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  discount integer,
  due_at text,
  paid_at timestamptz
);
create unique index invoices_invoice_number_key on public.invoices (invoice_number);
create unique index invoices_order_id_key on public.invoices (order_id);
create index invoices_issued_idx on public.invoices (issued_at);
create index invoices_status_idx on public.invoices (status);

create table public.manual_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null,
  customer_name text not null,
  email text not null,
  phone text,
  address text not null,
  items jsonb not null,
  subtotal text not null,
  shipping text not null,
  discount text not null,
  total text not null,
  status text not null,
  notes text,
  due_at text,
  paid_at timestamptz,
  issued_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  profile_key text,
  currency text,
  tax_settings jsonb,
  issuer jsonb,
  subtotal_minor bigint,
  discount_minor bigint,
  shipping_minor bigint,
  tax_minor bigint,
  total_minor bigint,
  amount_paid_minor bigint,
  verification_token text,
  verification_token_hash text,
  finalized_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  corrects_invoice_id uuid,
  created_by text,
  updated_by text
);
create unique index manual_invoices_invoice_number_key on public.manual_invoices (invoice_number);
create index manual_invoices_number_idx on public.manual_invoices (invoice_number);
create index manual_invoices_issued_idx on public.manual_invoices (issued_at);
create index manual_invoices_verification_hash_idx on public.manual_invoices (verification_token_hash);

create table public.invoice_events (
  id uuid primary key,
  invoice_id uuid not null,
  event text not null,
  actor text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index invoice_events_invoice_idx on public.invoice_events (invoice_id, created_at);

create table public.invoice_locks (
  id uuid primary key,
  acquired_at timestamptz not null default now()
);

create table public.invoice_payments (
  id uuid primary key,
  invoice_id uuid not null,
  amount_minor bigint not null,
  currency text not null,
  method text not null,
  reference text,
  note text,
  source text not null default 'manual',
  provider text,
  provider_event_id text,
  idempotency_key text not null,
  recorded_by text,
  created_at timestamptz not null default now()
);
create unique index invoice_payments_idempotency_key_key on public.invoice_payments (idempotency_key);
create index invoice_payments_invoice_idx on public.invoice_payments (invoice_id, created_at);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id),
  sender text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id);
create index messages_created_idx on public.messages (created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  reference text not null,
  subject text not null,
  body text not null,
  email_status text not null default 'pending',
  whatsapp_status text not null default 'pending',
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications (created_at);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  excerpt text,
  body text not null,
  image text,
  category text not null default 'Field notes',
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index posts_slug_key on public.posts (slug);
create index posts_created_idx on public.posts (created_at);
create index posts_published_idx on public.posts (published);

create table public.safari_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  destination text not null,
  start_date text not null,
  end_date text not null,
  price integer not null default 0,
  deposit integer,
  seats integer not null default 8,
  description text not null,
  itinerary text,
  image text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index safari_groups_slug_key on public.safari_groups (slug);
create index safari_groups_status_idx on public.safari_groups (status);

create table public.safari_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.safari_groups (id),
  name text not null,
  email text not null,
  phone text not null,
  party_size integer not null default 1,
  message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index safari_requests_group_idx on public.safari_requests (group_id);
create index safari_requests_status_idx on public.safari_requests (status);

create table public.security_blocks (
  ip_hash text primary key,
  note text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_by uuid
);
create index security_blocks_expires_at_idx on public.security_blocks (expires_at);

create table public.security_events (
  id uuid primary key,
  kind text not null,
  route text not null,
  method text not null,
  ip_hash text,
  user_agent text,
  detail text,
  severity text not null default 'info',
  created_at timestamptz not null default now()
);
create index security_events_created_at_idx on public.security_events (created_at);
create index security_events_kind_idx on public.security_events (kind);

create table public.security_limiter (
  key text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null
);

create table public.security_settings (
  id integer primary key,
  overlay_enabled boolean not null default false,
  overlay_text text not null default '© James Mbise Photography',
  overlay_opacity integer not null default 16,
  rate_limit_enabled boolean not null default true,
  log_retention_days integer not null default 30,
  updated_at timestamptz not null default now()
);

create table public.store_designs (
  id uuid primary key,
  name text not null,
  subject text not null,
  collection text not null,
  photograph text not null,
  placements jsonb not null,
  status text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_designs_status_idx on public.store_designs (status);

create table public.store_discounts (
  id uuid primary key,
  code text not null,
  kind text not null,
  amount integer not null,
  min_subtotal integer not null,
  max_uses integer,
  uses integer not null,
  active boolean not null,
  expires_at text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_discounts_code_idx on public.store_discounts (code);

create table public.store_orders (
  id uuid primary key,
  idempotency_key uuid not null,
  order_number text not null,
  customer_name text not null,
  email text not null,
  phone text not null,
  country text not null,
  region text,
  city text not null,
  address text not null,
  notes text,
  items jsonb not null,
  subtotal integer not null,
  shipping integer not null,
  discount_code text,
  discount_total integer not null,
  total integer not null,
  currency text not null,
  shipping_zone text not null,
  shipping_estimate text,
  payment_method text not null,
  payment_status text not null,
  status text not null,
  stock_committed boolean not null,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_orders_created_idx on public.store_orders (created_at);
create index store_orders_email_idx on public.store_orders (email);
create index store_orders_idempotency_idx on public.store_orders (idempotency_key);
create index store_orders_number_idx on public.store_orders (order_number);
create index store_orders_status_idx on public.store_orders (status);

create table public.store_products (
  id uuid primary key,
  slug text not null,
  name text not null,
  category text not null,
  summary text not null,
  description text not null,
  price_tzs integer not null,
  compare_at_tzs integer,
  image text not null,
  gallery jsonb not null,
  variants jsonb not null,
  stock integer not null,
  sku text not null,
  featured boolean not null,
  demo boolean not null,
  status text not null,
  design_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_products_category_idx on public.store_products (category);
create index store_products_slug_idx on public.store_products (slug);
create index store_products_status_idx on public.store_products (status);

create table public.store_shipping_zones (
  id uuid primary key,
  name text not null,
  countries jsonb not null,
  fee integer not null,
  free_over integer,
  estimate text not null,
  active boolean not null,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_shipping_zones_active_idx on public.store_shipping_zones (active);

create table public.store_slug_aliases (
  id uuid primary key,
  product_id uuid not null,
  old_slug text not null,
  new_slug text not null,
  created_at timestamptz not null default now()
);
create unique index store_slug_aliases_old_slug_key on public.store_slug_aliases (old_slug);
create index store_slug_aliases_product_idx on public.store_slug_aliases (product_id);

create table public.studio_auth_limiter (
  key text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null
);

create table public.studio_users (
  id uuid primary key,
  email text not null,
  password_salt text not null,
  password_hash text not null,
  password_iterations integer not null,
  totp_secret text not null,
  recovery_hashes text not null,
  platform_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index studio_users_email_key on public.studio_users (email);

create table public.studio_sessions (
  token_digest text primary key,
  user_id uuid not null references public.studio_users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index studio_sessions_user_id_idx on public.studio_sessions (user_id);

-- Default deny. RLS is on for every table and there are no policies, so only
-- service_role (which bypasses RLS) can touch rows until cut-over adds
-- narrowly scoped storefront policies.
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
