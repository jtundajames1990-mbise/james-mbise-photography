// Credential-free smoke test for the studio routes (local fixture DB, not deployment).
import { createHmac } from "node:crypto";
import { application } from "../functions/routes.mjs";
import { STORE_CATEGORIES } from "../functions/store-catalog.mjs";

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
        const keys = this.conflict.split(",").map((k) => k.trim());
        const exists = table.some((row) => keys.every((key) => row[key] === this.payload[key]));
        if (!exists) inserted = this.db.add(this.table, [this.payload]);
      } else {
        inserted = this.db.add(this.table, [this.payload]);
      }
      return { data: this.db.project(inserted, this.projection), error: null };
    }
    let matched = table.filter((row) => this.filters.every(([col, val]) => row[col] === val));
    if (this.mode === "delete") {
      this.db.tables[this.table] = table.filter((row) => !this.filters.every(([col, val]) => row[col] === val));
      return { data: this.db.project(matched, this.projection), error: null };
    }
    if (this.mode === "update") {
      matched.forEach((row) => Object.assign(row, this.payload));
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
  constructor() {
    this.tables = {
      orders: [], contacts: [], conversations: [], messages: [], campaigns: [], notifications: [],
      studio_users: [], studio_sessions: [], studio_auth_limiter: [],
    };
  }
  table(name) {
    if (!this.tables[name]) this.tables[name] = [];
    return this.tables[name];
  }
  add(name, records) {
    const inserted = records.map((record) => ({
      id: record.id || crypto.randomUUID(),
      ...record,
    }));
    this.tables[name].push(...inserted);
    return inserted;
  }
  project(records, projection) {
    if (!projection || projection === "*") return records;
    return records.map((row) => Object.fromEntries(projection.split(",").map((col) => [col.trim(), row[col.trim()]])));
  }
  from(name) { return new Query(this, name); }
}

const useFirestore = process.env.SMOKE_DB === "firestore";
let firestoreHarness = null;
let db;
if (useFirestore) {
  const [{ createFirestoreDb }, { startFakeFirestore }] = await Promise.all([
    import("../functions/firestore.mjs"),
    import("./fake-firestore.mjs"),
  ]);
  firestoreHarness = await startFakeFirestore({ projectId: "test-project" });
  db = createFirestoreDb({
    projectId: "test-project",
    accessToken: "test-token",
    baseUrl: firestoreHarness.baseUrl,
  });
} else {
  db = new FakeDb();
}
const requireUser = () => ({ id: "owner-1", name: "James Mbise", picture: "" });

// The real Function verifies Firebase ID tokens against Identity Toolkit. The
// smoke test injects an equivalent verifier and uses opaque test tokens so no
// Firebase credentials or network access are needed.
const identities = new Map();
function issueToken(identity) {
  const token = `test.${crypto.randomUUID()}.${"x".repeat(120)}`;
  identities.set(token, identity);
  return token;
}
const verifyIdToken = async (token) => identities.get(token) || null;

const handle = application({
  db,
  requireUser,
  verifyIdToken,
  BackendError,
  backend: useFirestore ? "firestore" : "sites",
  webhookSecret: "smoke-webhook-secret",
});

async function tableRows(name) {
  if (!useFirestore) return db.table(name);
  const result = await db.from(name).select("*").limit(5000);
  if (result.error) throw new Error(`${name}: ${result.error.code}/${result.error.status}`);
  return result.data;
}
async function seedRows(name, records) {
  if (!useFirestore) return db.add(name, records);
  const result = await db.from(name).insert(records);
  if (result.error) throw new Error(`${name}: ${result.error.code}/${result.error.status}`);
  return result.data;
}

let sessionCookie = "";

