-- Invoicing: business profiles, per-invoice tax, finalisation snapshots,
-- verification tokens and a payment/audit ledger.
--
-- Everything here is additive. Existing manual_invoices rows keep their text
-- amounts and are backfilled into integer minor units; nothing is deleted or
-- overwritten. Apply through the reviewed Sites migration flow.
--
-- Amounts are integer minor units (hundredths of the invoice currency). Text
-- totals stay in place for older readers.
--
-- APPLIED STATE (2026-12-10): the Sites migration tool only accepts DDL, so the
-- deploy applied the CREATE TABLE/ALTER TABLE/CREATE INDEX statements in two
-- batches and did NOT run the seed INSERTs, backfill UPDATEs or the partial
-- UNIQUE index below. The module treats rows with NULL new columns as legacy
-- records and the verification hash is unique in application code; the plain
-- index below is what production has.

-- ---- business profiles -----------------------------------------------------
CREATE TABLE app.invoice_profiles (
  id uuid PRIMARY KEY,
  profile_key text NOT NULL UNIQUE,
  business_name text NOT NULL,
  logo_url text,
  email text NOT NULL,
  phone text,
  website text,
  address text,
  footer_note text,
  payment_instructions text,
  currency text NOT NULL DEFAULT 'USD',
  invoice_prefix text NOT NULL DEFAULT 'INV',
  default_due_days integer NOT NULL DEFAULT 14,
  tax_label text NOT NULL DEFAULT 'VAT',
  default_tax_rate_bp integer NOT NULL DEFAULT 0,
  tax_inclusive boolean NOT NULL DEFAULT false,
  shipping_taxable boolean NOT NULL DEFAULT false,
  default_notes text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

INSERT INTO app.invoice_profiles (
  id, profile_key, business_name, email, phone, website, address,
  footer_note, payment_instructions, currency, invoice_prefix,
  default_due_days, tax_label, default_tax_rate_bp, tax_inclusive,
  shipping_taxable, default_notes, created_at, updated_at
) VALUES
  (
    'a1000000-0000-4000-8000-000000000001', 'photographer',
    'James Mbise Photographer', 'hello@jamesmbise.photo', '+255 747 534 320',
    'https://james-photography-8twh6hazued.qoder.website', 'Arusha, Tanzania',
    'Fine-art wildlife photography, printed and signed in Arusha.', NULL,
    'USD', 'INV', 14, 'VAT', 0, false, false, NULL, now(), now()
  ),
  (
    'a1000000-0000-4000-8000-000000000002', 'safari_store',
    'Safari Store', 'hello@jamesmbise.photo', '+255 747 534 320',
    'https://james-photography-8twh6hazued.qoder.website', 'Arusha, Tanzania',
    'Take the Wild With You.', NULL,
    'TZS', 'INV-SS', 7, 'VAT', 1800, true, false, NULL, now(), now()
  )
ON CONFLICT (profile_key) DO NOTHING;

-- ---- invoice records -------------------------------------------------------
ALTER TABLE app.manual_invoices
  ADD COLUMN profile_key text NOT NULL DEFAULT 'photographer',
  ADD COLUMN currency text NOT NULL DEFAULT 'USD',
  ADD COLUMN tax_settings jsonb,
  ADD COLUMN issuer jsonb,
  ADD COLUMN subtotal_minor bigint,
  ADD COLUMN discount_minor bigint,
  ADD COLUMN shipping_minor bigint,
  ADD COLUMN tax_minor bigint,
  ADD COLUMN total_minor bigint,
  ADD COLUMN amount_paid_minor bigint,
  ADD COLUMN verification_token text,
  ADD COLUMN verification_token_hash text,
  ADD COLUMN finalized_at timestamptz,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancel_reason text,
  ADD COLUMN corrects_invoice_id uuid,
  ADD COLUMN created_by text,
  ADD COLUMN updated_by text;

-- Backfill the numeric view of existing rows without touching the text values.
UPDATE app.manual_invoices SET
  subtotal_minor = round(coalesce(nullif(subtotal, '')::numeric, 0) * 100)::bigint,
  discount_minor = round(coalesce(nullif(discount, '')::numeric, 0) * 100)::bigint,
  shipping_minor = round(coalesce(nullif(shipping, '')::numeric, 0) * 100)::bigint,
  total_minor = round(coalesce(nullif(total, '')::numeric, 0) * 100)::bigint
WHERE subtotal_minor IS NULL;

UPDATE app.manual_invoices SET tax_minor = 0 WHERE tax_minor IS NULL;

-- Legacy drafts stay editable; everything already shared counts as finalised.
UPDATE app.manual_invoices SET finalized_at = issued_at
WHERE finalized_at IS NULL AND status <> 'draft';

UPDATE app.manual_invoices SET status = CASE status
  WHEN 'issued' THEN 'pending'
  WHEN 'sent' THEN 'pending'
  WHEN 'void' THEN 'cancelled'
  ELSE status
END;

UPDATE app.manual_invoices SET amount_paid_minor = CASE
  WHEN status = 'paid' THEN total_minor
  ELSE 0
END
WHERE amount_paid_minor IS NULL;

-- The tool rejects partial unique indexes, so production has a plain index and
-- minting checks hash uniqueness in code before insert.
CREATE INDEX manual_invoices_verification_hash_idx
  ON app.manual_invoices (verification_token_hash);

-- ---- payment ledger --------------------------------------------------------
CREATE TABLE app.invoice_payments (
  id uuid PRIMARY KEY,
  invoice_id uuid NOT NULL,
  amount_minor bigint NOT NULL,
  currency text NOT NULL,
  method text NOT NULL,
  reference text,
  note text,
  source text NOT NULL DEFAULT 'manual',
  provider text,
  provider_event_id text,
  idempotency_key text NOT NULL UNIQUE,
  recorded_by text,
  created_at timestamptz NOT NULL
);

CREATE INDEX invoice_payments_invoice_idx ON app.invoice_payments (invoice_id, created_at);

-- ---- audit trail -----------------------------------------------------------
CREATE TABLE app.invoice_events (
  id uuid PRIMARY KEY,
  invoice_id uuid NOT NULL,
  event text NOT NULL,
  actor text,
  detail jsonb,
  created_at timestamptz NOT NULL
);

CREATE INDEX invoice_events_invoice_idx ON app.invoice_events (invoice_id, created_at);

-- Short-lived advisory locks so finalisation and payment reconciliation
-- serialise per invoice even when two requests arrive together.
CREATE TABLE app.invoice_locks (
  id uuid PRIMARY KEY,
  acquired_at timestamptz NOT NULL
);
