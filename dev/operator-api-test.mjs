// Run with: node --test dev/operator-api-test.mjs
// Drives the operator API against an in-memory database to verify tenant
// isolation, proposal versioning, public token rules, and booking transitions.
import test from "node:test";
import assert from "node:assert/strict";
import { operatorApplication } from "../functions/operator.mjs";

class BackendError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

class Query {
  constructor(db, table) {
    Object.assign(this, {
      db, table, filters: [], mode: "select", payload: null, conflict: "",
      projection: "*", limitN: Infinity, orderBy: null,
    });
  }
  select(cols) { this.projection = cols || "*"; return this; }
  eq(col, value) { this.filters.push([col, value]); return this; }
  order(col, options = {}) { this.orderBy = [col, options.ascending !== false]; return this; }
  limit(n) { this.limitN = n; return this; }
  insert(payload) { this.mode = "insert"; this.payload = payload; return this; }
  insertIfAbsent(payload, options = {}) { this.mode = "insertIfAbsent"; this.payload = payload; this.conflict = options.onConflict || ""; return this; }
  update(patch) { this.mode = "update"; this.payload = patch; return this; }
  delete() { this.mode = "delete"; return this; }
  async run() {
    const table = this.db.table(this.table);
    if (this.mode === "insert" || this.mode === "insertIfAbsent") {
      if (this.mode === "insertIfAbsent" && this.conflict) {
        const keys = this.conflict.split(",").map((key) => key.trim());
        const exists = table.some((row) => keys.every((key) => row[key] === this.payload[key]));
        if (exists) return { data: [], error: null };
      }
      const inserted = this.db.add(this.table, [this.payload]);
      return { data: this.db.project(inserted, this.projection), error: null };
    }
    let matched = table.filter((row) => this.filters.every(([col, value]) => row[col] === value));
    if (this.mode === "update") {
      matched.forEach((row) => Object.assign(row, this.payload));
      return { data: this.db.project(matched, this.projection), error: null };
    }
    if (this.mode === "delete") {
      this.db.tables[this.table] = table.filter((row) => !this.filters.every(([col, value]) => row[col] === value));
      return { data: this.db.project(matched, this.projection), error: null };
    }
    if (this.orderBy) {
      const [col, ascending] = this.orderBy;
      matched = [...matched].sort((a, b) => {
        if (a[col] === b[col]) return 0;
        return (a[col] > b[col] ? 1 : -1) * (ascending ? 1 : -1);
      });
    }
    return { data: this.db.project(matched.slice(0, this.limitN), this.projection), error: null };
  }
  then(resolve, reject) { return this.run().then(resolve, reject); }
}

class FakeDb {
  constructor() { this.tables = {}; }
  table(name) { this.tables[name] ||= []; return this.tables[name]; }
  add(name, records) {
    const inserted = records.map((record) => ({ id: record.id || crypto.randomUUID(), ...record }));
    this.table(name).push(...inserted);
    return inserted;
  }
  project(records, projection) {
    if (!projection || projection === "*") return records.map((row) => ({ ...row }));
    return records.map((row) => Object.fromEntries(projection.split(",").map((col) => [col.trim(), row[col.trim()]])));
  }
  from(name) { return new Query(this, name); }
}

const db = new FakeDb();
const TOKEN_A = "token-a-0123456789abcdef";
const TOKEN_B = "token-b-0123456789abcdef";
const TOKEN_VIEWER = "token-viewer-0123456789abcdef";
const tokens = new Map([
  [TOKEN_A, { uid: "00000000-0000-4000-8000-00000000000a", email: "owner-a@example.com", emailVerified: true, name: "Owner A" }],
  [TOKEN_B, { uid: "00000000-0000-4000-8000-00000000000b", email: "owner-b@example.com", emailVerified: true, name: "Owner B" }],
  [TOKEN_VIEWER, { uid: "00000000-0000-4000-8000-00000000000c", email: "viewer@example.com", emailVerified: true, name: "Viewer" }],
]);
const verifyIdToken = async (token) => {
  const identity = tokens.get(token);
  if (!identity) throw Object.assign(new Error("invalid"), { code: "auth_unavailable" });
  return identity;
};
const fail = (code, status) => { throw new BackendError(code, status); };
const rows = (result) => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
const app = operatorApplication({
  db, verifyIdToken, fail, rows,
  now: () => "2026-12-14T09:00:00.000Z",
  input: async (request, limit = 16384) => {
    const body = await request.text();
    if (!body) return {};
    if (body.length > limit) fail("payload_too_large", 413);
    try { return JSON.parse(body); } catch { fail("invalid_input", 400); }
  },
});

