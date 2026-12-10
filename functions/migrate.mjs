// One-time copy of the existing Sites database into Firestore.
//
// Runs only when the Function is configured for Firestore. Copies are
// create-if-absent, so a retry after a partial run never overwrites data that
// already exists in Firestore. The `_meta/migration` marker is written only
// after every table has been read successfully.

import { FIRESTORE_TABLES } from "./firestore.mjs";

const PAGE_SIZE = 200;
const ORDER_KEYS = {
  security_blocks: "ip_hash",
  security_limiter: "key",
  studio_auth_limiter: "key",
  studio_sessions: "token_digest",
};

async function readRows(source, table) {
  const orderKey = ORDER_KEYS[table] || "id";
  const records = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let result;
    try {
      result = await source.from(table)
        .select("*")
        .order(orderKey, { ascending: true })
        .range(offset, offset + PAGE_SIZE);
    } catch (error) {
      return { data: null, error: { code: error?.code || "database_unavailable", status: error?.status } };
    }
    if (result.error) {
      if (result.error.code === "PGRST205" || result.error.code === "42P01" || result.error.status === 404) return result;
      try {
        const fallback = await source.from(table).select("*").limit(1000);
        if (!fallback.error && Array.isArray(fallback.data) && fallback.data.length < 1000) return fallback;
      } catch {
        // Keep the original paged-read failure.
      }
      return result;
    }
    const page = Array.isArray(result.data) ? result.data : [];
    records.push(...page.slice(0, PAGE_SIZE));
    if (page.length <= PAGE_SIZE) return { data: records, error: null };
  }
}

export function shouldUseLegacyFallback(state) {
  // The marker read happens before any Firestore rows are copied, so a failure
  // here (quota exhaustion or a misconfigured/missing database) can safely keep
  // the site on the working Sites database.
  return state?.status === "failed"
    && state.code === "firestore_unavailable"
    && (state.detail === "RESOURCE_EXHAUSTED" || state.detail === "INVALID_ARGUMENT")
    && state.stage === "migration_marker";
}

export async function ensureFirestoreMigrated({ source, target, now = () => new Date().toISOString(), maxTables = FIRESTORE_TABLES.length }) {
  if (!source || !target) return { status: "skipped" };

  const existing = await target.from("_meta").select("*").eq("id", "migration").limit(1);
  if (existing.error) {
    const failure = new Error(existing.error.code || "firestore_unavailable");
    failure.code = existing.error.code || "firestore_unavailable";
    failure.detail = existing.error.detail || "";
    failure.stage = "migration_marker";
    throw failure;
  }
  const saved = existing.data?.[0];
  if (saved && (saved.status === "done" || saved.completed_at)) {
    return {
      status: "done",
      completedAt: saved.completed_at,
      copied: saved.copied,
      present: saved.present,
      missing: saved.missing,
      completed: FIRESTORE_TABLES.length,
      total: FIRESTORE_TABLES.length,
    };
  }

  const state = {
    id: "migration",
    status: "running",
    table_index: Number.isInteger(saved?.table_index) ? saved.table_index : 0,
    completed_tables: Array.isArray(saved?.completed_tables) ? saved.completed_tables : [],
    copied: Number(saved?.copied) || 0,
    present: Number(saved?.present) || 0,
    missing: Array.isArray(saved?.missing) ? saved.missing : [],
    updated_at: saved?.updated_at || now(),
  };

  let processed = 0;
  while (state.table_index < FIRESTORE_TABLES.length && processed < maxTables) {
    const table = FIRESTORE_TABLES[state.table_index];
    const result = await readRows(source, table);
    if (result.error) {
      if (result.error.code === "PGRST205" || result.error.code === "42P01" || result.error.status === 404) {
        if (!state.missing.includes(table)) state.missing.push(table);
        state.table_index += 1;
        processed += 1;
        continue;
      }
      return {
        status: "partial",
        copied: state.copied,
        present: state.present,
        missing: state.missing,
        failed: [{ table, code: result.error.code, status: result.error.status }],
      };
    }

    const counts = await target.createRows(table, result.data || []);
    state.copied += counts.copied;
    state.present += counts.present;
    state.completed_tables.push(table);
    state.table_index += 1;
    processed += 1;
  }

  state.updated_at = now();
  if (state.table_index >= FIRESTORE_TABLES.length) {
    const marker = {
      ...state,
      status: "done",
      completed_at: now(),
      tables: FIRESTORE_TABLES,
    };
    await target.putRow("_meta", marker);
    return {
      status: "done",
      completedAt: marker.completed_at,
      copied: state.copied,
      present: state.present,
      missing: state.missing,
      completed: FIRESTORE_TABLES.length,
      total: FIRESTORE_TABLES.length,
    };
  }

  await target.putRow("_meta", state);
  return {
    status: "running",
    copied: state.copied,
    present: state.present,
    missing: state.missing,
    completed: state.table_index,
    total: FIRESTORE_TABLES.length,
  };
}
