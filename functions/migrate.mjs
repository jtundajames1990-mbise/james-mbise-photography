// One-time copy of the existing Sites database into Firestore.
//
// Runs only when the Function is configured for Firestore. Copies are
// create-if-absent, so a retry after a partial run never overwrites data that
// already exists in Firestore. The `_meta/migration` marker is written only
// after every table has been read successfully.

import { FIRESTORE_TABLES } from "./firestore.mjs";

export async function ensureFirestoreMigrated({ source, target, now = () => new Date().toISOString() }) {
  if (!source || !target) return { status: "skipped" };

  const existing = await target.from("_meta").select("id,completed_at,tables").eq("id", "migration").limit(1);
  if (existing.error) {
    const failure = new Error(existing.error.code || "firestore_unavailable");
    failure.code = existing.error.code || "firestore_unavailable";
    throw failure;
  }
  if (existing.data?.length) return { status: "done", completedAt: existing.data[0].completed_at };

  let copied = 0;
  let present = 0;
  const missing = [];
  const failed = [];

  for (const table of FIRESTORE_TABLES) {
    const result = await source.from(table).select("*").limit(10000);
    if (result.error) {
      if (result.error.code === "PGRST205" || result.error.code === "42P01") {
        missing.push(table);
        continue;
      }
      failed.push({ table, code: result.error.code });
      continue;
    }
    for (const row of result.data || []) {
      try {
        await target.createRow(table, row);
        copied += 1;
      } catch (error) {
        if (error?.code === "firestore_precondition") {
          present += 1;
          continue;
        }
        failed.push({ table, code: error?.code || "firestore_unavailable" });
      }
    }
  }

  if (failed.length) {
    return { status: "partial", copied, present, missing, failed };
  }

  const marker = {
    id: "migration",
    completed_at: now(),
    tables: FIRESTORE_TABLES,
    copied,
    present,
    missing,
  };
  await target.putRow("_meta", marker);
  return { status: "done", completedAt: marker.completed_at, copied, present, missing };
}