async function call(method, path, { token, body, publicCall = false } = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const request = new Request(`https://example.test/functions/v1/app${path}`, {
    method,
    headers,
    body: body === undefined || method === "GET" ? undefined : JSON.stringify(body),
  });
  let response;
  try {
    response = await app({ request }, path);
  } catch (error) {
    if (error instanceof BackendError) return { status: error.status || 400, json: { ok: false, error: error.code } };
    throw error;
  }
  assert.ok(response, `${method} ${path} should be handled`);
  const json = await response.json();
  return { status: response.status, json };
}

const itineraryBody = {
  title: "Classic northern circuit",
  clientName: "Amina Traveller",
  clientEmail: "amina@example.com",
  clientPhone: "+255 700 111 222",
  adults: 2,
  children: 0,
  startDate: "2027-03-01",
  endDate: "2027-03-03",
  country: "Tanzania",
  regions: ["Arusha", "Tarangire", "Ngorongoro"],
  destinations: ["Tarangire National Park", "Ngorongoro Crater"],
  travelStyle: "mid-range",
  currency: "USD",
  introduction: "Three slow days between the baobabs and the crater rim.",
  days: [
    {
      kind: "arrival",
      title: "Arrive and drive to Tarangire",
      destination: "Tarangire National Park",
      from: "Arusha",
      to: "Tarangire",
      description: "Meet the guide in Arusha and drive south through the Rift Valley.",
      accommodation: { name: "Tarangire River Camp", type: "tented_camp", roomType: "Double", mealPlan: "FB" },
      meals: { breakfast: false, lunch: true, dinner: true, packedLunch: false },
      transport: { vehicle: "Land Cruiser", guide: "Joseph", distanceKm: 120, durationMin: 150 },
      activities: [{ title: "Evening game drive", durationMin: 120 }],
      included: ["Park fees", "Dinner"],
    },
    {
      kind: "explore",
      title: "Silale swamp and river circuits",
      destination: "Tarangire National Park",
      from: "Tarangire River Camp",
      to: "Tarangire River Camp",
      description: "A full day among the herds, with a midday rest in camp.",
      accommodation: { name: "Tarangire River Camp", type: "tented_camp", roomType: "Double", mealPlan: "FB" },
      meals: { breakfast: true, lunch: true, dinner: true, packedLunch: true },
      transport: { vehicle: "Land Cruiser", guide: "Joseph", distanceKm: 60, durationMin: 240 },
      activities: [{ title: "Sunrise game drive", durationMin: 180 }, { title: "Swamp walk", durationMin: 90, optional: true }],
    },
    {
      kind: "departure",
      title: "Crater rim and return",
      destination: "Ngorongoro Crater",
      from: "Tarangire",
      to: "Arusha",
      description: "Descend to the crater floor early, then climb back to Arusha.",
      accommodation: { name: "", type: "", roomType: "", mealPlan: "" },
      meals: { breakfast: true, lunch: true, dinner: false, packedLunch: true },
      transport: { vehicle: "Land Cruiser", guide: "Joseph", distanceKm: 210, durationMin: 300 },
      activities: [{ title: "Crater descent", durationMin: 240 }],
    },
  ],
  costs: [
    { category: "accommodation", label: "Tented camp", unit: "per_room_night", qty: 1, unitPrice: 200 },
    { category: "park_fees", label: "Park fees", unit: "per_adult", qty: 1, unitPrice: 100 },
    { category: "vehicle", label: "Land Cruiser", unit: "per_vehicle_day", qty: 1, unitPrice: 50 },
    { category: "meals", label: "Meals", unit: "per_person", qty: 1, unitPrice: 20 },
  ],
  pricing: {
    mode: "markup",
    markupBp: 2500,
    taxMode: "exclusive",
    taxes: [{ id: "t", label: "VAT", kind: "percent", rateBp: 1800 }],
    deposit: { kind: "percent", valueBp: 2000 },
  },
};

