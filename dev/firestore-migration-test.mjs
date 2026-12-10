// Tests for the one-time Sites -> Firestore copy.
import { createFirestoreDb, FIRESTORE_TABLES } from "../functions/firestore.mjs";
import { ensureFirestoreMigrated, shouldUseLegacyFallback } from "../functions/migrate.mjs";
import { startFakeFirestore } from "./fake-firestore.mjs";

function sourceDb(tables, failing = new Set(), throwing = new Set(), pagedFailing = new Set(), missing = new Set()) {
  return {
    from(table) {
      let records = tables[table] || [];
      let orderKey = "";
      let rangeStart = 0;
      let rangeEnd = records.length;
      let paged = false;
      return {
        select() { return this; },
        order(column) { orderKey = column; return this; },
        range(start, end) { rangeStart = start; rangeEnd = end; paged = true; return this; },
        limit(count) { rangeStart = 0; rangeEnd = count - 1; paged = false; return this; },
        then(resolve, reject) {
          if (missing.has(table)) {
            return Promise.resolve({ data: null, error: { code: "database_request_failed", status: 404 } }).then(resolve, reject);
          }
          if (pagedFailing.has(table) && paged) {
            return Promise.resolve({ data: null, error: { code: "database_request_failed", status: 500 } }).then(resolve, reject);
          }
          if (throwing.has(table)) {
            const error = new Error("database_invalid_operation");
            error.code = "database_invalid_operation";
            error.status = 500;
            return Promise.reject(error).then(resolve, reject);
          }
          if (failing.has(table)) {
            return Promise.resolve({ data: null, error: { code: "storage_error", status: 503 } }).then(resolve, reject);
          }
          if (orderKey) records = [...records].sort((left, right) => String(left[orderKey]).localeCompare(String(right[orderKey])));
          return Promise.resolve({ data: records.slice(rangeStart, rangeEnd + 1), error: null }).then(resolve, reject);
        },
      };
    },
  };
}

