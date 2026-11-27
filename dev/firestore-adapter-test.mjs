// Credential-free tests for the Firestore query adapter.
import { createFirestoreDb } from "../functions/firestore.mjs";
import { startFakeFirestore } from "./fake-firestore.mjs";

const harness = await startFakeFirestore();
const db = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: harness.baseUrl,
});

const checks = [];
function expect(label, condition, detail = "") {
  checks.push({ label, ok: !!condition });
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${condition || !detail ? "" : ` — ${detail}`}`);
}
const rows = (result) => {
  if (result.error) throw new Error(`${result.error.code}/${result.error.status}`);
  return result.data;
};

const inserted = rows(await db.from("contacts").insert({
  email: "amina@example.com",
  name: "Amina",
  marketing_opt_in: true,
  tags: ["print", "safari"],
  address: { city: "Arusha", country: "Tanzania" },
  note: null,
}).select("id,email,tags,address,note"));
expect("insert generates an id", typeof inserted[0].id === "string" && inserted[0].id.length > 10);
expect("arrays round-trip", inserted[0].tags?.[1] === "safari");
expect("objects round-trip", inserted[0].address?.city === "Arusha");
expect("null round-trips", inserted[0].note === null);

const found = rows(await db.from("contacts").select("email").eq("email", "amina@example.com").limit(1));
expect("select by equality", found.length === 1 && found[0].email === "amina@example.com");
expect("projection limits fields", Object.keys(found[0]).length === 1);

const missing = rows(await db.from("contacts").select("id").eq("email", "nobody@example.com").limit(1));
expect("empty equality", missing.length === 0);

const absentCollection = rows(await db.from("nothing_here").select("id").limit(3));
expect("missing collection reads empty", absentCollection.length === 0);

const duplicate = rows(await db.from("contacts").insertIfAbsent({
  email: "amina@example.com",
  name: "Duplicate",
}, { onConflict: "email" }).select("id"));
expect("insertIfAbsent rejects a duplicate", duplicate.length === 0);

const [raceLeft, raceRight] = await Promise.all([
  db.from("conversations").insertIfAbsent({ visitor_key: "same-visitor", name: "A" }, { onConflict: "visitor_key" }).select("id"),
  db.from("conversations").insertIfAbsent({ visitor_key: "same-visitor", name: "B" }, { onConflict: "visitor_key" }).select("id"),
]);
expect("insertIfAbsent is race-safe", rows(raceLeft).length + rows(raceRight).length === 1);

rows(await db.from("studio_auth_limiter").insert({ key: "login:test", window_started_at: "2026-01-01T00:00:00.000Z", attempt_count: 1 }));
const bumped = rows(await db.from("studio_auth_limiter")
  .update({ attempt_count: 2 })
  .eq("key", "login:test").eq("attempt_count", 1)
  .select("key,attempt_count"));
expect("compare-and-set update applies", bumped.length === 1 && bumped[0].attempt_count === 2);
const stale = rows(await db.from("studio_auth_limiter")
  .update({ attempt_count: 9 })
  .eq("key", "login:test").eq("attempt_count", 1)
  .select("key"));
expect("stale compare-and-set is rejected", stale.length === 0);

const stamp = "2026-01-01T00:00:00.000Z";
for (let index = 0; index < 3; index += 1) {
  rows(await db.from("studio_sessions").insert({
    token_digest: `digest-${index}`,
    user_id: "user-1",
    revoked_at: null,
    created_at: stamp,
  }));
}
const revoked = rows(await db.from("studio_sessions")
  .update({ revoked_at: "2026-02-01T00:00:00.000Z" })
  .eq("user_id", "user-1")
  .select("token_digest,revoked_at"));
expect("update matches several rows", revoked.length === 3 && revoked.every((row) => row.revoked_at));

const ordered = rows(await db.from("studio_sessions")
  .select("token_digest,created_at")
  .order("token_digest", { ascending: false })
  .limit(2));
expect("order and limit", ordered.length === 2 && ordered[0].token_digest === "digest-2");

const removed = rows(await db.from("studio_sessions")
  .delete().eq("token_digest", "digest-1").select("token_digest"));
expect("delete by equality", removed.length === 1 && harness.rows("studio_sessions").length === 2);

for (let index = 0; index < 340; index += 1) {
  harness.seed("posts", `post-${String(index).padStart(3, "0")}`, { id: `post-${index}`, title: `Post ${index}` });
}
const postsQueryStart = harness.queries.length;
const allPosts = rows(await db.from("posts").select("id").limit(1000));
expect("lists more than one page", allPosts.length === 340);
const postsQueries = harness.queries.slice(postsQueryStart);
expect("structured query pagination follows page tokens", postsQueries.length === 2
  && postsQueries[0].body.pageToken === undefined && postsQueries[1].body.pageToken === "300");

harness.resetQueries();
const limitedPosts = rows(await db.from("posts").select("id").limit(5));
const limitQuery = harness.queries[0];
const limitStats = harness.queryStats.get("posts");
expect("limit is pushed into the structured query", limitedPosts.length === 5
  && limitQuery?.body.structuredQuery.limit === 5);
expect("limited reads stop before scanning the fixture", limitStats?.requests === 1
  && limitStats.documentsScanned === 5 && limitStats.documentsScanned < harness.rows("posts").length);

const queryFixtures = [
  { id: "alpha", title: "Alpha", category: "prints", available: true, rank: 2, secret: "a" },
  { id: "beta", title: "Beta", category: "prints", available: true, rank: 3, secret: "b" },
  { id: "gamma", title: "Gamma", category: "prints", available: false, rank: 4, secret: "c" },
  { id: "delta", title: "Delta", category: "prints", available: true, rank: 1, secret: "d" },
  { id: "epsilon", title: "Epsilon", category: "safari", available: true, rank: 5, secret: "e" },
  { id: "zeta", title: "Zeta", category: "prints", available: true, rank: 3, secret: "f" },
];
for (const fixture of queryFixtures) harness.seed("query_items", fixture.id, fixture);
harness.resetQueries();
const filtered = rows(await db.from("query_items")
  .select("id,title")
  .eq("category", "prints")
  .eq("available", true)
  .order("rank", { ascending: false })
  .limit(2));
expect("structured filtering, ordering and projection preserve results", filtered.length === 2
  && filtered[0].title === "Beta" && filtered[1].title === "Zeta"
  && filtered.every((row) => Object.keys(row).join(",") === "id,title"));
const filterQuery = harness.queries[0];
const structured = filterQuery?.body.structuredQuery;
expect("structured query carries filters, order, projection and limit", structured?.where?.compositeFilter?.op === "AND"
  && structured.where.compositeFilter.filters.length === 2
  && structured.orderBy[0].field.fieldPath === "rank"
  && structured.orderBy[0].direction === "DESCENDING"
  && structured.orderBy[1].field.fieldPath === "__name__"
  && structured.select.fields.map((entry) => entry.fieldPath).join(",") === "id,title"
  && structured.limit === 2);
expect("Firestore projection omits unselected fields", filterQuery?.response.every((result) => (
  Object.keys(result.document.fields).join(",") === "id,title"
)));

const bulkRecords = [{ id: "bulk-a", title: "A" }, { id: "bulk-b", title: "B" }];
const bulkFirst = await db.createRows("bulk_items", bulkRecords);
const bulkSecond = await db.createRows("bulk_items", bulkRecords);
expect("bulk create writes a batch", bulkFirst.copied === 2 && harness.rows("bulk_items").length === 2);
expect("bulk create skips existing documents", bulkSecond.copied === 0 && bulkSecond.present === 2);

const health = await db.health();
expect("health probes the database", health === true);

const networkDb = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: "https://firestore.invalid",
  fetchImpl: async () => { throw new TypeError("network unavailable"); },
});
const networkFailure = await networkDb.from("posts").select("id");
expect("network failures carry a safe diagnostic", networkFailure.error?.code === "firestore_unavailable" && networkFailure.error?.detail === "firestore_network_error");

const serverFailureDb = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: "https://firestore.invalid",
  fetchImpl: async () => new Response(JSON.stringify({ error: { status: "INTERNAL" } }), { status: 500 }),
});
const serverFailure = await serverFailureDb.from("posts").select("id");
expect("provider failures retain their safe status", serverFailure.error?.code === "firestore_unavailable" && serverFailure.error?.detail === "INTERNAL");

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} adapter checks passed`);
await harness.close();
if (failed.length) process.exit(1);
