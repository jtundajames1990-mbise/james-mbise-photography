// Local preview API: in-memory fixture data for browser validation only.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { application } from "../functions/routes.mjs";
import { createIdTokenVerifier } from "../functions/firebase-auth.mjs";

class BackendError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

class Query {
  constructor(db, table) {
    this.db = db;
    this.table = table;
    this.filters = [];
    this.mode = "select";
    this.payload = null;
    this.conflict = "";
    this.projection = "*";
    this.limitN = Infinity;
    this.orderBy = null;
  }
  select(cols) { this.projection = cols || "*"; return this; }
  eq(col, val) { this.filters.push([col, val]); return this; }
  order(col, opts = {}) { this.orderBy = [col, opts.ascending !== false]; return this; }
  limit(n) { this.limitN = n; return this; }
  insert(payload) { this.mode = "insert"; this.payload = payload; return this; }
  insertIfAbsent(payload, opts = {}) { this.mode = "insertIfAbsent"; this.payload = payload; this.conflict = opts.onConflict || ""; return this; }
  update(patch) { this.mode = "update"; this.payload = patch; return this; }
  delete() { this.mode = "delete"; return this; }
  async run() {
    const table = this.db.table(this.table);
    if (this.mode === "insert" || this.mode === "insertIfAbsent") {
      let inserted = [];
      if (this.mode === "insertIfAbsent" && this.conflict) {
        const keys = this.conflict.split(",").map((key) => key.trim());
        const exists = table.some((row) => keys.every((key) => row[key] === this.payload[key]));
        if (!exists) inserted = this.db.add(this.table, [this.payload]);
      } else {
        inserted = this.db.add(this.table, [this.payload]);
      }
      return { data: this.db.project(inserted, this.projection), error: null };
    }
    let matched = table.filter((row) => this.filters.every(([col, val]) => row[col] === val));
    if (this.mode === "update") {
      matched.forEach((row) => Object.assign(row, this.payload));
      return { data: this.db.project(matched, this.projection), error: null };
    }
    if (this.mode === "delete") {
      this.db.tables[this.table] = table.filter((row) => !this.filters.every(([col, val]) => row[col] === val));
      return { data: this.db.project(matched, this.projection), error: null };
    }
    if (this.orderBy) {
      const [col, asc] = this.orderBy;
      matched = [...matched].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1));
    }
    return { data: this.db.project(matched.slice(0, this.limitN), this.projection), error: null };
  }
  then(resolve, reject) { return this.run().then(resolve, reject); }
}

class FakeDb {
  constructor() { this.tables = {}; }
  table(name) {
    if (!this.tables[name]) this.tables[name] = [];
    return this.tables[name];
  }
  add(name, records) {
    const inserted = records.map((record) => ({ id: record.id || crypto.randomUUID(), ...record }));
    this.table(name).push(...inserted);
    return inserted;
  }
  project(records, projection) {
    if (!projection || projection === "*") return records;
    return records.map((row) => Object.fromEntries(projection.split(",").map((col) => [col.trim(), row[col.trim()]])));
  }
  from(name) { return new Query(this, name); }
}

const now = new Date().toISOString();
const db = new FakeDb();
db.add("posts", [
  {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "the-long-wait",
    title: "The long wait at Silale",
    excerpt: "Patience is most of the work. The rest is knowing where to stand.",
    body: "The swamp was quiet for three hours. We had stopped the engine and let the morning settle around us.\n\n## In the grass\n\nNothing moved until it did — a herd of elephants coming down to drink, one after another, in the order they had decided long before we arrived.\n\n> You do not photograph the moment. You wait until it agrees to happen.\n\nThe light lasted eleven minutes. We stayed another hour, because leaving would have broken the spell.",
    image: "/photos/james-still-water.jpg",
    category: "Field notes",
    published: true,
    published_at: now,
    created_at: now,
    updated_at: now,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "first-light-on-the-rim",
    title: "First light on the rim",
    excerpt: "A note on the Ngorongoro highlands and the road before sunrise.",
    body: "We left Arusha before the town had woken. The road climbs slowly, then all at once.\n\nBy the time the crater appeared, the light was already moving across the floor. There is no second chance at that hour.",
    image: "/photos/james-north-ridge.jpg",
    category: "Travel",
    published: true,
    published_at: now,
    created_at: now,
    updated_at: now,
  },
]);

