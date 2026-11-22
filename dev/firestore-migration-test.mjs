// Tests for the one-time Sites -> Firestore copy.
import { createFirestoreDb } from "../functions/firestore.mjs";
import { ensureFirestoreMigrated } from "../functions/migrate.mjs";
import { startFakeFirestore } from "./fake-firestore.mjs";

function sourceDb(tables, failing = new Set()) {
  return {
    from(table) {
      const result = failing.has(table)
        ? { data: null, error: { code: "storage_error", status: 503 } }
        : { data: tables[table] || [], error: null };
      return {
        select() { return this; },
        limit() { return this; },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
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
expect("marker prevents a second copy", second.status === "done" && harness.rows("posts").length === 1);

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

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} migration checks passed`);
await harness.close();
await retryHarness.close();
await missingHarness.close();
if (failed.length) process.exit(1);
