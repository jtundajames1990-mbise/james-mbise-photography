# Operator Guide — Itinerary Builder

The operator desk lives at `/operator`. It is a multi-tenant workspace: every
operator sees only its own clients, itineraries, library, bookings, team and
audit trail. All access rules are enforced by the Function, not just the UI.

## 1. First sign-in

1. Open `/operator` and sign in with the email/password account you use for the
   site (Firebase Authentication, Email/Password provider must be enabled).
2. On first sign-in, create the workspace: company name, contact name, phone,
   website, address, country and working currency.
3. The account that creates the workspace becomes the **owner**. Invite the
   rest of the team from **Team**.

Roles:

| Role    | Can do                                                                 |
| ------- | ---------------------------------------------------------------------- |
| Owner   | Everything, including settings, team and audit.                        |
| Manager | Build and issue proposals, manage money, library, team, settings, audit.|
| Agent   | Build and issue proposals, library; no money, team, settings or audit. |
| Viewer  | Read-only.                                                             |

## 2. Settings

Under **Settings** you control the company profile shown on proposals and the
booking rules:

- **Proposal validity** (days) — default expiry for new public links.
- **Deposit due** (days after issue) and **balance due** (days before
  departure) — drive the payment schedule printed on the proposal.
- **Auto-confirm on acceptance** — off by default. Even when on, a booking is
  only confirmed automatically when no deposit is required; otherwise it stays
  pending until the deposit is recorded.
- **Require deposit to confirm** — a booking cannot move to confirmed until a
  payment covering the deposit has been recorded.
- **Request traveller details** — adds the traveller form (names, ages,
  nationalities) to every proposal.

Pricing is configured per itinerary, not globally: costs, markup/margin,
taxes, deposit rules and supplements are part of each trip so quotes stay
reproducible. Every issued proposal stores an immutable snapshot; later edits
never change what a client already received.

## 3. Library and templates

**Library** holds reusable destinations, activities, accommodation, transport,
vehicles, guides and experiences. Items are private to your workspace by
default; you can mark them for the marketplace where the design allows. Price
fields are *indicative* — a library item never silently overrides an
itinerary's costing.

**Templates** store a reusable day-by-day structure. “Start a trip” copies the
template into a new itinerary with fresh dates and regenerated activity IDs.
Edits to a template never touch trips already created from it.

## 4. Building an itinerary

The builder has six steps: trip and client, travellers and dates, destination
and style, days, pricing, review and issue.

- Days are added, edited, duplicated, reordered, deleted, or copied from another
  itinerary. Dates shift automatically when the start date changes.
- Each day can carry accommodation, meals, transport, guide, distances, park,
  activities (included or optional), day inclusions and notes. Nothing is
  forced: a day without accommodation or transport is valid (a departure day,
  for example).
- Distances and drive times are typed by you. When a Google Maps key is
  configured they can be checked against the route planner; without it the
  manual values are used and warnings flag implausible combinations.
- The pricing engine works in basis points internally. Choose markup or
  margin, add categories and units, taxes (inclusive or exclusive), optional
  services, child and single supplements, deposit and rounding. An override
  requires a reason and is recorded. Internal costs, profit and margins never
  reach the client page, the PDFs or the public API.

## 5. Issuing a proposal

When an itinerary passes validation you can **issue** it. Issuing:

- freezes a versioned snapshot (version 1, 2, …),
- supersedes the previous issued version,
- creates an unguessable public link (`/proposal/<token>`) that is stored only
  as a SHA-256 hash; the plain token is shown to you once,
- applies an expiry date from your settings (or a per-issue override).

Treat the link as a secret. Revoke it from the proposal panel if it is
forwarded by mistake. A revoked or expired link returns a closed screen and
never displays the document.

## 6. What the client sees

The proposal is a standalone editorial page (forest, ivory, champagne) with
the day timeline, inclusions, quotation, payment schedule and your contact
details. Clients can:

- ask a question,
- request changes (this notifies you and creates a fresh version when you
  re-issue),
- accept,
- decline.

Opening the link is never treated as acceptance; it is recorded once per link,
IP and hour purely as a “viewed” signal. Acceptance records a formal acceptance
and creates a **pending** booking. The page explicitly states that acceptance
is not confirmation. Traveller details, when requested, are submitted through
a separate form and appear on the itinerary.

## 7. Bookings and payments

**Bookings** lists every accepted and manually created booking with totals,
deposit, paid amount and balance.

- Status moves pending → confirmed → completed, or cancelled from either open
  state. Cancelling requires a reason.
- Confirmation is blocked when your settings require a deposit and none has
  been recorded.
- Payments are recorded manually: bank transfer, cash, card terminal, mobile
  money, online gateway or other. Every payment can be voided with a reason;
  history is kept.
- The payment-link button is honest: without `PAYMENT_PROVIDER` and
  `PAYMENT_SECRET` configured on the Function it reports that no gateway is
  connected. Nothing is simulated and card details are never stored or asked
  for.

## 8. Documents

From the builder you can export: detailed itinerary, compact itinerary,
quotation, booking confirmation and payment schedule (PDF). Documents include
the itinerary content, images, page numbers and clean page breaks. They never
include supplier costs, margins or internal notes.

## 9. Notifications and audit

The bell lists client actions (question, change request, acceptance, decline)
and booking/payment events, all scoped to your workspace. **Audit** (owner and
manager) shows append-only records of who changed what and when.

## 10. Local development

- `node dev/preview-api.mjs` starts an in-memory API on `127.0.0.1:8000` with
  sample content and pre-minted proposal links (active, superseded, expired,
  accepted). `npm run dev` proxies `/functions/v1/app` to it.
- `node --test dev/operator-engine-test.mjs dev/operator-api-test.mjs` runs the
  quote engine and API suites.

## Configuration reference

Function secrets (Qoder Sites → Settings → Secrets):

| Secret                     | Required | Purpose                                   |
| -------------------------- | -------- | ----------------------------------------- |
| `FIREBASE_SERVICE_ACCOUNT` | yes      | Firestore access from the Function.       |
| `FIREBASE_WEB_API_KEY`     | yes      | Firebase ID token verification.           |
| `PAYMENT_PROVIDER`         | optional | Enables the online payment link hand-off. |
| `PAYMENT_SECRET`           | optional | Provider credential (never in the client).|

Client build variables:

| Variable                   | Required | Purpose                                    |
| -------------------------- | -------- | ------------------------------------------ |
| `VITE_GOOGLE_MAPS_API_KEY` | optional | Route planner distances/times; otherwise manual values with consistency warnings. |

Schema: production runs on Firestore, where the adapter keeps the same tables
and migrates additively. For the legacy Sites Postgres backend, apply
[`schema/operator.sql`](../schema/operator.sql) through the reviewed Sites
migration flow first — it only creates new `app.op_*` tables and alters
nothing existing.

## Limits to keep in mind

- No email or WhatsApp sending is built in; notifications live inside the desk.
- The payment gateway is a hand-off stub until a provider is configured.
- The route planner only activates with a Maps key; distances remain editable.
- Legal policies are yours: the policy editor stores what you write and never
  generates legal text.