const orderId = "33333333-3333-4333-8333-333333333333";
const orderItems = [{
  workSlug: "atlas",
  title: "Matriarch",
  image: "/photos/james-atlas.jpg",
  sizeLabel: "Medium",
  sizeDimensions: "50 × 70 cm",
  frameLabel: "Black oak",
  qty: 2,
  unitPrice: 330,
}];
db.add("orders", [{
  id: orderId,
  idempotency_key: "44444444-4444-4444-8444-444444444444",
  order_number: "JM-DEMO01",
  customer_name: "Amina Demo",
  email: "amina@example.com",
  phone: "+255 700 000 000",
  address: "12 Test Road\nArusha\nTanzania",
  notes: "Please sign the certificate to Amina.",
  items: orderItems,
  subtotal: 660,
  shipping: 0,
  total: 660,
  status: "new",
  created_at: now,
}]);
db.add("invoices", [{
  id: "55555555-5555-4555-8555-555555555555",
  order_id: orderId,
  invoice_number: "INV-DEMO1234",
  customer_name: "Amina Demo",
  email: "amina@example.com",
  phone: "+255 700 000 000",
  address: "12 Test Road\nArusha\nTanzania",
  items: orderItems,
  subtotal: 660,
  shipping: 0,
  discount: 0,
  total: 660,
  status: "issued",
  notes: null,
  due_at: "2026-12-19",
  paid_at: null,
  issued_at: now,
  updated_at: now,
}]);
db.add("customer_notices", [{
  id: "66666666-6666-4666-8666-666666666666",
  order_id: orderId,
  order_number: "JM-DEMO01",
  email: "amina@example.com",
  phone: "+255 700 000 000",
  subject: "Order JM-DEMO01 received — James Mbise",
  body: "Hello Amina Demo,\n\nThank you for your order JM-DEMO01. It has reached the studio in Arusha.\n\nInvoice INV-DEMO1234 is ready to view: /invoice/INV-DEMO1234\n\nTotal: $660\n\nJames Mbise\nArusha, Tanzania",
  status: "ready",
  created_at: now,
}]);
const groupId = "77777777-7777-4777-8777-777777777777";
db.add("safari_groups", [{
  id: groupId,
  slug: "tarangire-dry-season",
  title: "Tarangire in the dry season",
  destination: "Tarangire National Park",
  start_date: "2027-09-12",
  end_date: "2027-09-16",
  price: 2400,
  deposit: 400,
  seats: 6,
  description: "Four nights in the park when the herds gather at the river. Slow mornings, long afternoons, and time to wait for the light.\n\nA small group, hosted by James, with game drives built around photography rather than a checklist.",
  itinerary: "Day 1 | Arusha to Tarangire | Drive south and settle into camp before an evening game drive.\nDay 2 | Silale swamp | A full day with the herds and the light on the water.\nDay 3 | River circuits | Early drive, midday rest, late afternoon among the baobabs.\nDay 4 | Tarangire | A final morning in the park before returning to Arusha.",
  image: "/photos/james-north-ridge.jpg",
  status: "open",
  created_at: now,
  updated_at: now,
}]);
db.add("safari_requests", [{
  id: "88888888-8888-4888-8888-888888888888",
  group_id: groupId,
  name: "Neema Demo",
  email: "neema@example.com",
  phone: "+255 712 000 000",
  party_size: 2,
  message: "Travelling with my sister.",
  status: "new",
  created_at: now,
}]);
db.add("contacts", [{
  id: "99999999-9999-4999-8999-999999999999",
  email: "amina@example.com",
  name: "Amina Demo",
  phone: "+255 700 000 000",
  source: "checkout",
  marketing_opt_in: true,
  created_at: now,
  updated_at: now,
}]);
db.add("notifications", [{
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  kind: "order",
  reference: "JM-DEMO01",
  subject: "New order JM-DEMO01 — $660",
  body: "Amina Demo placed order JM-DEMO01 for $660.",
  email_status: "ready",
  whatsapp_status: "ready",
  created_at: now,
}]);

// Operator proposal fixtures minted through the real API (scripts in the
// operator test suite), so the public proposal page can be exercised locally:
// active, superseded, expired, and accepted states with a pending booking.
const proposalFixtures = JSON.parse(readFileSync(new URL("./proposal-fixtures.json", import.meta.url), "utf8"));
for (const table of ["proposal_links", "proposal_versions", "op_bookings", "proposal_events"]) {
  if (proposalFixtures[table]?.length) db.add(table, proposalFixtures[table]);
}
console.log("Proposal preview tokens:", proposalFixtures.tokens);

// The desk UI is gated by a studio session cookie, so the preview fixture carries
// its own signed-in owner; login itself is exercised by dev/routes-smoke.mjs.
const previewSession = randomBytes(32).toString("base64url");
const previewUserId = "studio-preview";
db.add("studio_users", [{
  id: previewUserId,
  email: "hello@jamesmbise.photo",
  created_at: now,
  recovery_hashes: "[]",
  totp_secret: "",
}]);
db.add("studio_sessions", [{
  token_digest: createHash("sha256").update(previewSession).digest("hex"),
  user_id: previewUserId,
  created_at: now,
  expires_at: new Date(Date.now() + 86400000).toISOString(),
  revoked_at: null,
}]);

const handle = application({
  db,
  requireUser: () => ({ id: "owner-1", name: "James Mbise", picture: "" }),
  verifyIdToken: createIdTokenVerifier(),
  BackendError,
});

const server = createServer(async (req, res) => {
  if (!req.url?.startsWith("/functions/v1/app")) {
    res.writeHead(404).end("Not found");
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request(`http://127.0.0.1:8000${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  try {
    const response = await handle({ request });
    const headers = Object.fromEntries(response.headers.entries());
    if (!(req.headers.cookie || "").includes(`studio_session=${previewSession}`)) {
      headers["set-cookie"] = `studio_session=${previewSession}; Path=/; HttpOnly; SameSite=Lax`;
    }
    res.writeHead(response.status, headers);
    res.end(await response.text());
  } catch (error) {
    const status = error?.status || 500;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: error?.code || "server_error" }));
  }
});

server.listen(8000, "127.0.0.1", () => {
  console.log("Preview API on http://127.0.0.1:8000");
});