const checks = [];
function expect(label, condition, detail = "") {
  checks.push({ label, ok: !!condition });
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${condition || !detail ? "" : ` — ${detail}`}`);
}

const harness = await startFakeFirestore();
const target = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: harness.baseUrl,
});

const source = sourceDb({
  posts: [{ id: "post-1", slug: "first-night", title: "First night", published: true }],
  store_products: [{ id: "product-1", slug: "acacia-field-shirt", name: "Acacia Field Shirt" }],
  studio_sessions: [{ token_digest: "digest-1", user_id: "user-1", revoked_at: null }],
  security_settings: [{ id: 1, overlay_enabled: true }],
});

const first = await ensureFirestoreMigrated({ source, target });
expect("migration completes", first.status === "done", JSON.stringify(first));
expect("journal post copied", harness.rows("posts").some((row) => row.slug === "first-night"));
expect("product copied", harness.rows("store_products").some((row) => row.slug === "acacia-field-shirt"));
expect("session copied under its digest", harness.rows("studio_sessions").length === 1);
expect("numeric id preserved", harness.rows("security_settings")[0]?.id === 1);

const second = await ensureFirestoreMigrated({ source, target });
expect("marker prevents a second copy", second.status === "done" && second.completed === FIRESTORE_TABLES.length && harness.rows("posts").length === 1);

const retryHarness = await startFakeFirestore();
const retryTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: retryHarness.baseUrl,
});
const partialSource = sourceDb(
  { posts: [{ id: "post-2", slug: "second-night" }] },
  new Set(["store_products"]),
);
const partial = await ensureFirestoreMigrated({ source: partialSource, target: retryTarget });
expect("partial read is reported", partial.status === "partial" && partial.failed?.length === 1, JSON.stringify(partial));
expect("partial run does not mark done", retryHarness.rows("_meta").length === 0);
const repaired = await ensureFirestoreMigrated({
  source: sourceDb({ posts: [{ id: "post-2", slug: "second-night" }] }),
  target: retryTarget,
});
expect("retry completes and skips existing rows", repaired.status === "done" && repaired.present >= 1 && retryHarness.rows("posts").length === 1);

const missingHarness = await startFakeFirestore();
const missingTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: missingHarness.baseUrl,
});
const missing = await ensureFirestoreMigrated({
  source: sourceDb({}),
  target: missingTarget,
});
expect("missing legacy tables are not fatal", missing.status === "done" && missing.missing?.length === 0);

const pageHarness = await startFakeFirestore();
const pageTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: pageHarness.baseUrl,
});
const manyPosts = Array.from({ length: 205 }, (_, index) => ({
  id: `post-${String(index).padStart(3, "0")}`,
  title: `Post ${index}`,
}));
const paged = await ensureFirestoreMigrated({
  source: sourceDb({ posts: manyPosts, studio_sessions: [{ token_digest: "paged-session" }] }),
  target: pageTarget,
});
expect("large tables copy in bounded pages", paged.status === "done" && pageHarness.rows("posts").length === 205, JSON.stringify(paged));
expect("tables without id use their session key", pageHarness.rows("studio_sessions").length === 1);

const errorHarness = await startFakeFirestore();
const errorTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: errorHarness.baseUrl,
});
const thrown = await ensureFirestoreMigrated({
  source: sourceDb({}, new Set(), new Set(["posts"])),
  target: errorTarget,
});
expect("legacy query exceptions become a retryable partial result", thrown.status === "partial" && thrown.failed?.[0]?.code === "database_invalid_operation" && thrown.failed?.[0]?.status === 500, JSON.stringify(thrown));

const absentHarness = await startFakeFirestore();
const absentTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: absentHarness.baseUrl,
});
const absent = await ensureFirestoreMigrated({
  source: sourceDb({}, new Set(), new Set(), new Set(), new Set(["customers"])),
  target: absentTarget,
});
expect("missing legacy tables reported as 404 are skipped", absent.status === "done" && absent.missing?.includes("customers"), JSON.stringify(absent));

const fallbackHarness = await startFakeFirestore();
const fallbackTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: fallbackHarness.baseUrl,
});
const invoiceRows = Array.from({ length: 3 }, (_, index) => ({ id: `invoice-${index}`, invoice_number: `INV-${index}` }));
const fallback = await ensureFirestoreMigrated({
  source: sourceDb({ invoices: invoiceRows }, new Set(), new Set(), new Set(["invoices"])),
  target: fallbackTarget,
});
expect("small tables fall back when paged reads fail", fallback.status === "done" && fallbackHarness.rows("invoices").length === 3, JSON.stringify(fallback));

const resumeHarness = await startFakeFirestore();
const resumeTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: resumeHarness.baseUrl,
});
const resumeSource = sourceDb({ posts: [{ id: "resume-post", title: "Resumed" }] });
const firstSlice = await ensureFirestoreMigrated({ source: resumeSource, target: resumeTarget, maxTables: 1 });
const secondSlice = await ensureFirestoreMigrated({ source: resumeSource, target: resumeTarget, maxTables: 1 });
const finished = await ensureFirestoreMigrated({ source: resumeSource, target: resumeTarget, maxTables: 100 });
expect("migration resumes one table per request", firstSlice.status === "running" && firstSlice.completed === 1 && secondSlice.completed === 2);
expect("resumed migration finishes without losing rows", finished.status === "done" && resumeHarness.rows("posts").length === 1);

const quotaTarget = createFirestoreDb({
  projectId: "test-project",
  accessToken: "test-token",
  baseUrl: "https://firestore.invalid",
  fetchImpl: async () => new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), { status: 429 }),
});
let sourceReads = 0;
let quotaFailure;
try {
  await ensureFirestoreMigrated({
    source: { from() { sourceReads += 1; throw new Error("source should not be read"); } },
    target: quotaTarget,
  });
} catch (error) {
  quotaFailure = error;
}
expect("marker quota failure is safe to identify before copying", quotaFailure?.code === "firestore_unavailable" && quotaFailure?.detail === "RESOURCE_EXHAUSTED" && quotaFailure?.stage === "migration_marker" && sourceReads === 0, JSON.stringify(quotaFailure && { code: quotaFailure.code, detail: quotaFailure.detail, stage: quotaFailure.stage }));
const fallbackState = { ...quotaFailure, status: "failed" };
expect("pre-copy quota and configuration failures select the legacy fallback", shouldUseLegacyFallback(fallbackState) === true && shouldUseLegacyFallback({ ...fallbackState, detail: "INVALID_ARGUMENT" }) === true && shouldUseLegacyFallback({ ...fallbackState, detail: "INTERNAL" }) === false && shouldUseLegacyFallback({ ...fallbackState, stage: "copy" }) === false);

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} migration checks passed`);
await harness.close();
await retryHarness.close();
await missingHarness.close();
await pageHarness.close();
await errorHarness.close();
await absentHarness.close();
await fallbackHarness.close();
await resumeHarness.close();
if (failed.length) process.exit(1);
