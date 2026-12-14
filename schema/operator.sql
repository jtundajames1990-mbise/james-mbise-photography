-- Tour operator itinerary builder.
--
-- Additive schema for the Sites Postgres fallback. Production runs on
-- Firestore (functions/firestore.mjs lists the same tables for the one-time
-- migration); this file keeps the legacy backend usable and documents the
-- intended relationships, constraints and indexes.
--
-- Nested itinerary content (days, cost lines, pricing settings) is stored as
-- jsonb because a day and its activities are always written with the parent
-- itinerary. Proposal snapshots are immutable jsonb copies. All monetary
-- columns are numeric(14,2); rates are basis points inside jsonb.
--
-- Apply through the reviewed Sites migration flow before using the desk on the
-- Sites backend. No existing table is altered or removed.

CREATE TABLE app.op_operators (
  "id" uuid PRIMARY KEY,
  "ownerEmail" text NOT NULL UNIQUE,
  "companyName" text NOT NULL,
  "contactName" text NOT NULL DEFAULT '',
  "email" text NOT NULL,
  "phone" text NOT NULL DEFAULT '',
  "website" text NOT NULL DEFAULT '',
  "address" text NOT NULL DEFAULT '',
  "country" text NOT NULL DEFAULT 'Tanzania',
  "logoUrl" text NOT NULL DEFAULT '',
  "brandColor" text NOT NULL DEFAULT '#173d32',
  "footerNote" text NOT NULL DEFAULT '',
  "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE app.op_members (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "uid" text,
  "email" text NOT NULL,
  "role" text NOT NULL CHECK ("role" IN ('owner','manager','agent','viewer')),
  "status" text NOT NULL CHECK ("status" IN ('invited','active','revoked')),
  "invitedBy" text,
  "createdAt" timestamptz NOT NULL,
  "acceptedAt" timestamptz,
  "updatedAt" timestamptz NOT NULL,
  UNIQUE ("operatorId", "email")
);
CREATE INDEX op_members_uid_idx ON app.op_members ("uid");
CREATE INDEX op_members_email_idx ON app.op_members (lower("email"));

CREATE TABLE app.op_clients (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "email" text NOT NULL DEFAULT '',
  "phone" text NOT NULL DEFAULT '',
  "country" text NOT NULL DEFAULT '',
  "notes" text NOT NULL DEFAULT '',
  "archived" boolean NOT NULL DEFAULT false,
  "createdBy" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX op_clients_operator_idx ON app.op_clients ("operatorId", "updatedAt" DESC);

CREATE TABLE app.op_itineraries (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "reference" text NOT NULL,
  "title" text NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('draft','ready','issued','changes_requested','accepted','declined','booking_pending','confirmed','completed','cancelled')),
  "clientId" uuid REFERENCES app.op_clients ("id") ON DELETE SET NULL,
  "clientName" text NOT NULL DEFAULT '',
  "clientEmail" text NOT NULL DEFAULT '',
  "clientPhone" text NOT NULL DEFAULT '',
  "adults" integer NOT NULL DEFAULT 2 CHECK ("adults" BETWEEN 1 AND 60),
  "children" integer NOT NULL DEFAULT 0 CHECK ("children" BETWEEN 0 AND 30),
  "childrenAges" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "startDate" date NOT NULL,
  "endDate" date NOT NULL,
  "daysCount" integer NOT NULL CHECK ("daysCount" > 0),
  "nightsCount" integer NOT NULL DEFAULT 0 CHECK ("nightsCount" >= 0),
  "country" text NOT NULL DEFAULT 'Tanzania',
  "regions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "travelStyle" text NOT NULL DEFAULT 'custom',
  "language" text NOT NULL DEFAULT 'English',
  "currency" text NOT NULL DEFAULT 'USD',
  "introduction" text NOT NULL DEFAULT '',
  "internalNotes" text NOT NULL DEFAULT '',
  "highlights" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "heroImage" text NOT NULL DEFAULT '',
  "rooms" integer NOT NULL DEFAULT 1 CHECK ("rooms" BETWEEN 1 AND 60),
  "singleRooms" integer NOT NULL DEFAULT 0 CHECK ("singleRooms" BETWEEN 0 AND 60),
  "vehicles" integer NOT NULL DEFAULT 1 CHECK ("vehicles" BETWEEN 0 AND 30),
  "autoDates" boolean NOT NULL DEFAULT true,
  "requiresTravelerInfo" boolean NOT NULL DEFAULT false,
  "days" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "costs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "pricing" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "inclusions" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "policies" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "optionalActivities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "quote" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "quoteUpdatedAt" timestamptz,
  "createdBy" text,
  "updatedBy" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL,
  "revision" integer NOT NULL DEFAULT 1,
  "archived" boolean NOT NULL DEFAULT false,
  "issuedVersion" integer,
  "lastIssuedAt" timestamptz,
  "acceptedAt" timestamptz,
  "bookingId" uuid,
  UNIQUE ("operatorId", "reference")
);
CREATE INDEX op_itineraries_desk_idx ON app.op_itineraries ("operatorId", "archived", "updatedAt" DESC);
CREATE INDEX op_itineraries_start_idx ON app.op_itineraries ("operatorId", "startDate");