async function call(method, path, body, headers = {}) {
  const merged = { ...headers };
  if (body) merged["Content-Type"] = "application/json";
  if ((path.startsWith("/api/studio") || path.startsWith("/api/admin")) && method !== "GET") merged["x-studio-request"] = "1";
  if (sessionCookie) merged.Cookie = sessionCookie;
  const request = new Request(`https://localhost/functions/v1/app${path}`, {
    method,
    headers: merged,
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await handle({ request }).catch((error) => {
    if (error?.code) return Response.json({ ok: false, error: error.code }, { status: error.status || 500 });
    throw error;
  });
  const cookie = response.headers.get("set-cookie");
  if (cookie) sessionCookie = cookie.split(";")[0];
  const data = await response.json();
  return { status: response.status, data, headers: response.headers };
}

// RFC 6238 SHA-1, 6 digits, 30-second steps — computed independently of the
// server module so the smoke test exercises a real verifier, not itself.
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(value) {
  let bits = 0;
  let acc = 0;
  const out = [];
  for (const ch of value.toUpperCase()) {
    const index = BASE32.indexOf(ch);
    if (index < 0) return null;
    acc = ((acc << 5) | index) >>> 0;
    bits += 5;
    if (bits >= 8) {
      out.push((acc >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function totpNow(secret) {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  message.writeUInt32BE(counter >>> 0, 4);
  const mac = createHmac("sha1", base32Decode(secret)).update(message).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 1e6).padStart(6, "0");
}

const checks = [];
function expect(label, condition, detail = "") {
  checks.push({ label, ok: !!condition, detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${condition || !detail ? "" : ` — ${detail}`}`);
}

const visitorKey = crypto.randomUUID();
const orderKey = crypto.randomUUID();

const health = await call("GET", "/api/health");
expect("health", health.status === 200 && health.data.ok === true && health.data.backend === (useFirestore ? "firestore" : "sites"));

const order = await call("POST", "/api/orders", {
  key: orderKey,
  name: "Amina Test",
  email: "amina@example.com",
  phone: "+255 700 000 000",
  address: "12 Test Road, Arusha, Tanzania",
  newsletter: true,
  items: [{ slug: "atlas", size: "M", frame: "black", qty: 2 }],
});
expect("order created", order.status === 201 && order.data.number?.startsWith("JM-"), JSON.stringify(order.data));
expect("order totals computed server-side", order.data.subtotal === 660 && order.data.shipping === 0 && order.data.total === 660, JSON.stringify(order.data));
expect("order item labelled", order.data.items?.[0]?.title === "Matriarch" && order.data.items[0].frameLabel === "Black oak");
expect("invoice issued automatically", typeof order.data.invoiceNumber === "string" && order.data.invoiceNumber.startsWith("INV-"), JSON.stringify(order.data));
expect("customer acknowledgement queued", order.data.noticeStatus === "ready");

const retry = await call("POST", "/api/orders", {
  key: orderKey,
  name: "Amina Test",
  email: "amina@example.com",
  phone: "+255 700 000 000",
  address: "12 Test Road, Arusha, Tanzania",
  items: [{ slug: "atlas", size: "M", frame: "black", qty: 2 }],
});
expect("order retry is idempotent", retry.status === 200 && retry.data.number === order.data.number);
const orderRows = await tableRows("orders");
const contactRows = await tableRows("contacts");
const notificationRows = await tableRows("notifications");
expect("one order row", orderRows.length === 1);
expect("contact captured from checkout", contactRows.some((c) => c.email === "amina@example.com" && c.marketing_opt_in === true));
expect("order alert recorded", notificationRows.some((n) => n.kind === "order"));

const badOrder = await call("POST", "/api/orders", { key: "nope", name: "", email: "x", items: [] });
expect("invalid order rejected", badOrder.status === 400);

const inquiry = await call("POST", "/api/contact", {
  name: "Baraka Test",
  email: "baraka@example.com",
  phone: "+255 711 222 333",
  topic: "Camera rental",
  message: "Do you have the 600mm free next month?",
  newsletter: true,
});
const inquiryContacts = await tableRows("contacts");
expect("contact inquiry saved", inquiry.status === 201 && inquiryContacts.some((c) => c.email === "baraka@example.com" && c.topic === "Camera rental"));

const chat = await call("POST", "/api/chat", {
  visitorKey,
  name: "Neema Test",
  email: "neema@example.com",
  phone: "+255 754 111 222",
  body: "Hello James — is the leopard print available large?",
});
expect("customer chat message saved", chat.status === 201 && chat.data.conversationId);
const poll = await call("GET", `/api/chat?visitorKey=${visitorKey}`);
expect("visitor chat poll", poll.status === 200 && poll.data.messages?.length === 1 && poll.data.messages[0].sender === "customer");
const chatBad = await call("GET", "/api/chat?visitorKey=bad");
expect("invalid visitor key rejected", chatBad.status === 400);

const deskBefore = await call("GET", "/api/studio/session");
expect("desk starts unconfigured", deskBefore.status === 200 && deskBefore.data.configured === false && deskBefore.data.signedIn === false, JSON.stringify(deskBefore.data));

const unauthorized = await call("GET", "/api/admin/overview");
expect("desk routes closed without a session", unauthorized.status === 401 && unauthorized.data.error === "login_required", JSON.stringify(unauthorized.data));

const demoLogin = await call("POST", "/api/studio/demo", {});
expect("demo login issues a short demo cookie", demoLogin.status === 200 && demoLogin.data.demo === true && demoLogin.data.readOnly === true && sessionCookie.startsWith("studio_session=demo."), JSON.stringify(demoLogin.data));
const demoSession = await call("GET", "/api/studio/session");
expect("demo session is clearly marked", demoSession.status === 200 && demoSession.data.signedIn === true && demoSession.data.demo === true && demoSession.data.readOnly === true, JSON.stringify(demoSession.data));
const demoOverview = await call("GET", "/api/admin/overview");
expect("demo overview uses sample records", demoOverview.status === 200 && demoOverview.data.demo === true && demoOverview.data.recentOrders?.[0]?.customer_name === "Amina Demo", JSON.stringify(demoOverview.data));
const demoStore = await call("GET", "/api/admin/store/summary");
expect("demo store summary contains no live totals", demoStore.status === 200 && demoStore.data.catalogue === "demo" && demoStore.data.revenue === 113000, JSON.stringify(demoStore.data));
const demoSecurity = await call("GET", "/api/admin/security");
expect("demo security route does not expose live events", demoSecurity.status === 200 && demoSecurity.data.demo === true && demoSecurity.data.events?.length === 0, JSON.stringify(demoSecurity.data));
const demoWrite = await call("PATCH", `/api/admin/orders/33333333-3333-4333-8333-333333333333`, { status: "confirmed" });
expect("demo rejects live admin writes", demoWrite.status === 403 && demoWrite.data.error === "demo_read_only", JSON.stringify(demoWrite.data));
const demoCustomer = await call("GET", "/api/invoices/INV-DEMO1234");
expect("demo blocks invoice lookup", demoCustomer.status === 403 && demoCustomer.data.error === "demo_read_only", JSON.stringify(demoCustomer.data));
const demoPublic = await call("GET", "/api/posts");
expect("public GET routes remain available in demo", demoPublic.status === 200 && Array.isArray(demoPublic.data.posts), JSON.stringify(demoPublic.data));
const demoLogout = await call("POST", "/api/studio/logout", {});
expect("demo sign out clears the demo cookie", demoLogout.status === 200 && sessionCookie === "studio_session=", JSON.stringify(demoLogout.data));
const demoClosed = await call("GET", "/api/admin/overview");
expect("demo admin closes after sign out", demoClosed.status === 401 && demoClosed.data.error === "login_required", JSON.stringify(demoClosed.data));

const setupStart = await call("POST", "/api/studio/setup/start", {});
expect("setup issues a one-time key", setupStart.status === 200 && /^[A-Z2-7]{32}$/.test(setupStart.data.secret || ""), JSON.stringify(setupStart.data));
const totpSecret = setupStart.data.secret;
const studioToken = issueToken({
  uid: "studio-1",
  email: "hello@jamesmbise.photo",
  emailVerified: true,
  name: "James Mbise",
});
const studioUnverifiedToken = issueToken({
  uid: "studio-1",
  email: "hello@jamesmbise.photo",
  emailVerified: false,
  name: "James Mbise",
});
const studioAuth = { Authorization: `Bearer ${studioToken}` };

const missingTokenSetup = await call("POST", "/api/studio/setup/complete", {
  secret: totpSecret, code: totpNow(totpSecret),
});
expect("setup requires a Firebase ID token", missingTokenSetup.status === 401 && missingTokenSetup.data.error === "invalid_token", JSON.stringify(missingTokenSetup.data));

const badSetupCode = await call("POST", "/api/studio/setup/complete", {
  secret: totpSecret, code: "000000",
}, studioAuth);
expect("setup verifies the authenticator code", badSetupCode.status === 401 && badSetupCode.data.error === "invalid_code");

const setupDone = await call("POST", "/api/studio/setup/complete", {
  secret: totpSecret, code: totpNow(totpSecret),
}, studioAuth);
expect(
  "setup signs in and returns recovery codes",
  setupDone.status === 201 && setupDone.data.recoveryCodes?.length === 8 && sessionCookie.startsWith("studio_session="),
  JSON.stringify(setupDone.data).slice(0, 200),
);
const recoveryCodes = setupDone.data.recoveryCodes;

const sessionAfterSetup = await call("GET", "/api/studio/session");
expect("session reports the studio account", sessionAfterSetup.data.signedIn === true && sessionAfterSetup.data.recoveryCodesLeft === 8, JSON.stringify(sessionAfterSetup.data));

const overview = await call("GET", "/api/admin/overview");
expect("overview counts", overview.status === 200 && overview.data.counts.orders === 1 && overview.data.counts.contacts >= 3);

const orders = await call("GET", "/api/admin/orders");
expect("admin order list", orders.status === 200 && orders.data.orders.length === 1);
const orderId = orders.data.orders[0].id;
const patched = await call("PATCH", `/api/admin/orders/${orderId}`, { status: "confirmed" });
expect("order status update", patched.status === 200 && patched.data.status === "confirmed");

const chats = await call("GET", "/api/admin/chats");
expect("admin chat list", chats.status === 200 && chats.data.chats.length === 1);
const conversationId = chats.data.chats[0].id;
const reply = await call("POST", `/api/admin/chats/${conversationId}/reply`, { body: "Yes — the large is available." });
expect("owner reply saved", reply.status === 201);
const thread = await call("GET", `/api/admin/chats/${conversationId}`);
expect("thread has both sides", thread.data.messages?.length === 2 && thread.data.messages[1].sender === "owner");
const visitorThread = await call("GET", `/api/chat?visitorKey=${visitorKey}`);
expect("visitor sees owner reply", visitorThread.data.messages?.length === 2);

const contacts = await call("GET", "/api/admin/contacts");
expect("contact list exposes phone + opt-in", contacts.status === 200 && contacts.data.contacts.some((c) => c.phone === "+255 711 222 333" && c.marketing_opt_in === true));

const campaign = await call("POST", "/api/admin/campaigns", {
  subject: "Two new prints from Tarangire",
  body: "Hello — two new frames are in the print room this week.",
});
expect("campaign prepared for opted-in contacts", campaign.status === 201 && campaign.data.campaign.recipient_count === 2 && campaign.data.recipients.length === 2, JSON.stringify(campaign.data));

const post = await call("POST", "/api/admin/posts", {
  title: "Smoke test field note",
  excerpt: "A short note from the test fixture.",
  body: "The light came late and stayed for only a few minutes.\n\n## In the grass\n\nNothing moved until it did.",
  category: "Field notes",
  image: "/photos/james-atlas.jpg",
  published: true,
});
expect("journal post created", post.status === 201 && post.data.post?.slug === "smoke-test-field-note", JSON.stringify(post.data));
const publicPosts = await call("GET", "/api/posts");
expect("published journal appears publicly", publicPosts.status === 200 && publicPosts.data.posts?.length === 1);
const publicPost = await call("GET", "/api/posts/smoke-test-field-note");
expect("journal detail readable", publicPost.status === 200 && publicPost.data.post?.body.includes("In the grass"));

const group = await call("POST", "/api/admin/safari-groups", {
  title: "Smoke test safari",
  destination: "Tarangire",
  start_date: "2027-02-10",
  end_date: "2027-02-14",
  price: 2400,
  deposit: 400,
  seats: 6,
  description: "A four-night fixture departure for the smoke test.",
  itinerary: "Day 1 | Arusha to Tarangire | Gates and a slow drive in.",
  image: "/photos/james-north-ridge.jpg",
  status: "open",
});
expect("safari group posted", group.status === 201 && group.data.group?.slug === "smoke-test-safari", JSON.stringify(group.data));
const publicGroups = await call("GET", "/api/safari-groups");
expect("safari group listed publicly", publicGroups.status === 200 && publicGroups.data.groups?.length === 1 && publicGroups.data.groups[0].seatsTaken === 0);
const join = await call("POST", "/api/safari-groups/smoke-test-safari/join", {
  name: "Joiner Test",
  email: "joiner@example.com",
  phone: "+255 712 345 678",
  partySize: 2,
  message: "Travelling with a friend.",
});
expect("safari request accepted", join.status === 201 && join.data.ok === true);
const adminGroups = await call("GET", "/api/admin/safari-groups");
expect("admin sees group seats", adminGroups.status === 200 && adminGroups.data.groups?.length === 1);
const adminRequests = await call("GET", "/api/admin/safari-requests");
const requestId = adminRequests.data.requests?.[0]?.id;
expect("owner sees safari request", adminRequests.status === 200 && adminRequests.data.requests?.length === 1 && adminRequests.data.requests[0].party_size === 2);
const confirmRequest = await call("PATCH", `/api/admin/safari-requests/${requestId}`, { status: "confirmed" });
expect("safari request confirmed", confirmRequest.status === 200 && confirmRequest.data.status === "confirmed");
const groupAfter = await call("GET", "/api/safari-groups/smoke-test-safari");
expect("confirmed guests counted", groupAfter.data.group?.seatsTaken === 2);

// ---- invoices -------------------------------------------------------------
// A dedicated forwarded address keeps the 150-write window from being shared
// with the rest of the suite.
const invoiceNet = { "x-forwarded-for": "198.51.100.240" };
const invoiceNumber = order.data.invoiceNumber;

const anonymousInvoice = await handle({
  request: new Request("https://localhost/functions/v1/app/api/admin/invoices", { method: "GET" }),
}).catch((error) => Response.json({ ok: false, error: error.code }, { status: error.status || 500 }));
expect(
  "invoice administration requires the studio session",
  anonymousInvoice.status === 401 && (await anonymousInvoice.json()).error === "login_required",
);

const profiles = await call("GET", "/api/admin/invoices/profiles", undefined, invoiceNet);
expect(
  "invoice profiles expose both businesses",
  profiles.status === 200 &&
    profiles.data.profiles?.length === 2 &&
    profiles.data.profiles.some((p) => p.profileKey === "photographer" && p.currency === "USD" && p.invoicePrefix === "INV") &&
    profiles.data.profiles.some((p) => p.profileKey === "safari_store" && p.currency === "TZS" && p.defaultTaxRateBp === 1800 && p.taxInclusive === true),
  JSON.stringify(profiles.data).slice(0, 300),
);

const profileSaved = await call("PUT", "/api/admin/invoices/profiles/photographer", {
  businessName: "James Mbise Photographer",
  email: "hello@jamesmbise.photo",
  phone: "+255 747 534 320",
  website: "https://james-photography-8twh6hazued.qoder.website",
  address: "Arusha, Tanzania",
  footerNote: "Fine-art wildlife photography, printed and signed in Arusha.",
  paymentInstructions: "Bank transfer in USD.",
  currency: "USD",
  invoicePrefix: "INV",
  defaultDueDays: 14,
  taxLabel: "VAT",
  defaultTaxRateBp: 0,
  taxInclusive: false,
  shippingTaxable: false,
}, invoiceNet);
expect("invoice profile is editable", profileSaved.status === 200 && profileSaved.data.profile?.businessName === "James Mbise Photographer", JSON.stringify(profileSaved.data).slice(0, 300));
const badProfile = await call("PUT", "/api/admin/invoices/profiles/photographer", { businessName: "", email: "x" }, invoiceNet);
expect("invalid profile rejected", badProfile.status === 400);
const unknownProfile = await call("PUT", "/api/admin/invoices/profiles/someone", { businessName: "X" }, invoiceNet);
expect("unknown profile key rejected", unknownProfile.status === 404);

const allInvoices = await call("GET", "/api/admin/invoices", undefined, invoiceNet);
const orderReceipt = allInvoices.data.invoices?.find((entry) => entry.source === "order");
expect(
  "order receipt appears in the invoice desk",
  allInvoices.status === 200 && orderReceipt?.invoiceNumber === invoiceNumber &&
    orderReceipt.currency === "USD" && orderReceipt.finalized === true,
  JSON.stringify(allInvoices.data).slice(0, 300),
);
const receiptImmutable = await call("PATCH", `/api/admin/invoices/${orderReceipt.id}`, { notes: "changed" }, invoiceNet);
expect("order receipts cannot be edited", receiptImmutable.status === 409 && receiptImmutable.data.error === "invoice_immutable", JSON.stringify(receiptImmutable.data));
const receiptVerify = await call("GET", `/api/invoices/${invoiceNumber}`, undefined, invoiceNet);
expect(
  "legacy number link stays read-only and hides customer data",
  receiptVerify.status === 200 && receiptVerify.data.deprecated === true &&
    receiptVerify.data.invoice.customer === undefined &&
    receiptVerify.data.invoice.amounts.totalMinor === 66000,
  JSON.stringify(receiptVerify.data).slice(0, 300),
);

const draft = await call("POST", "/api/admin/invoices", {
  profileKey: "photographer",
  customerName: "Manual Client",
  email: "manual@example.com",
  phone: "+255 700 111 222",
  address: "1 Studio Road\nArusha",
  items: [
    { description: "Archive print", detail: "70 × 100 cm", quantity: 1, unitPrice: "240.50", taxable: true },
    { description: "Studio visit", quantity: 2, unitPrice: "100.00", taxable: false },
  ],
  shipping: "15.25",
  discount: "10.00",
  taxSettings: { inclusive: false, exempt: false, shippingTaxable: true, label: "VAT", rateBp: 1000 },
  dueDate: "2027-01-15",
  notes: "Standalone invoice from the smoke test.",
}, invoiceNet);
const draftInvoice = draft.data.invoice;
expect(
  "draft invoice totals server-side",
  draft.status === 201 && draftInvoice.status === "draft" &&
    draftInvoice.amounts.subtotalMinor === 44050 &&
    draftInvoice.amounts.discountMinor === 1000 &&
    draftInvoice.amounts.taxMinor === 2503 &&
    draftInvoice.amounts.totalMinor === 47078 &&
    draftInvoice.taxBreakdown?.[0]?.rateBp === 1000,
  JSON.stringify(draft.data).slice(0, 400),
);
expect("drafts carry no verification token", draftInvoice.hasVerification === false && draftInvoice.verificationToken === null);

const draftEdited = await call("PATCH", `/api/admin/invoices/${draftInvoice.id}`, {
  items: [{ description: "Archive print", quantity: 1, unitPrice: "200.00", taxable: true }],
  shipping: "0",
  discount: "0",
}, invoiceNet);
expect(
  "draft edits recompute totals server-side",
  draftEdited.status === 200 && draftEdited.data.invoice.amounts.subtotalMinor === 20000 &&
    draftEdited.data.invoice.amounts.taxMinor === 2000 && draftEdited.data.invoice.amounts.totalMinor === 22000,
  JSON.stringify(draftEdited.data).slice(0, 300),
);

const finalized = await call("POST", `/api/admin/invoices/${draftInvoice.id}/finalize`, {}, invoiceNet);
const finalInvoice = finalized.data.invoice;
expect(
  "finalize assigns status, token and issuer snapshot",
  finalized.status === 200 && finalInvoice.finalized === true && finalInvoice.status === "pending" &&
    /^[A-Za-z0-9_-]{43}$/.test(finalInvoice.verificationToken || "") &&
    finalInvoice.issuer?.businessName === "James Mbise Photographer" &&
    finalInvoice.amounts.totalMinor === 22000,
  JSON.stringify(finalized.data).slice(0, 400),
);
const refinalize = await call("POST", `/api/admin/invoices/${draftInvoice.id}/finalize`, {}, invoiceNet);
expect("finalized invoices are immutable", refinalize.status === 409 && refinalize.data.error === "invoice_immutable");
const editFinal = await call("PATCH", `/api/admin/invoices/${draftInvoice.id}`, { notes: "x" }, invoiceNet);
expect("finalized invoice cannot be patched", editFinal.status === 409 && editFinal.data.error === "invoice_immutable");

const token = finalInvoice.verificationToken;
const verifyOne = await call("GET", `/api/invoices/verify/${token}`, undefined, invoiceNet);
expect(
  "token verification returns the public invoice",
  verifyOne.status === 200 && verifyOne.data.invoice?.invoiceNumber === finalInvoice.invoiceNumber &&
    verifyOne.data.invoice.status === "pending" && verifyOne.data.invoice.amounts.totalMinor === 22000 &&
    verifyOne.data.invoice.items?.[0]?.quantity === 1,
  JSON.stringify(verifyOne.data).slice(0, 300),
);
expect(
  "verification never exposes customer details",
  verifyOne.data.invoice.customer === undefined &&
    !JSON.stringify(verifyOne.data).includes("manual@example.com") &&
    !JSON.stringify(verifyOne.data).includes("Manual Client"),
);
const verifyAgain = await call("GET", `/api/invoices/verify/${token}`, undefined, invoiceNet);
const detailAfterScan = await call("GET", `/api/admin/invoices/${finalInvoice.id}`, undefined, invoiceNet);
expect(
  "a scan or reload never marks an invoice paid",
  verifyAgain.status === 200 && detailAfterScan.data.invoice.status === "pending" &&
    detailAfterScan.data.payments.length === 0 && detailAfterScan.data.invoice.amounts.amountPaidMinor === 0,
);
const badToken = await call("GET", `/api/invoices/verify/${"A".repeat(43)}`, undefined, invoiceNet);
expect("unknown verification token is a plain 404", badToken.status === 404 && badToken.data.error === "not_found");

const partial = await call("POST", `/api/admin/invoices/${finalInvoice.id}/payments`, {
  amountMinor: 10000, method: "bank", reference: "TT-001", idempotencyKey: "smoke-payment-1",
}, invoiceNet);
expect(
  "partial payment is recorded with a ledger entry",
  partial.status === 200 && partial.data.invoice.status === "partially_paid" &&
    partial.data.invoice.amounts.amountPaidMinor === 10000 &&
    partial.data.invoice.amounts.balanceDueMinor === 12000 &&
    partial.data.payments.length === 1,
  JSON.stringify(partial.data).slice(0, 300),
);
const replayPayment = await call("POST", `/api/admin/invoices/${finalInvoice.id}/payments`, {
  amountMinor: 10000, method: "bank", idempotencyKey: "smoke-payment-1",
}, invoiceNet);
expect("payment retries are idempotent", replayPayment.status === 200 && replayPayment.data.replayed === true && replayPayment.data.payments.length === 1);
const overpay = await call("POST", `/api/admin/invoices/${finalInvoice.id}/payments`, { amountMinor: 50000, method: "bank" }, invoiceNet);
expect("overpayment is refused", overpay.status === 409 && overpay.data.error === "payment_exceeds_balance");
const badMethod = await call("POST", `/api/admin/invoices/${finalInvoice.id}/payments`, { amountMinor: 100, method: "bitcoin" }, invoiceNet);
expect("unknown payment methods are refused", badMethod.status === 400 && badMethod.data.error === "payment_invalid");

const unsecuredHandle = application({ db, requireUser, verifyIdToken, BackendError, backend: useFirestore ? "firestore" : "sites" });
const unconfigured = await unsecuredHandle({
  request: new Request("https://localhost/functions/v1/app/api/webhooks/invoice-payments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }),
}).catch((error) => Response.json({ ok: false, error: error.code }, { status: error.status || 500 }));
expect(
  "webhook refuses to run without a configured secret",
  unconfigured.status === 503 && (await unconfigured.json()).error === "webhook_unconfigured",
);

const hookPayload = {
  eventId: "evt-smoke-1",
  type: "payment.succeeded",
  invoiceNumber: finalInvoice.invoiceNumber,
  amountMinor: 12000,
  currency: "USD",
  method: "card",
  provider: "stripe",
  reference: "ch_1",
};
const hookSig = createHmac("sha256", "smoke-webhook-secret").update(JSON.stringify(hookPayload)).digest("hex");
const hook = await call("POST", "/api/webhooks/invoice-payments", hookPayload, { ...invoiceNet, "x-invoice-signature": `sha256=${hookSig}` });
expect(
  "signed provider payment settles the invoice",
  hook.status === 200 && hook.data.ok === true && hook.data.status === "paid" && hook.data.balanceDueMinor === 0 && hook.data.replayed === false,
  JSON.stringify(hook.data),
);
const hookReplay = await call("POST", "/api/webhooks/invoice-payments", hookPayload, { ...invoiceNet, "x-invoice-signature": `sha256=${hookSig}` });
expect("provider webhook replays are idempotent", hookReplay.status === 200 && hookReplay.data.replayed === true && hookReplay.data.status === "paid");
const hookBad = await call("POST", "/api/webhooks/invoice-payments", hookPayload, { ...invoiceNet, "x-invoice-signature": `sha256=${"0".repeat(64)}` });
expect("unsigned provider events are rejected", hookBad.status === 401 && hookBad.data.error === "webhook_signature_invalid");
const paidDetail = await call("GET", `/api/admin/invoices/${finalInvoice.id}`, undefined, invoiceNet);
expect(
  "payment ledger keeps both verified entries",
  paidDetail.data.invoice.status === "paid" && paidDetail.data.payments.length === 2 &&
    paidDetail.data.invoice.amounts.amountPaidMinor === 22000 &&
    paidDetail.data.events.filter((event) => event.event === "payment_recorded").length === 2,
  JSON.stringify(paidDetail.data).slice(0, 400),
);

const second = await call("POST", "/api/admin/invoices", {
  profileKey: "safari_store",
  customerName: "Safari Client",
  email: "safari@example.com",
  items: [{ description: "Acacia Field Shirt", quantity: 1, unitPrice: "45000.00", taxable: true }],
}, invoiceNet);
const secondInvoice = second.data.invoice;
expect(
  "Safari Store invoice uses its inclusive VAT defaults",
  second.status === 201 && secondInvoice.profileKey === "safari_store" &&
    secondInvoice.currency === "TZS" && secondInvoice.invoiceNumber.startsWith("INV-SS-") &&
    secondInvoice.amounts.totalMinor === 4500000 && secondInvoice.amounts.taxMinor === 686441 &&
    secondInvoice.taxSettings.inclusive === true,
  JSON.stringify(second.data).slice(0, 400),
);
const secondFinal = await call("POST", `/api/admin/invoices/${secondInvoice.id}/finalize`, {}, invoiceNet);
expect("Safari Store profile finalizes", secondFinal.status === 200 && secondFinal.data.invoice.finalized === true);
const cancelled = await call("POST", `/api/admin/invoices/${secondInvoice.id}/cancel`, { reason: "Duplicate booking request" }, invoiceNet);
expect(
  "finalized invoice can be cancelled with a reason",
  cancelled.status === 200 && cancelled.data.invoice.status === "cancelled" &&
    cancelled.data.invoice.cancelReason === "Duplicate booking request" &&
    typeof cancelled.data.invoice.cancelledAt === "string",
  JSON.stringify(cancelled.data).slice(0, 300),
);
const cancelAgain = await call("POST", `/api/admin/invoices/${secondInvoice.id}/cancel`, { reason: "again" }, invoiceNet);
expect("cancelling twice is refused", cancelAgain.status === 409 && cancelAgain.data.error === "invoice_cancelled");
const payCancelled = await call("POST", `/api/admin/invoices/${secondInvoice.id}/payments`, { amountMinor: 1000, method: "cash" }, invoiceNet);
expect("payments cannot land on a cancelled invoice", payCancelled.status === 409 && payCancelled.data.error === "invoice_cancelled");
const verifyCancelled = await call("GET", `/api/invoices/verify/${secondFinal.data.invoice.verificationToken}`, undefined, invoiceNet);
expect("verification reflects cancellation", verifyCancelled.status === 200 && verifyCancelled.data.invoice.status === "cancelled");

const throwaway = await call("POST", "/api/admin/invoices", {
  customerName: "Temp",
  email: "temp@example.com",
  items: [{ description: "Draft", quantity: 1, unitPrice: "10.00" }],
}, invoiceNet);
const discarded = await call("POST", `/api/admin/invoices/${throwaway.data.invoice.id}/cancel`, { reason: "Draft discarded" }, invoiceNet);
expect("discarding a draft removes it", discarded.status === 200 && discarded.data.discarded === true);
const discardedDetail = await call("GET", `/api/admin/invoices/${throwaway.data.invoice.id}`, undefined, invoiceNet);
expect("discarded draft is gone", discardedDetail.status === 404);

const corrected = await call("POST", `/api/admin/invoices/${finalInvoice.id}/correct`, { reason: "Wrong customer address" }, invoiceNet);
expect(
  "correction opens a linked draft instead of rewriting history",
  corrected.status === 201 && corrected.data.invoice.status === "draft" &&
    corrected.data.invoice.correctsInvoiceId === finalInvoice.id,
  JSON.stringify(corrected.data).slice(0, 300),
);
const originalAfterCorrect = await call("GET", `/api/admin/invoices/${finalInvoice.id}`, undefined, invoiceNet);
expect(
  "the corrected original is cancelled and audited",
  originalAfterCorrect.data.invoice.status === "cancelled" &&
    /^Corrected by INV-/.test(originalAfterCorrect.data.invoice.cancelReason || "") &&
    originalAfterCorrect.data.events.some((event) => event.event === "corrected"),
  JSON.stringify(originalAfterCorrect.data).slice(0, 300),
);

const concurrent = await Promise.all(Array.from({ length: 6 }, (_, index) => call("POST", "/api/admin/invoices", {
  profileKey: "photographer",
  customerName: `Concurrent ${index}`,
  email: "concurrent@example.com",
  items: [{ description: "Session", quantity: 1, unitPrice: "50.00" }],
}, invoiceNet)));
const concurrentNumbers = concurrent.map((entry) => entry.data.invoice?.invoiceNumber);
expect(
  "concurrent drafts get unique invoice numbers",
  concurrent.every((entry) => entry.status === 201) && new Set(concurrentNumbers).size === 6,
  JSON.stringify(concurrentNumbers),
);

const finalList = await call("GET", "/api/admin/invoices", undefined, invoiceNet);
expect(
  "invoice desk lists both sources",
  finalList.status === 200 &&
    finalList.data.invoices.some((entry) => entry.source === "order") &&
    finalList.data.invoices.filter((entry) => entry.source === "manual").length >= 8,
  JSON.stringify(finalList.data.invoices?.map((entry) => entry.invoiceNumber)).slice(0, 300),
);

let verifyThrottled = null;
for (let index = 0; index < 40 && !verifyThrottled; index += 1) {
  const probe = await call("GET", `/api/invoices/verify/${token}`, undefined, invoiceNet);
  if (probe.status === 429) verifyThrottled = probe;
}
expect(
  "verification is rate limited per token",
  verifyThrottled?.data?.error === "rate_limited" && Number(verifyThrottled.headers.get("retry-after")) > 0,
  JSON.stringify(verifyThrottled?.data),
);

const ordersWithNotice = await call("GET", "/api/admin/orders");
const noticeId = ordersWithNotice.data.orders?.[0]?.notice?.id;
expect("customer acknowledgement attached to order", typeof noticeId === "string" && ordersWithNotice.data.orders[0].invoice?.invoice_number === invoiceNumber);
const noticeSent = await call("PATCH", `/api/admin/notices/${noticeId}`, { status: "sent" });
expect("customer acknowledgement marked sent", noticeSent.status === 200 && noticeSent.data.status === "sent");

const alerts = await call("GET", "/api/admin/alerts");
expect("alerts feed", alerts.status === 200 && alerts.data.alerts.length >= 3 && alerts.data.whatsapp === "255747534320");

// ---- Safari Store --------------------------------------------------------
const storeList = await call("GET", "/api/store/products?limit=48");
expect("store demo catalogue fallback", storeList.status === 200 && storeList.data.catalogue === "demo" && storeList.data.products.length >= 18, JSON.stringify(storeList.data).slice(0, 200));
expect("store categories counted", storeList.data.categories?.length === STORE_CATEGORIES.length && storeList.data.categories.some((c) => c.key === "tshirts" && c.count >= 3) && storeList.data.categories.some((c) => c.key === "batiki" && c.count === 8));

const tees = await call("GET", "/api/store/products?category=tshirts&sort=price-asc");
expect("store category filter", tees.status === 200 && tees.data.products.every((p) => p.category === "tshirts"));
expect("store sort by price", tees.data.products[0].price <= tees.data.products[tees.data.products.length - 1].price);

const search = await call("GET", "/api/store/products?q=leopard");
expect("store search", search.status === 200 && search.data.products.length >= 1 && search.data.products.some((p) => /leopard/i.test(p.name)));

const detail = await call("GET", "/api/store/products/acacia-field-shirt");
expect("store product detail", detail.status === 200 && detail.data.product.price === 98000 && detail.data.product.variants.length === 2);
expect("store related products", detail.data.related?.length === 3);
const missingProduct = await call("GET", "/api/store/products/does-not-exist");
expect("store unknown product 404", missingProduct.status === 404);

const shipping = await call("GET", "/api/store/shipping");
expect("store shipping zones", shipping.status === 200 && shipping.data.zones.length === 4 && shipping.data.countries.includes("Tanzania"));

const badDiscount = await call("POST", "/api/store/discounts/validate", { code: "NOPE", subtotal: 100000 });
expect("unknown discount rejected", badDiscount.status === 400);

const discount = await call("POST", "/api/admin/store/discounts", {
  code: "SMOKE10", kind: "percent", amount: 10, minSubtotal: 50000, maxUses: 5,
});
expect("admin discount created", discount.status === 201 && discount.data.discount.code === "SMOKE10");
const validDiscount = await call("POST", "/api/store/discounts/validate", { code: "smoke10", subtotal: 100000 });
expect("discount validated server-side", validDiscount.status === 200 && validDiscount.data.discount === 10000);

const storeKey = crypto.randomUUID();
const storeOrder = await call("POST", "/api/store/orders", {
  key: storeKey,
  name: "Store Test",
  email: "store@example.com",
  phone: "+255 700 111 222",
  country: "Tanzania",
  region: "Arusha",
  city: "Arusha",
  address: "5 Ngome Road",
  notes: "Leave with the studio guard.",
  shippingZoneId: "default:1",
  paymentMethod: "mpesa",
  discountCode: "SMOKE10",
  items: [
    { slug: "matriarch-tee", selections: { size: "m" }, qty: 2 },
    { slug: "still-water-mug", selections: {}, qty: 1 },
  ],
});
expect("store order created in test mode", storeOrder.status === 201 && storeOrder.data.order.number?.startsWith("SS-") && storeOrder.data.testMode === true, JSON.stringify(storeOrder.data).slice(0, 300));
expect(
  "store totals computed server-side",
  storeOrder.data.order.subtotal === 174000 &&
    storeOrder.data.order.discountTotal === 17400 &&
    storeOrder.data.order.shipping === 5000 &&
    storeOrder.data.order.total === 161600,
  JSON.stringify(storeOrder.data.order),
);
expect("store order awaits payment", storeOrder.data.order.status === "awaiting_payment" && storeOrder.data.order.paymentStatus === "pending");
expect("store order reserves but does not commit stock", storeOrder.data.order.stockCommitted === false && (await tableRows("store_products")).length === 0);

const cacheProbeStart = firestoreHarness?.queries.length ?? 0;
const cachedListOne = await call("GET", "/api/store/products?limit=48&includeNewest=true");
const cachedListTwo = await call("GET", "/api/store/products?limit=48&includeNewest=true");
expect("newest products come from real catalogue dates", cachedListOne.data.newest?.length === 4
  && cachedListOne.data.newest.every((product, index, list) => index === 0
    || String(list[index - 1].createdAt) >= String(product.createdAt))
  && cachedListOne.data.newest.every((product) => product.status === "active"));
if (useFirestore) {
  const cacheQueries = firestoreHarness.queries.slice(cacheProbeStart)
    .filter((query) => query.collection === "store_products" || query.collection === "store_orders");
  expect("public catalogue and reservation reads are cached", cacheQueries.length === 2,
    JSON.stringify(cacheQueries.map((query) => query.collection)));
}

const storeRetry = await call("POST", "/api/store/orders", {
  key: storeKey,
  name: "Store Test",
  email: "store@example.com",
  phone: "+255 700 111 222",
  country: "Tanzania",
  city: "Arusha",
  address: "5 Ngome Road",
  shippingZoneId: "default:1",
  paymentMethod: "mpesa",
  items: [{ slug: "matriarch-tee", selections: { size: "m" }, qty: 2 }],
});
expect("store order retry is idempotent", storeRetry.status === 200 && storeRetry.data.order.number === storeOrder.data.order.number);

const oversell = await call("POST", "/api/store/orders", {
  key: crypto.randomUUID(),
  name: "Store Test",
  email: "store@example.com",
  phone: "+255 700 111 222",
  country: "Tanzania",
  city: "Arusha",
  address: "5 Ngome Road",
  shippingZoneId: "default:1",
  paymentMethod: "card",
  items: [{ slug: "matriarch-tee", selections: { size: "m" }, qty: 9 }],
});
expect("reserved stock prevents overselling", oversell.status === 409 && oversell.data.error === "stock_unavailable", JSON.stringify(oversell.data));

const noShip = await call("POST", "/api/store/orders", {
  key: crypto.randomUUID(),
  name: "Store Test",
  email: "store@example.com",
  phone: "+255 700 111 222",
  country: "Brazil",
  city: "Sao Paulo",
  address: "Rua Teste 1",
  shippingZoneId: "default:1",
  paymentMethod: "card",
  items: [{ slug: "still-water-mug", selections: {}, qty: 1 }],
});
expect("unconfigured destination rejected", noShip.status === 400 && noShip.data.error === "shipping_unavailable");

const lookup = await call("POST", "/api/store/orders/lookup", { number: storeOrder.data.order.number, email: "store@example.com" });
expect("order lookup by number + email", lookup.status === 200 && lookup.data.order.number === storeOrder.data.order.number);
const lookupWrong = await call("POST", "/api/store/orders/lookup", { number: storeOrder.data.order.number, email: "other@example.com" });
expect("order lookup rejects wrong email", lookupWrong.status === 404);

const noConsent = await call("POST", "/api/store/newsletter", { email: "news@example.com" });
expect("newsletter requires consent", noConsent.status === 400);
const newsletter = await call("POST", "/api/store/newsletter", { email: "news@example.com", name: "News Test", consent: true });
const newsletterContacts = await tableRows("contacts");
expect("newsletter saves opted-in contact", newsletter.status === 201 && newsletterContacts.some((c) => c.email === "news@example.com" && c.marketing_opt_in === true));

const storeInquiry = await call("POST", "/api/store/inquiries", {
  name: "Inquiry Test",
  email: "inquiry@example.com",
  phone: "+255 755 000 111",
  topic: "Sizing help",
  message: "Which size should I take for the Matriarch tee?",
  consent: true,
});
expect("store inquiry captured", storeInquiry.status === 201);

const summary = await call("GET", "/api/admin/store/summary");
expect("store summary counts", summary.status === 200 && summary.data.counts.orders === 1 && summary.data.counts.awaitingPayment === 1 && summary.data.counts.discounts === 1);
expect("store summary exposes demo mode", summary.data.catalogue === "demo");

const storeOrders = await call("GET", "/api/admin/store/orders");
const storeOrderId = storeOrders.data.orders?.[0]?.id;
expect("admin sees store orders", storeOrders.status === 200 && storeOrders.data.orders.length === 1 && storeOrderId);

const realProduct = await call("POST", "/api/admin/store/products", {
  name: "Smoke Store Shirt",
  slug: "smoke-store-shirt",
  category: "clothing",
  summary: "A real catalogue fixture product for the smoke test.",
  description: "Created by the smoke test to verify admin product management end to end.",
  price: 90000,
  image: "/photos/james-ascent.jpg",
  gallery: ["/photos/james-ascent.jpg"],
  variants: [{ id: "size", label: "Size", options: [{ id: "m", label: "M", priceDelta: 0, stock: 5 }, { id: "l", label: "L", priceDelta: 3000, stock: 2 }] }],
  stock: 0,
  sku: "JM-XX-001",
  status: "active",
  featured: true,
  demo: false,
});
expect("admin product created", realProduct.status === 201 && realProduct.data.product.slug === "smoke-store-shirt" && realProduct.data.product.variants.length === 1, JSON.stringify(realProduct.data).slice(0, 200));

const liveList = await call("GET", "/api/store/products");
expect("live catalogue replaces demo fallback", liveList.status === 200 && liveList.data.catalogue === "live" && liveList.data.products.length === 1);

const productId = realProduct.data.product.id;
const patchedProduct = await call("PATCH", `/api/admin/store/products/${productId}`, { price: 95000, featured: false });
expect("admin product patched", patchedProduct.status === 200 && patchedProduct.data.product.price === 95000 && patchedProduct.data.product.featured === false);

const paidOrder = await call("PATCH", `/api/admin/store/orders/${storeOrderId}`, { paymentStatus: "paid", status: "paid", paymentReference: "TEST-REF-1" });
expect("payment confirmation allocates stock", paidOrder.status === 200 && paidOrder.data.order.paymentStatus === "paid" && paidOrder.data.order.status === "processing" && paidOrder.data.order.stockCommitted === true, JSON.stringify(paidOrder.data).slice(0, 200));
const demoStockRows = await tableRows("store_products");
expect("demo items are not decremented without live rows", demoStockRows.find((p) => p.slug === "smoke-store-shirt")?.variants?.[0]?.options?.[0]?.stock === 5);

const discountAfterPay = await call("POST", "/api/store/discounts/validate", { code: "SMOKE10", subtotal: 100000 });
expect("discount still valid after paid use", discountAfterPay.status === 200);
const discountRows = await tableRows("store_discounts");
expect("discount use counted", discountRows[0].uses === 1);

const cancelOrder = await call("PATCH", `/api/admin/store/orders/${storeOrderId}`, { status: "cancelled" });
expect("cancellation releases committed stock", cancelOrder.status === 200 && cancelOrder.data.order.stockCommitted === false && cancelOrder.data.order.status === "cancelled");

// ---- QR link stability across a rename -----------------------------------
// QR codes encode /safari-store/product/<slug>, so a retired slug must keep
// answering rather than dead-ending a customer holding a printed code.
const renamed = await call("PATCH", `/api/admin/store/products/${productId}`, { slug: "smoke-renamed-shirt" });
expect("admin product slug renamed", renamed.status === 200 && renamed.data.product.slug === "smoke-renamed-shirt");

const viaOldSlug = await call("GET", "/api/store/products/smoke-store-shirt");
expect("retired slug still serves the product", viaOldSlug.status === 200 && viaOldSlug.data.product?.slug === "smoke-renamed-shirt");
expect("retired slug reports the canonical address", viaOldSlug.data.redirectedFrom === "smoke-store-shirt");

const viaNewSlug = await call("GET", "/api/store/products/smoke-renamed-shirt");
expect("canonical slug serves without a redirect marker", viaNewSlug.status === 200 && viaNewSlug.data.product?.slug === "smoke-renamed-shirt" && viaNewSlug.data.redirectedFrom === undefined);

// Editing price or a title must not disturb the QR target at all.
const repriced = await call("PATCH", `/api/admin/store/products/${productId}`, { price: 110000, name: "Renamed Smoke Shirt" });
const afterReprice = await call("GET", "/api/store/products/smoke-store-shirt");
expect("price and title edits keep the QR slug resolving",
  repriced.status === 200 && afterReprice.status === 200 && afterReprice.data.product?.slug === "smoke-renamed-shirt");

// A repeat save carrying the same slug must not fork the alias chain.
const sameSlug = await call("PATCH", `/api/admin/store/products/${productId}`, { slug: "smoke-renamed-shirt" });
const aliasRows = await tableRows("store_slug_aliases");
expect("re-saving the same slug records no duplicate alias",
  sameSlug.status === 200 && aliasRows.filter((row) => row.product_id === productId).length === 1, JSON.stringify(aliasRows).slice(0, 200));

// Unpublishing must close the retired address too — no draft content leaks.
const drafted = await call("PATCH", `/api/admin/store/products/${productId}`, { status: "draft" });
const retiredWhileDraft = await call("GET", "/api/store/products/smoke-store-shirt");
const canonicalWhileDraft = await call("GET", "/api/store/products/smoke-renamed-shirt");
expect("draft product hides behind both old and new slugs",
  drafted.status === 200 && retiredWhileDraft.status === 404 && canonicalWhileDraft.status === 404);

const republished = await call("PATCH", `/api/admin/store/products/${productId}`, { status: "active" });
const retiredAfterRepublish = await call("GET", "/api/store/products/smoke-store-shirt");
expect("republishing reopens the retired slug", republished.status === 200 && retiredAfterRepublish.status === 200);

const zone = await call("POST", "/api/admin/store/shipping-zones", {
  name: "Smoke zone", countries: ["Tanzania"], fee: 7000, freeOver: 200000, estimate: "2 days (estimated)", sortOrder: 9,
});
expect("admin shipping zone created", zone.status === 201 && zone.data.zone.name === "Smoke zone");
const zonesAdmin = await call("GET", "/api/admin/store/shipping-zones");
expect("admin shipping zones listed", zonesAdmin.status === 200 && zonesAdmin.data.zones.length === 1);

const design = await call("POST", "/api/admin/store/designs", {
  name: "Smoke design",
  subject: "Elephant",
  collection: "Tarangire",
  photograph: "/photos/james-still-water.jpg",
  placements: ["Chest print", "Full back"],
  status: "active",
});
expect("admin design created", design.status === 201 && design.data.design.placements.length === 2);
const designs = await call("GET", "/api/admin/store/designs");
expect("admin designs listed", designs.status === 200 && designs.data.designs.length === 1);

const inquiries = await call("GET", "/api/admin/store/inquiries");
expect("store inquiries listed", inquiries.status === 200 && inquiries.data.inquiries.some((i) => i.email === "inquiry@example.com"));

const deletedProduct = await call("DELETE", `/api/admin/store/products/${productId}`);
const productsAfterDelete = await tableRows("store_products");
const aliasesAfterDelete = await tableRows("store_slug_aliases");
expect("admin product deleted", deletedProduct.status === 200 && productsAfterDelete.length === 0);
expect("deleting a product retires its slug aliases", aliasesAfterDelete.length === 0, JSON.stringify(aliasesAfterDelete).slice(0, 200));

const imported = await call("POST", "/api/admin/store/products/import-demo");
const importedProducts = await tableRows("store_products");
expect("demo catalogue imported", imported.status === 201 && imported.data.created >= 18 && importedProducts.length >= 18);
const importedList = await call("GET", "/api/store/products?limit=48");
expect("imported demo products are clearly marked", importedList.data.catalogue === "live" && importedList.data.products.every((p) => p.demo === true));

// ---- studio sign-in ------------------------------------------------------
const logout = await call("POST", "/api/studio/logout", {});
expect("sign out clears the session", logout.status === 200 && sessionCookie === "studio_session=");
const closedAfterLogout = await call("GET", "/api/admin/store/summary");
expect("desk closed after sign out", closedAfterLogout.status === 401, JSON.stringify(closedAfterLogout.data));

const invalidTokenLogin = await call("POST", "/api/studio/login", { code: totpNow(totpSecret) }, {
  Authorization: `Bearer ${"y".repeat(140)}`,
});
expect("sign-in rejects an unknown Firebase token", invalidTokenLogin.status === 401 && invalidTokenLogin.data.error === "invalid_token");

const unverifiedLogin = await call("POST", "/api/studio/login", { code: totpNow(totpSecret) }, {
  Authorization: `Bearer ${studioUnverifiedToken}`,
});
expect("unverified Firebase email cannot open the desk", unverifiedLogin.status === 403 && unverifiedLogin.data.error === "email_unverified", JSON.stringify(unverifiedLogin.data));

const wrongCode = await call("POST", "/api/studio/login", { code: "000000" }, studioAuth);
expect("sign-in requires the second factor", wrongCode.status === 401 && wrongCode.data.error === "invalid_code");

const login = await call("POST", "/api/studio/login", { code: totpNow(totpSecret) }, studioAuth);
expect("sign-in with a verified Firebase identity and authenticator code", login.status === 200 && sessionCookie.startsWith("studio_session="), JSON.stringify(login.data));

const storeAfterLogin = await call("GET", "/api/admin/store/summary");
expect("studio account manages the Safari Store", storeAfterLogin.status === 200 && storeAfterLogin.data.counts.orders === 1, JSON.stringify(storeAfterLogin.data).slice(0, 200));

const recoveryLogin = await call("POST", "/api/studio/login", { code: recoveryCodes[0] }, studioAuth);
expect("recovery code signs in and is spent", recoveryLogin.status === 200 && recoveryLogin.data.recoveryCodesLeft === 7, JSON.stringify(recoveryLogin.data));

const reusedRecovery = await call("POST", "/api/studio/login", { code: recoveryCodes[0] }, studioAuth);
expect("spent recovery code cannot be used twice", reusedRecovery.status === 401 && reusedRecovery.data.error === "invalid_code");

const passwordChanged = await call("POST", "/api/studio/password-changed", {});
expect("password change revokes the other desk sessions", passwordChanged.status === 200 && passwordChanged.data.ok === true);

const legacyReset = await call("POST", "/api/studio/reset", { email: "hello@jamesmbise.photo" });
expect("legacy password reset route is gone", legacyReset.status === 404 && legacyReset.data.error === "not_found");
const legacyPassword = await call("POST", "/api/studio/password", { currentPassword: "x" });
expect("legacy password change route is gone", legacyPassword.status === 404 && legacyPassword.data.error === "not_found");

const guessBurst = [];
for (let index = 0; index < 9; index += 1) {
  guessBurst.push(await call("POST", "/api/studio/login", { code: "123456" }, studioAuth));
}
expect("sign-in attempts are rate limited", guessBurst.some((result) => result.status === 429), guessBurst.map((result) => result.status).join(","));

// ---- customer accounts -----------------------------------------------------
const customerToken = issueToken({
  uid: "customer-1",
  email: "store@example.com",
  emailVerified: true,
  name: "Amina Store",
});
const customerUnverifiedToken = issueToken({
  uid: "customer-2",
  email: "store@example.com",
  emailVerified: false,
  name: "Amina Store",
});
const printCustomerToken = issueToken({
  uid: "customer-3",
  email: "amina@example.com",
  emailVerified: true,
  name: "Amina Test",
});
const customerAuth = { Authorization: `Bearer ${customerToken}` };

const anonymousCustomer = await call("GET", "/api/customer/account");
expect("customer account requires a Firebase token", anonymousCustomer.status === 401 && anonymousCustomer.data.error === "invalid_token");

const unknownCustomerToken = await call("GET", "/api/customer/account", undefined, {
  Authorization: `Bearer ${"z".repeat(140)}`,
});
expect("customer account rejects an unknown Firebase token", unknownCustomerToken.status === 401 && unknownCustomerToken.data.error === "invalid_token");

const customerSession = await call("POST", "/api/customer/session", {
  name: "Amina Store",
  phone: "+255 700 111 222",
  marketingOptIn: true,
}, customerAuth);
expect(
  "customer session creates the account",
  customerSession.status === 200 &&
    customerSession.data.customer?.email === "store@example.com" &&
    customerSession.data.customer?.name === "Amina Store" &&
    customerSession.data.customer?.emailVerified === true,
  JSON.stringify(customerSession.data),
);

const customerRows = await tableRows("customers");
expect(
  "customer row is keyed by Firebase uid",
  customerRows.some((row) => row.id === "customer-1" && row.email === "store@example.com" && row.marketing_opt_in === true),
  JSON.stringify(customerRows),
);

const customerProfile = await call("PATCH", "/api/customer/profile", {
  name: "Amina Store",
  phone: "+255 755 222 333",
}, customerAuth);
expect("customer profile update", customerProfile.status === 200 && customerProfile.data.customer?.phone === "+255 755 222 333", JSON.stringify(customerProfile.data));

const customerOrders = await call("GET", "/api/customer/orders", undefined, customerAuth);
expect(
  "customer sees the Safari Store order",
  customerOrders.status === 200 &&
    customerOrders.data.testMode === true &&
    customerOrders.data.orders?.some((entry) => entry.kind === "store" && entry.number === storeOrder.data.order.number && entry.testMode === true),
  JSON.stringify(customerOrders.data).slice(0, 300),
);

const unverifiedOrders = await call("GET", "/api/customer/orders", undefined, {
  Authorization: `Bearer ${customerUnverifiedToken}`,
});
expect("unverified email cannot read order history", unverifiedOrders.status === 403 && unverifiedOrders.data.error === "email_unverified");

const printCustomerOrders = await call("GET", "/api/customer/orders", undefined, {
  Authorization: `Bearer ${printCustomerToken}`,
});
expect(
  "customer sees the print order with USD totals",
  printCustomerOrders.status === 200 &&
    printCustomerOrders.data.orders?.some((entry) => entry.kind === "print" && entry.total === 660 && entry.currency === "USD"),
  JSON.stringify(printCustomerOrders.data).slice(0, 300),
);

const unknownCustomerRoute = await call("GET", "/api/customer/unknown", undefined, customerAuth);
expect("unknown customer route is closed", unknownCustomerRoute.status === 404 && unknownCustomerRoute.data.error === "not_found");

// ---- security system -------------------------------------------------------
const publicSecurity = await call("GET", "/api/site/security");
expect(
  "public security settings describe the baked watermark",
  publicSecurity.status === 200 && publicSecurity.data.watermark?.baked === true && publicSecurity.data.photos?.count > 0,
  JSON.stringify(publicSecurity.data),
);

const bulkIp = "198.51.100.23";
let throttled = null;
for (let index = 0; index < 910; index += 1) {
  const probe = await call("GET", "/api/site/security", undefined, { "x-forwarded-for": bulkIp });
  if (probe.status === 429) { throttled = probe; break; }
}
expect(
  "bulk automated reads are throttled",
  throttled?.data?.error === "rate_limited" && Number(throttled.headers.get("retry-after")) > 0,
  JSON.stringify(throttled?.data),
);

const automation = await call("GET", "/api/posts", undefined, {
  "x-forwarded-for": "198.51.100.77",
  "user-agent": "python-requests/2.31",
});
expect("automation client still served normally", automation.status === 200);

const dashboard = await call("GET", "/api/admin/security");
expect(
  "security dashboard requires the studio session and reports readiness",
  dashboard.status === 200 && dashboard.data.ready === true && dashboard.data.photos?.count === publicSecurity.data.photos?.count,
  JSON.stringify(dashboard.data).slice(0, 300),
);
expect(
  "rate-limit event recorded",
  dashboard.data.summary?.rateLimited24h >= 1 && dashboard.data.events.some((row) => row.kind === "rate_limited"),
);
expect(
  "automation-style client logged",
  dashboard.data.events.some((row) => row.kind === "bot_like"),
  JSON.stringify(dashboard.data.events.map((row) => row.kind)),
);
expect(
  "event rows hold hashes, not addresses",
  dashboard.data.events.every((row) => !row.ip || /^[0-9a-f]{12}…$/.test(row.ip)),
);

const blockIp = "203.0.113.9";
const createdBlock = await call("POST", "/api/admin/security/blocks", { ip: blockIp, hours: 2, note: "smoke test" });
expect("network block created", createdBlock.status === 200 && !!createdBlock.data.block?.id, JSON.stringify(createdBlock.data));

const blockedRead = await call("GET", "/api/site/security", undefined, { "x-forwarded-for": blockIp });
expect("blocked network is refused", blockedRead.status === 403 && blockedRead.data.error === "access_blocked");

const adminBypass = await call("GET", "/api/admin/security", undefined, { "x-forwarded-for": blockIp });
expect("studio session bypasses its own network block", adminBypass.status === 200);

const privateBlock = await call("POST", "/api/admin/security/blocks", { ip: "192.168.1.10" });
expect("private addresses cannot be blocked", privateBlock.status === 400 && privateBlock.data.error === "invalid_block_target");

const removedBlock = await call("POST", "/api/admin/security/blocks/remove", { id: createdBlock.data.block.id });
const afterRemoval = await call("GET", "/api/site/security", undefined, { "x-forwarded-for": blockIp });
const blocksAfterRemoval = await tableRows("security_blocks");
expect(
  "block can be lifted",
  removedBlock.status === 200 && afterRemoval.status === 200 && blocksAfterRemoval.length === 0,
  `${removedBlock.status}/${afterRemoval.status} rows=${blocksAfterRemoval.length}`,
);

const savedSettings = await call("POST", "/api/admin/security/settings", {
  overlay_enabled: true,
  overlay_opacity: 24,
  log_retention_days: 30,
});
expect("security settings saved", savedSettings.status === 200 && savedSettings.data.settings?.overlay_enabled === true);
const preferences = await call("GET", "/api/site/security");
expect(
  "runtime watermark overlay follows the saved settings",
  preferences.data.watermark?.overlay === true && preferences.data.watermark?.overlayOpacity === 24,
  JSON.stringify(preferences.data.watermark),
);

await seedRows("security_events", [{
  id: crypto.randomUUID(),
  kind: "rate_limited",
  route: "/api/old-route",
  method: "GET",
  ip_hash: null,
  user_agent: "",
  detail: "",
  severity: "warning",
  created_at: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
}]);
const prunedDashboard = await call("GET", "/api/admin/security");
const eventsAfterPrune = await tableRows("security_events");
expect(
  "log retention prunes old events",
  prunedDashboard.data.summary?.pruned >= 1 && !eventsAfterPrune.some((row) => row.route === "/api/old-route"),
  JSON.stringify(prunedDashboard.data.summary),
);

// The site must keep selling and answering if the security migration has not
// been applied: every protection degrades to "allow", never to a 500.
class FailingSecurityQuery {
  select() { return this; }
  eq() { return this; }
  limit() { return this; }
  order() { return this; }
  insert() { return this; }
  insertIfAbsent() { return this; }
  update() { return this; }
  delete() { return this; }
  then(resolve) {
    return Promise.resolve({ data: null, error: { code: "PGRST205", status: 404 } }).then(resolve);
  }
}
class MissingSecurityDb extends FakeDb {
  from(name) {
    if (name.startsWith("security_")) return new FailingSecurityQuery();
    return super.from(name);
  }
}
const degradedHandle = application({ db: new MissingSecurityDb(), requireUser, BackendError });
async function degradedCall(method, path, body) {
  const request = new Request(`https://localhost/functions/v1/app${path}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.50" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await degradedHandle({ request });
  return { status: response.status, data: await response.json() };
}
const degradedContact = await degradedCall("POST", "/api/contact", {
  name: "Missing Schema",
  email: "visitor@example.com",
  topic: "Print enquiry",
  message: "Does the site still work before the migration?",
});
expect("site still serves without the security migration", degradedContact.status === 201, JSON.stringify(degradedContact.data));
const degradedSettings = await degradedCall("GET", "/api/site/security");
expect(
  "safe defaults served without the security migration",
  degradedSettings.status === 200 && degradedSettings.data.watermark?.baked === true,
  JSON.stringify(degradedSettings.data),
);

const conflictingOwnerHandle = application({
  db: new FakeDb(),
  requireUser: () => { throw new BackendError("identity_conflict", 409); },
  verifyIdToken,
  BackendError,
});
const conflictingOwnerRequest = new Request("https://localhost/functions/v1/app/api/studio/setup/start", {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-studio-request": "1" },
  body: "{}",
});
const conflictingOwnerResponse = await conflictingOwnerHandle({ request: conflictingOwnerRequest }).catch((error) =>
  Response.json({ ok: false, error: error.code }, { status: error.status || 500 }),
);
const conflictingOwnerData = await conflictingOwnerResponse.json();
expect(
  "stale owner identity asks for re-authentication",
  conflictingOwnerResponse.status === 401 && conflictingOwnerData.error === "owner_signin_required",
  JSON.stringify(conflictingOwnerData),
);

// ---- variant reservation regressions ------------------------------------
const variantCreated = await call("POST", "/api/admin/store/products", {
  slug: "smoke-variant-stock",
  name: "Smoke Variant Stock",
  category: "clothing",
  summary: "A fixture for checking stock reservations by selected variant option.",
  description: "Created by the smoke test to verify mixed-variant cart stock validation.",
  price: 50000,
  image: "/photos/james-ascent.jpg",
  gallery: ["/photos/james-ascent.jpg"],
  variants: [
    {
      id: "colour", label: "Colour", options: [
        { id: "sand", label: "Sand", priceDelta: 0, stock: 6 },
        { id: "forest", label: "Forest", priceDelta: 1000, stock: 8 },
      ],
    },
    {
      id: "size", label: "Size", options: [
        { id: "m", label: "M", priceDelta: 0, stock: 3 },
        { id: "l", label: "L", priceDelta: 2000, stock: 5 },
      ],
    },
  ],
  stock: 0,
  sku: "JM-SMOKE-VARIANT",
  featured: false,
  demo: false,
  status: "active",
});
expect("admin creates a mixed-variant stock fixture", variantCreated.status === 201, JSON.stringify(variantCreated.data).slice(0, 200));
const variantFixture = variantCreated.data.product;
const variantCheckout = (items) => call("POST", "/api/store/orders", {
  key: crypto.randomUUID(),
  name: "Variant Stock Test",
  email: "variant-stock@example.com",
  phone: "+255 700 222 333",
  country: "Tanzania",
  city: "Arusha",
  address: "5 Ngome Road",
  shippingZoneId: zone.data.zone.id,
  paymentMethod: "card",
  items,
});
const initialVariantReservation = await variantCheckout([
  { slug: variantFixture.slug, selections: { size: "m", colour: "sand" }, qty: 2 },
]);
expect("initial variant reservation is created through checkout", initialVariantReservation.status === 201, JSON.stringify(initialVariantReservation.data).slice(0, 200));

const variantDetail = await call("GET", `/api/store/products/${variantFixture.slug}`);
const variantOptionStock = Object.fromEntries(variantDetail.data.product.variants.map((group) => [
  group.id,
  Object.fromEntries(group.options.map((option) => [option.id, option.stock])),
]));
expect(
  "pending reservations reduce only matching variant options",
  variantDetail.status === 200 &&
    variantOptionStock.colour.sand === 4 && variantOptionStock.colour.forest === 8 &&
    variantOptionStock.size.m === 1 && variantOptionStock.size.l === 5 &&
    variantDetail.data.product.stock === 1,
  JSON.stringify(variantOptionStock),
);

const variantOrdersBefore = (await tableRows("store_orders")).length;
const sharedOptionOversell = await variantCheckout([
  { slug: variantFixture.slug, selections: { colour: "sand", size: "l" }, qty: 3 },
  { slug: variantFixture.slug, selections: { size: "l", colour: "forest" }, qty: 3 },
]);
expect(
  "mixed carts aggregate demand for a shared variant option",
  sharedOptionOversell.status === 409 && sharedOptionOversell.data.error === "stock_unavailable",
  JSON.stringify(sharedOptionOversell.data),
);
const requestedVariantOversell = await variantCheckout([
  { slug: variantFixture.slug, selections: { colour: "sand", size: "m" }, qty: 2 },
  { slug: variantFixture.slug, selections: { colour: "forest", size: "l" }, qty: 1 },
]);
expect(
  "insufficient stock rejects only the requested variant",
  requestedVariantOversell.status === 409 && requestedVariantOversell.data.error === "stock_unavailable" &&
    (await tableRows("store_orders")).length === variantOrdersBefore,
  JSON.stringify(requestedVariantOversell.data),
);
const unrelatedVariantOrder = await variantCheckout([
  { slug: variantFixture.slug, selections: { colour: "forest", size: "l" }, qty: 1 },
]);
expect(
  "an unrelated available variant remains purchasable",
  unrelatedVariantOrder.status === 201 && unrelatedVariantOrder.data.order.subtotal === 53000,
  JSON.stringify(unrelatedVariantOrder.data).slice(0, 300),
);
const mixedVariantOrder = await variantCheckout([
  { slug: variantFixture.slug, selections: { size: "m", colour: "sand" }, qty: 1 },
  { slug: variantFixture.slug, selections: { colour: "forest", size: "l" }, qty: 4 },
]);
expect(
  "mixed-variant carts pass when each selected option has stock",
  mixedVariantOrder.status === 201 && mixedVariantOrder.data.order.subtotal === 262000 &&
    mixedVariantOrder.data.order.shipping === 0,
  JSON.stringify(mixedVariantOrder.data).slice(0, 300),
);

const variantDetailAfter = await call("GET", `/api/store/products/${variantFixture.slug}`);
const variantOptionStockAfter = Object.fromEntries(variantDetailAfter.data.product.variants.map((group) => [
  group.id,
  Object.fromEntries(group.options.map((option) => [option.id, option.stock])),
]));
expect(
  "mixed-variant reservations leave unrelated option stock intact",
  variantOptionStockAfter.colour.sand === 3 && variantOptionStockAfter.colour.forest === 3 &&
    variantOptionStockAfter.size.m === 0 && variantOptionStockAfter.size.l === 0,
  JSON.stringify(variantOptionStockAfter),
);

const fallbackReservation = await variantCheckout([
  { slug: "still-water-mug", selections: {}, qty: 2 },
]);
expect("product-level reservation is created through checkout", fallbackReservation.status === 201, JSON.stringify(fallbackReservation.data).slice(0, 200));
const fallbackDetail = await call("GET", "/api/store/products/still-water-mug");
expect(
  "products without variants retain product-level reservations",
  fallbackDetail.status === 200 && fallbackDetail.data.product.demo === true && fallbackDetail.data.product.stock === 16,
  JSON.stringify(fallbackDetail.data.product),
);
const fallbackOversell = await variantCheckout([
  { slug: "still-water-mug", selections: {}, qty: 9 },
  { slug: "still-water-mug", selections: {}, qty: 8 },
]);
expect("product-level fallback still prevents overselling", fallbackOversell.status === 409 && fallbackOversell.data.error === "stock_unavailable");
const fallbackOrder = await variantCheckout([
  { slug: "still-water-mug", selections: {}, qty: 8 },
  { slug: "still-water-mug", selections: {}, qty: 8 },
]);
expect("product-level fallback accepts exact remaining stock", fallbackOrder.status === 201, JSON.stringify(fallbackOrder.data).slice(0, 300));

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
await firestoreHarness?.close();
if (failed.length) process.exit(1);