let operatorA;
let operatorB;
let itineraryA;
let issueOne;
let issueTwo;
let bookingA;

test("operator workspaces are created and isolated", async () => {
  const setupA = await call("POST", "/api/operator/setup", {
    token: TOKEN_A,
    body: { companyName: "Savannah Trails", currency: "USD", phone: "+255 700 000 001" },
  });
  assert.equal(setupA.status, 201);
  assert.equal(setupA.json.operator.companyName, "Savannah Trails");
  operatorA = setupA.json.operator;

  const setupB = await call("POST", "/api/operator/setup", {
    token: TOKEN_B,
    body: { companyName: "Kilimanjaro Journeys", currency: "USD", phone: "+255 700 000 002" },
  });
  assert.equal(setupB.status, 201);
  operatorB = setupB.json.operator;
  assert.notEqual(operatorA.id, operatorB.id);

  const session = await call("GET", "/api/operator/session", { token: TOKEN_A });
  assert.equal(session.json.operator.id, operatorA.id);
  assert.equal(session.json.membership.role, "owner");
});

test("an operator builds a three-day itinerary with verified arithmetic", async () => {
  const created = await call("POST", "/api/operator/itineraries", { token: TOKEN_A, body: itineraryBody });
  assert.equal(created.status, 201);
  itineraryA = created.json.itinerary;
  assert.equal(itineraryA.days.length, 3);
  assert.equal(itineraryA.daysCount, 3);
  assert.equal(itineraryA.nightsCount, 2);
  assert.equal(itineraryA.days[2].date, "2027-03-03");
  assert.match(itineraryA.reference, /^[A-Z]{3}-[A-Z2-9]{6}$/);
  assert.equal(created.json.quote.costSubtotal, 790);
  assert.equal(created.json.quote.clientTotal, 1165.25);
  assert.equal(created.json.quote.depositAmount, 233.05);
  assert.ok(Array.isArray(created.json.warnings));
});

test("client list is tenant scoped", async () => {
  const created = await call("POST", "/api/operator/clients", {
    token: TOKEN_A,
    body: { name: "Amina Traveller", email: "amina@example.com", phone: "+255 700 111 222" },
  });
  assert.equal(created.status, 201);
  const a = await call("GET", "/api/operator/clients", { token: TOKEN_A });
  const b = await call("GET", "/api/operator/clients", { token: TOKEN_B });
  assert.equal(a.json.clients.length, 1);
  assert.equal(b.json.clients.length, 0);
});

test("another operator cannot read, edit or issue the itinerary", async () => {
  const read = await call("GET", `/api/operator/itineraries/${itineraryA.id}`, { token: TOKEN_B });
  assert.equal(read.status, 404);
  const patch = await call("PATCH", `/api/operator/itineraries/${itineraryA.id}`, {
    token: TOKEN_B, body: { title: "Hijacked" },
  });
  assert.equal(patch.status, 404);
  const issue = await call("POST", `/api/operator/itineraries/${itineraryA.id}/issue`, { token: TOKEN_B, body: {} });
  assert.equal(issue.status, 404);
});