CREATE TABLE app.op_templates (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "durationDays" integer NOT NULL DEFAULT 1 CHECK ("durationDays" > 0),
  "travelStyle" text NOT NULL DEFAULT 'custom',
  "currency" text NOT NULL DEFAULT 'USD',
  "days" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "costs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "pricing" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "inclusions" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "policies" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "highlights" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "heroImage" text NOT NULL DEFAULT '',
  "visibility" text NOT NULL DEFAULT 'private' CHECK ("visibility" IN ('private','marketplace')),
  "active" boolean NOT NULL DEFAULT true,
  "sourceItineraryId" uuid,
  "createdBy" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX op_templates_operator_idx ON app.op_templates ("operatorId", "updatedAt" DESC);
CREATE INDEX op_templates_market_idx ON app.op_templates ("visibility", "active");

CREATE TABLE app.op_library (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "kind" text NOT NULL CHECK ("kind" IN ('destination','activity','accommodation','transport','vehicle','guide','experience')),
  "name" text NOT NULL,
  "category" text NOT NULL DEFAULT '',
  "description" text NOT NULL DEFAULT '',
  "location" text NOT NULL DEFAULT '',
  "country" text NOT NULL DEFAULT 'Tanzania',
  "region" text NOT NULL DEFAULT '',
  "images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "durationMin" integer NOT NULL DEFAULT 0,
  "price" numeric(14,2) NOT NULL DEFAULT 0,
  "currency" text NOT NULL DEFAULT 'USD',
  "supplier" text NOT NULL DEFAULT '',
  "included" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "notes" text NOT NULL DEFAULT '',
  "availability" text NOT NULL DEFAULT '',
  "latitude" numeric(9,6),
  "longitude" numeric(9,6),
  "active" boolean NOT NULL DEFAULT true,
  "visibility" text NOT NULL DEFAULT 'private' CHECK ("visibility" IN ('private','marketplace')),
  "sourceItemId" uuid,
  "createdBy" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX op_library_operator_idx ON app.op_library ("operatorId", "kind", "updatedAt" DESC);
CREATE INDEX op_library_market_idx ON app.op_library ("visibility", "active", "kind");

CREATE TABLE app.proposal_versions (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "itineraryId" uuid NOT NULL REFERENCES app.op_itineraries ("id") ON DELETE CASCADE,
  "version" integer NOT NULL CHECK ("version" > 0),
  "status" text NOT NULL CHECK ("status" IN ('issued','superseded','accepted','declined')),
  "snapshot" jsonb NOT NULL,
  "totals" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "internal" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "validUntil" timestamptz,
  "notes" text NOT NULL DEFAULT '',
  "createdAt" timestamptz NOT NULL,
  "createdBy" text,
  "acceptedAt" timestamptz,
  "acceptedBy" text,
  "declinedAt" timestamptz,
  "declinedBy" text,
  UNIQUE ("itineraryId", "version")
);
CREATE INDEX proposal_versions_operator_idx ON app.proposal_versions ("operatorId", "createdAt" DESC);

CREATE TABLE app.proposal_links (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "itineraryId" uuid NOT NULL REFERENCES app.op_itineraries ("id") ON DELETE CASCADE,
  "versionId" uuid NOT NULL REFERENCES app.proposal_versions ("id") ON DELETE CASCADE,
  "tokenHash" text NOT NULL UNIQUE,
  "tokenHint" text NOT NULL,
  "expiresAt" timestamptz,
  "revokedAt" timestamptz,
  "requiresTravelerInfo" boolean NOT NULL DEFAULT false,
  "viewCount" integer NOT NULL DEFAULT 0,
  "lastViewedAt" timestamptz,
  "createdAt" timestamptz NOT NULL,
  "createdBy" text
);

CREATE TABLE app.proposal_events (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "itineraryId" uuid NOT NULL REFERENCES app.op_itineraries ("id") ON DELETE CASCADE,
  "versionId" uuid NOT NULL REFERENCES app.proposal_versions ("id") ON DELETE CASCADE,
  "linkId" uuid REFERENCES app.proposal_links ("id") ON DELETE SET NULL,
  "type" text NOT NULL CHECK ("type" IN ('view','comment','change_requested','accepted','declined','travelers')),
  "actorName" text NOT NULL DEFAULT '',
  "actorEmail" text NOT NULL DEFAULT '',
  "message" text NOT NULL DEFAULT '',
  "payload" jsonb,
  "ipHash" text NOT NULL DEFAULT '',
  "createdAt" timestamptz NOT NULL,
  "dedupeKey" text NOT NULL UNIQUE
);
CREATE INDEX proposal_events_version_idx ON app.proposal_events ("versionId", "createdAt" DESC);

CREATE TABLE app.op_bookings (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "itineraryId" uuid NOT NULL REFERENCES app.op_itineraries ("id") ON DELETE CASCADE,
  "versionId" uuid REFERENCES app.proposal_versions ("id") ON DELETE SET NULL,
  "reference" text NOT NULL DEFAULT '',
  "clientName" text NOT NULL DEFAULT '',
  "clientEmail" text NOT NULL DEFAULT '',
  "startDate" date,
  "endDate" date,
  "currency" text NOT NULL DEFAULT 'USD',
  "total" numeric(14,2) NOT NULL DEFAULT 0,
  "deposit" numeric(14,2) NOT NULL DEFAULT 0,
  "balance" numeric(14,2) NOT NULL DEFAULT 0,
  "paidTotal" numeric(14,2) NOT NULL DEFAULT 0,
  "paymentStatus" text NOT NULL DEFAULT 'unpaid',
  "status" text NOT NULL CHECK ("status" IN ('pending','confirmed','completed','cancelled')),
  "depositDueDate" date,
  "balanceDueDate" date,
  "confirmedAt" timestamptz,
  "completedAt" timestamptz,
  "cancelledAt" timestamptz,
  "cancelReason" text,
  "history" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX op_bookings_operator_idx ON app.op_bookings ("operatorId", "status", "createdAt" DESC);
CREATE INDEX op_bookings_itinerary_idx ON app.op_bookings ("itineraryId");

CREATE TABLE app.op_payments (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "bookingId" uuid NOT NULL REFERENCES app.op_bookings ("id") ON DELETE CASCADE,
  "amount" numeric(14,2) NOT NULL CHECK ("amount" > 0),
  "currency" text NOT NULL,
  "method" text NOT NULL CHECK ("method" IN ('bank_transfer','cash','card_terminal','mobile_money','online_gateway','other')),
  "reference" text NOT NULL DEFAULT '',
  "note" text NOT NULL DEFAULT '',
  "paidAt" date NOT NULL,
  "status" text NOT NULL DEFAULT 'recorded' CHECK ("status" IN ('recorded','void')),
  "provider" text,
  "createdBy" text,
  "createdAt" timestamptz NOT NULL,
  "voidReason" text,
  "voidedAt" timestamptz,
  "voidedBy" text
);
CREATE INDEX op_payments_booking_idx ON app.op_payments ("bookingId", "createdAt" DESC);

CREATE TABLE app.op_documents (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "itineraryId" uuid NOT NULL REFERENCES app.op_itineraries ("id") ON DELETE CASCADE,
  "versionId" uuid REFERENCES app.proposal_versions ("id") ON DELETE SET NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('itinerary_detailed','itinerary_compact','quotation','booking_confirmation','payment_schedule')),
  "format" text NOT NULL DEFAULT 'pdf',
  "mode" text NOT NULL DEFAULT 'detailed',
  "createdBy" text,
  "createdAt" timestamptz NOT NULL
);

CREATE TABLE app.op_notifications (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "referenceType" text,
  "referenceId" text,
  "status" text NOT NULL DEFAULT 'ready' CHECK ("status" IN ('ready','read')),
  "createdAt" timestamptz NOT NULL,
  "readAt" timestamptz,
  "dedupeKey" text NOT NULL UNIQUE
);
CREATE INDEX op_notifications_operator_idx ON app.op_notifications ("operatorId", "status", "createdAt" DESC);

CREATE TABLE app.op_audit (
  "id" uuid PRIMARY KEY,
  "operatorId" uuid NOT NULL REFERENCES app.op_operators ("id") ON DELETE CASCADE,
  "actorUid" text,
  "actorEmail" text,
  "action" text NOT NULL,
  "entityType" text NOT NULL,
  "entityId" text,
  "detail" jsonb,
  "createdAt" timestamptz NOT NULL
);
CREATE INDEX op_audit_operator_idx ON app.op_audit ("operatorId", "createdAt" DESC);