test("issuing a proposal returns a one-time token and a client-safe snapshot", async () => {
  const issued = await call("POST", `/api/operator/itineraries/${itineraryA.id}/issue`, {
    token: TOKEN_A, body: { validDays: 14 },
  });
  assert.equal(issued.status, 201);
  issueOne = issued.json;
  assert.match(issueOne.token, /^[A-Za-z0-9_-]{40,}$/);
  assert.equal(issueOne.link.url, `/proposal/${issueOne.token}`);

  const publicView = await call("GET", `/api/proposals/${issueOne.token}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.json.state, "active");
  assert.equal(publicView.json.version, 1);
  assert.equal(publicView.json.proposal.pricing.total, 1165.25);
  assert.equal(publicView.json.proposal.days.length, 3);
  const serialized = JSON.stringify(publicView.json);
  assert.ok(!serialized.includes("costSubtotal"));
  assert.ok(!serialized.includes("supplier"));
  assert.ok(!serialized.includes("internalNotes"));
  assert.ok(!serialized.includes("grossProfit"));
});

test("opening is not acceptance; a change request creates a new version", async () => {
  const viewed = await call("POST", `/api/proposals/${issueOne.token}/view`, { body: { name: "Amina" } });
  assert.equal(viewed.status, 200);
  const afterView = await call("GET", `/api/proposals/${issueOne.token}`);
  assert.equal(afterView.json.state, "active");
  assert.equal(afterView.json.acceptedAt, null);

  const changed = await call("POST", `/api/proposals/${issueOne.token}/change-request`, {
    body: { name: "Amina Traveller", email: "amina@example.com", message: "Could day three finish earlier?" },
  });
  assert.equal(changed.status, 200);

  const detail = await call("GET", `/api/operator/itineraries/${itineraryA.id}`, { token: TOKEN_A });
  assert.equal(detail.json.itinerary.status, "changes_requested");
  assert.ok(detail.json.events.some((event) => event.type === "change_requested"));

  const issued = await call("POST", `/api/operator/itineraries/${itineraryA.id}/issue`, {
    token: TOKEN_A, body: { validDays: 21 },
  });
  assert.equal(issued.status, 201);
  issueTwo = issued.json;

  const v1 = await call("GET", `/api/proposals/${issueOne.token}`);
  assert.equal(v1.json.state, "superseded");
  const staleAccept = await call("POST", `/api/proposals/${issueOne.token}/accept`, {
    body: { name: "Amina Traveller", email: "amina@example.com", confirm: true },
  });
  assert.equal(staleAccept.status, 409);
  assert.equal(staleAccept.json.error, "proposal_superseded");
});

test("the client accepts the current version exactly once", async () => {
  const accepted = await call("POST", `/api/proposals/${issueTwo.token}/accept`, {
    body: { name: "Amina Traveller", email: "amina@example.com", confirm: true, message: "Approved." },
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.version, 2);
  assert.equal(accepted.json.booking.status, "pending");
  assert.equal(accepted.json.booking.total, 1165.25);
  assert.equal(accepted.json.booking.balance, 932.2);

  const again = await call("POST", `/api/proposals/${issueTwo.token}/accept`, {
    body: { name: "Amina Traveller", email: "amina@example.com", confirm: true },
  });
  assert.equal(again.status, 200);
  assert.equal(again.json.alreadyAccepted, true);

  const view = await call("GET", `/api/proposals/${issueTwo.token}`);
  assert.equal(view.json.state, "accepted");
  assert.equal(view.json.booking.status, "pending");
  assert.ok(view.json.events.some((event) => event.type === "accepted"));
});

test("bookings stay private and follow the configured payment rules", async () => {
  const list = await call("GET", "/api/operator/bookings", { token: TOKEN_A });
  assert.equal(list.json.bookings.length, 1);
  bookingA = list.json.bookings[0];

  const foreign = await call("GET", `/api/operator/bookings/${bookingA.id}`, { token: TOKEN_B });
  assert.equal(foreign.status, 404);

  const early = await call("PATCH", `/api/operator/bookings/${bookingA.id}`, {
    token: TOKEN_A, body: { status: "confirmed" },
  });
  assert.equal(early.status, 409);
  assert.equal(early.json.error, "deposit_required");

  const payment = await call("POST", `/api/operator/bookings/${bookingA.id}/payments`, {
    token: TOKEN_A,
    body: { amount: 233.05, method: "bank_transfer", reference: "BT-1001" },
  });
  assert.equal(payment.status, 201);
  assert.equal(payment.json.booking.paidTotal, 233.05);
  assert.equal(payment.json.booking.balance, 932.2);
  assert.equal(payment.json.booking.paymentStatus, "part_paid");

  const overpay = await call("POST", `/api/operator/bookings/${bookingA.id}/payments`, {
    token: TOKEN_A, body: { amount: 1000, method: "cash" },
  });
  assert.equal(overpay.status, 409);
  assert.equal(overpay.json.error, "payment_exceeds_balance");

  const confirmed = await call("PATCH", `/api/operator/bookings/${bookingA.id}`, {
    token: TOKEN_A, body: { status: "confirmed" },
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.json.booking.status, "confirmed");

  const invalid = await call("PATCH", `/api/operator/bookings/${bookingA.id}`, {
    token: TOKEN_A, body: { status: "pending" },
  });
  assert.equal(invalid.status, 409);

  const complete = await call("PATCH", `/api/operator/bookings/${bookingA.id}`, {
    token: TOKEN_A, body: { status: "completed" },
  });
  assert.equal(complete.status, 200);
  assert.equal(complete.json.booking.status, "completed");
});

test("revoked and expired public links stop working", async () => {
  const issued = await call("POST", `/api/operator/itineraries/${itineraryA.id}/issue`, {
    token: TOKEN_A, body: { validDays: 10 },
  });
  assert.equal(issued.status, 201);
  const token = issued.json.token;
  const linkId = issued.json.link.id;

  const revoked = await call("POST", `/api/operator/links/${linkId}/revoke`, { token: TOKEN_A, body: {} });
  assert.equal(revoked.status, 200);
  const gone = await call("GET", `/api/proposals/${token}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.json.error, "proposal_not_found");

  const reissued = await call("POST", `/api/operator/itineraries/${itineraryA.id}/proposals/${issued.json.version.id}/link`, {
    token: TOKEN_A, body: { validDays: 10 },
  });
  assert.equal(reissued.status, 201);
  const liveLink = db.table("proposal_links").find((row) => row.id === reissued.json.link.id);
  assert.ok(liveLink);
  liveLink.expires_at = "2020-01-01T00:00:00.000Z";
  const expired = await call("GET", `/api/proposals/${reissued.json.token}`);
  assert.equal(expired.status, 410);
  assert.equal(expired.json.error, "proposal_expired");
});

test("viewer members are read-only and cannot touch money", async () => {
  const invited = await call("POST", "/api/operator/team", {
    token: TOKEN_A, body: { email: "viewer@example.com", role: "viewer" },
  });
  assert.equal(invited.status, 201);
  const session = await call("GET", "/api/operator/session", { token: TOKEN_VIEWER });
  assert.equal(session.json.membership.role, "viewer");
  assert.equal(session.json.permissions.write, false);

  const patch = await call("PATCH", `/api/operator/itineraries/${itineraryA.id}`, {
    token: TOKEN_VIEWER, body: { title: "Viewer edit" },
  });
  assert.equal(patch.status, 403);
  const payment = await call("POST", `/api/operator/bookings/${bookingA.id}/payments`, {
    token: TOKEN_VIEWER, body: { amount: 10, method: "cash" },
  });
  assert.equal(payment.status, 403);
  const read = await call("GET", `/api/operator/itineraries/${itineraryA.id}`, { token: TOKEN_VIEWER });
  assert.equal(read.status, 200);
});

test("dashboard figures come from stored records", async () => {
  const dashboard = await call("GET", "/api/operator/dashboard", { token: TOKEN_A });
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.json.counts.itineraries, 1);
  assert.equal(dashboard.json.counts.proposalsSent, 3);
  assert.equal(dashboard.json.counts.confirmedBookings, 1);
  assert.equal(dashboard.json.counts.quotedRevenue, 1165.25);
  assert.equal(dashboard.json.recent[0].reference, itineraryA.reference);
});
