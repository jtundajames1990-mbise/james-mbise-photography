// Firestore database client for the studio API.
//
// The browser never talks to Firestore. Every read and write goes through the
// Function, which authenticates with a service account and therefore bypasses
// Firestore Security Rules. The rules in firestore.rules stay closed.
//
// The public query surface mirrors the small subset of the Sites database
// client used by routes.mjs/store.mjs/studio-auth.mjs/security.mjs:
//   from(table).select(cols).eq(col, value).order(col, { ascending }).limit(n)
//   .insert(record).insertIfAbsent(record, { onConflict }).update(patch).delete()
//
// Supported reads use Firestore structured queries so filtering, ordering,
// limits and projections happen server-side. Unsupported query shapes and
// missing composite indexes retain the in-memory fallback. Writes keep their
// explicit preconditions for compare-and-set updates and conflict handling.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/datastore";
const LOCK_COLLECTION = "_firestore_locks";
const META_COLLECTION = "_meta";

const ID_TABLES = new Set([
  "admins",
  "campaigns",
  "contacts",
  "conversations",
  "customer_notices",
  "customers",
  "invoices",
  "manual_invoices",
  "invoice_events",
  "invoice_locks",
  "invoice_payments",
  "invoice_profiles",
  "messages",
  "notifications",
  "op_audit",
  "op_bookings",
  "op_clients",
  "op_documents",
  "op_itineraries",
  "op_library",
  "op_members",
  "op_notifications",
  "op_operators",
  "op_payments",
  "op_templates",
  "orders",
  "posts",
  "proposal_events",
  "proposal_links",
  "proposal_versions",
  "safari_groups",
  "safari_requests",
  "security_events",
  "security_settings",
  "store_designs",
  "store_discounts",
  "store_orders",
  "store_products",
  "store_shipping_zones",
  "store_slug_aliases",
  "studio_users",
]);

export class FirestoreError extends Error {
  constructor(code, status = 503, detail = "") {
    super(code);
    this.name = "FirestoreError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlText(value) {
  return base64Url(new TextEncoder().encode(value));
}

function pemBytes(pem) {
  const marker = "PRIVATE KEY";
  const body = String(pem || "")
    .split(`-----BEGIN ${marker}-----`).join("")
    .split(`-----END ${marker}-----`).join("")
    .replace(/\s+/g, "");
  if (!body) throw new FirestoreError("firestore_not_configured", 503);
  const raw = atob(body);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function serviceAccountOf(value) {
  if (!value) throw new FirestoreError("firestore_not_configured", 503);
  let account = value;
  if (typeof value === "string") {
    try {
      account = JSON.parse(value);
    } catch {
      throw new FirestoreError("firestore_not_configured", 503);
    }
  }
  if (!account || typeof account !== "object") throw new FirestoreError("firestore_not_configured", 503);
  const projectId = account.project_id;
  const clientEmail = account.client_email;
  const privateKey = account.private_key;
  if (!projectId || !clientEmail || !privateKey) throw new FirestoreError("firestore_not_configured", 503);
  return { projectId, clientEmail, privateKey };
}

async function signJwt(account, nowSeconds) {
  const header = base64UrlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlText(JSON.stringify({
    iss: account.clientEmail,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemBytes(account.privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

async function fetchAccessToken(account, fetchImpl) {
  let assertion;
  try {
    const nowSeconds = Math.floor(Date.now() / 1000);
    assertion = await signJwt(account, nowSeconds);
  } catch {
    throw new FirestoreError("firestore_not_configured", 503, "token_signing_failed");
  }
  let response;
  try {
    response = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
  } catch {
    throw new FirestoreError("firestore_not_configured", 503, "token_network_error");
  }
  if (!response.ok) throw new FirestoreError("firestore_not_configured", 503, `token_http_${response.status}`);
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload.access_token !== "string") {
    throw new FirestoreError("firestore_not_configured", 503, "token_invalid_response");
  }
  const expiresIn = Number(payload.expires_in) || 3600;
  return { token: payload.access_token, expiresAt: Date.now() + Math.max(60, expiresIn - 120) * 1000 };
}

function toValue(value) {
  if (value === null) return { nullValue: null };
  if (value === undefined) return null;
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { nullValue: null };
    return Number.isSafeInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((entry) => toValue(entry)).filter(Boolean) } };
  }
  if (typeof value === "object") {
    return { mapValue: { fields: toFields(value) } };
  }
  return { stringValue: String(value) };
}

function toFields(record) {
  const fields = {};
  for (const [key, value] of Object.entries(record || {})) {
    if (value === undefined) continue;
    fields[key] = toValue(value);
  }
  return fields;
}

function fromValue(value) {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if ("booleanValue" in value) return value.booleanValue === true;
  if ("integerValue" in value) {
    const parsed = Number(value.integerValue);
    return Number.isSafeInteger(parsed) ? parsed : value.integerValue;
  }
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("stringValue" in value) return value.stringValue;
  if ("timestampValue" in value) {
    const stamp = Date.parse(value.timestampValue);
    return Number.isFinite(stamp) ? new Date(stamp).toISOString() : value.timestampValue;
  }
  if ("arrayValue" in value) {
    return (value.arrayValue?.values || []).map((entry) => fromValue(entry));
  }
  if ("mapValue" in value) return fromFields(value.mapValue?.fields || {});
  if ("referenceValue" in value) return value.referenceValue;
  if ("geoPointValue" in value) return value.geoPointValue;
  return null;
}

function fromFields(fields) {
  const record = {};
  for (const [key, value] of Object.entries(fields || {})) {
    const decoded = fromValue(value);
    if (decoded !== undefined) record[key] = decoded;
  }
  return record;
}

function compareValues(left, right) {
  const a = left === undefined ? null : left;
  const b = right === undefined ? null : right;
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) > String(b) ? 1 : -1;
}

function project(record, projection) {
  if (!projection || projection === "*") return { ...record };
  const result = {};
  for (const column of projection.split(",")) {
    const key = column.trim();
    if (key) result[key] = record[key];
  }
  return result;
}

function isSimpleField(column) {
  return typeof column === "string"
    && /^[A-Za-z_][A-Za-z0-9_]*$/.test(column)
    && column !== "__name__";
}

function isEqualityValue(value) {
  return value === null
    || typeof value === "boolean"
    || typeof value === "string"
    || (typeof value === "number" && Number.isFinite(value));
}

function structuredQueryFor(table, filters, projection, limitN, orderBy) {
  if (!filters.every(([column, value]) => isSimpleField(column) && isEqualityValue(value))) return null;
  // Legacy ID_TABLES documents can omit id and inherit it from their name.
  if (ID_TABLES.has(table) && (
    filters.some(([column]) => column === "id") || orderBy?.[0] === "id"
  )) return null;

  const query = {};
  const fieldFilters = filters.map(([column, value]) => ({
    fieldFilter: {
      field: { fieldPath: column },
      op: "EQUAL",
      value: toValue(value),
    },
  }));
  if (fieldFilters.length === 1) query.where = fieldFilters[0];
  if (fieldFilters.length > 1) {
    query.where = { compositeFilter: { op: "AND", filters: fieldFilters } };
  }

  if (orderBy) {
    const [column, ascending] = orderBy;
    if (!isSimpleField(column)) return null;
    query.orderBy = [
      { field: { fieldPath: column }, direction: ascending ? "ASCENDING" : "DESCENDING" },
      // Match the stable document-name order of the collection listing.
      { field: { fieldPath: "__name__" }, direction: "ASCENDING" },
    ];
  }

  if (projection !== "*") {
    const columns = [...new Set(projection.split(",").map((column) => column.trim()).filter(Boolean))];
    if (!columns.length || !columns.every(isSimpleField)) return null;
    query.select = { fields: columns.map((fieldPath) => ({ fieldPath })) };
  }

  if (Number.isFinite(limitN)) {
    if (!Number.isInteger(limitN) || limitN <= 0 || limitN > 2147483647) return null;
    query.limit = limitN;
  }
  return query;
}

function entryFromDocument(collection, document) {
  const rawId = String(document.name || "").split("/").pop() || "";
  let id = rawId;
  try { id = decodeURIComponent(rawId); } catch { id = rawId; }
  const row = fromFields(document.fields || {});
  if (row.id === undefined && ID_TABLES.has(collection)) row.id = id;
  return { row, id, updateTime: document.updateTime };
}

function withoutUndefined(record) {
  const result = {};
  for (const [key, value] of Object.entries(record || {})) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function docIdFor(table, record) {
  if (record.id !== undefined && record.id !== null && record.id !== "") return String(record.id);
  if (table === "studio_sessions") return String(record.token_digest || "");
  if (table === "studio_auth_limiter" || table === "security_limiter") return String(record.key || "");
  if (table === "security_blocks") return String(record.ip_hash || "");
  return crypto.randomUUID();
}

function nameFor(base, collection, id) {
  return `${base}/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`;
}

export function createFirestoreDb(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const account = options.accessToken ? null : serviceAccountOf(options.serviceAccountJson ?? options.serviceAccount);
  const projectId = options.projectId || account?.projectId;
  if (!projectId) throw new FirestoreError("firestore_not_configured", 503);
  const resourceBase = `projects/${projectId}/databases/(default)/documents`;
  const baseUrl = (options.baseUrl
    || `https://firestore.googleapis.com/v1/${resourceBase}`)
    .replace(/\/$/, "");

  let token = options.accessToken || null;
  let tokenExpiresAt = options.accessToken ? Number.MAX_SAFE_INTEGER : 0;

  async function bearer() {
    if (!token || Date.now() >= tokenExpiresAt) {
      const refreshed = await fetchAccessToken(account, fetchImpl);
      token = refreshed.token;
      tokenExpiresAt = refreshed.expiresAt;
    }
    return `Bearer ${token}`;
  }

  async function request(path, { method = "GET", body } = {}) {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: {
          authorization: await bearer(),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (cause) {
      const detail = cause?.name === "TimeoutError" ? "firestore_timeout" : "firestore_network_error";
      throw new FirestoreError("firestore_unavailable", 503, detail);
    }
    const text = await response.text().catch(() => "");
    let payload = null;
    if (text) {
      try { payload = JSON.parse(text); } catch { payload = null; }
    }
    if (!response.ok) {
      const status = String(payload?.error?.status || "");
      if (response.status === 409 || /ALREADY_EXISTS|FAILED_PRECONDITION/i.test(status)) {
        throw new FirestoreError("firestore_precondition", 409, status);
      }
      if (response.status === 401 || response.status === 403) {
        throw new FirestoreError("firestore_not_configured", 503);
      }
      if (response.status === 404 && /NOT_FOUND/i.test(status)) {
        throw new FirestoreError("firestore_not_ready", 503);
      }
      throw new FirestoreError("firestore_unavailable", 503, status || `firestore_http_${response.status}`);
    }
    return payload;
  }

  async function listPage(collection, pageToken) {
    const search = new URLSearchParams({ pageSize: "300" });
    if (pageToken) search.set("pageToken", pageToken);
    return request(`/${encodeURIComponent(collection)}?${search.toString()}`);
  }

  async function listEntries(collection) {
    const entries = [];
    let pageToken = "";
    do {
      const payload = await listPage(collection, pageToken);
      for (const document of payload?.documents || []) entries.push(entryFromDocument(collection, document));
      pageToken = payload?.nextPageToken || "";
    } while (pageToken);
    return entries;
  }

  async function structuredEntries(collection, structuredQuery) {
    const entries = [];
    let pageToken = "";
    do {
      const payload = await request(`/${encodeURIComponent(collection)}:runQuery`, {
        method: "POST",
        body: { structuredQuery, ...(pageToken ? { pageToken } : {}) },
      });
      for (const result of payload || []) {
        if (result.document) entries.push(entryFromDocument(collection, result.document));
      }
      pageToken = payload?.at(-1)?.nextPageToken || "";
    } while (pageToken);
    return entries;
  }

  function updateWrite(collection, id, fields, updateTime) {
    return {
      update: { name: nameFor(resourceBase, collection, id), fields: toFields(fields) },
      updateMask: { fieldPaths: Object.keys(fields) },
      ...(updateTime ? { currentDocument: { updateTime } } : {}),
    };
  }

  function createWrite(collection, id, fields) {
    return {
      update: { name: nameFor(resourceBase, collection, id), fields: toFields(fields) },
      currentDocument: { exists: false },
    };
  }

  function deleteWrite(collection, id) {
    return { delete: nameFor(resourceBase, collection, id) };
  }

  async function commit(writes) {
    if (!writes.length) return;
    await request(":commit", { method: "POST", body: { writes } });
  }

  async function createDoc(collection, id, record) {
    return request(`/${encodeURIComponent(collection)}?documentId=${encodeURIComponent(id)}`, {
      method: "POST",
      body: { fields: toFields(record) },
    });
  }

  async function patchDoc(collection, id, record, updateTime) {
    const params = new URLSearchParams();
    for (const key of Object.keys(record)) params.append("updateMask.fieldPaths", key);
    if (updateTime) params.set("currentDocument.updateTime", updateTime);
    return request(`/${encodeURIComponent(collection)}/${encodeURIComponent(id)}?${params.toString()}`, {
      method: "PATCH",
      body: { fields: toFields(record) },
    });
  }

  async function removeDoc(collection, id) {
    await request(`/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async function insertIfAbsent(table, record, conflictFields, projection) {
    const fields = String(conflictFields || "").split(",").map((entry) => entry.trim()).filter(Boolean);
    const prepared = withoutUndefined({ ...record });
    if (!prepared.id && ID_TABLES.has(table)) prepared.id = docIdFor(table, prepared);
    const id = docIdFor(table, prepared);

    if (fields.length) {
      const same = (row) => fields.every((field) => row[field] === prepared[field]);
      let entries = await listEntries(table);
      if (entries.some((entry) => same(entry.row))) return [];

      const lockId = await sha256Hex(`${table}\n${fields.join(",")}\n${fields.map((field) => String(prepared[field])).join("\n")}`);
      const lock = {
        table,
        fields,
        values: fields.map((field) => prepared[field]),
        documentId: id,
        created_at: new Date().toISOString(),
      };
      try {
        await commit([
          createWrite(LOCK_COLLECTION, lockId, lock),
          createWrite(table, id, prepared),
        ]);
        return [project(prepared, projection)];
      } catch (error) {
        if (!(error instanceof FirestoreError) || error.code !== "firestore_precondition") throw error;
        entries = await listEntries(table);
        if (entries.some((entry) => same(entry.row))) return [];
        const lockEntries = await listEntries(LOCK_COLLECTION);
        if (lockEntries.some((entry) => entry.id === lockId)) {
          // The previous writer may have failed between the two writes. The
          // lock is only useful while its target document exists.
          if (!entries.some((entry) => entry.id === lock.documentId)) {
            await removeDoc(LOCK_COLLECTION, lockId).catch(() => {});
            await commit([createWrite(table, id, prepared)]);
            return [project(prepared, projection)];
          }
          return [];
        }
        throw error;
      }
    }

    try {
      await createDoc(table, id, prepared);
    } catch (error) {
      if (error instanceof FirestoreError && error.code === "firestore_precondition") {
        const entries = await listEntries(table);
        if (entries.some((entry) => entry.id === id)) return [];
      }
      throw error;
    }
    return [project(prepared, projection)];
  }

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.projection = "*";
      this.limitN = Infinity;
      this.orderBy = null;
      this.mode = "select";
      this.payload = null;
      this.conflict = "";
    }

    select(columns) { this.projection = columns || "*"; return this; }
    eq(column, value) { this.filters.push([column, value]); return this; }
    order(column, config = {}) { this.orderBy = [column, config.ascending !== false]; return this; }
    limit(count) { this.limitN = count; return this; }
    insert(payload) { this.mode = "insert"; this.payload = payload; return this; }
    insertIfAbsent(payload, config = {}) { this.mode = "insertIfAbsent"; this.payload = payload; this.conflict = config.onConflict || ""; return this; }
    update(patch) { this.mode = "update"; this.payload = patch; return this; }
    delete() { this.mode = "delete"; return this; }

    matches(row) {
      return this.filters.every(([column, value]) => row[column] === value);
    }

    async selectLocal() {
      let entries = (await listEntries(this.table)).filter((entry) => this.matches(entry.row));
      if (this.orderBy) {
        const [column, ascending] = this.orderBy;
        entries = [...entries].sort((left, right) => compareValues(left.row[column], right.row[column]) * (ascending ? 1 : -1));
      }
      if (Number.isFinite(this.limitN)) entries = entries.slice(0, this.limitN);
      return entries.map((entry) => project(entry.row, this.projection));
    }

    async selectRows() {
      const structuredQuery = structuredQueryFor(
        this.table, this.filters, this.projection, this.limitN, this.orderBy,
      );
      if (!structuredQuery) return this.selectLocal();
      try {
        const entries = await structuredEntries(this.table, structuredQuery);
        return entries.map((entry) => project(entry.row, this.projection));
      } catch (error) {
        // A new equality/order combination may not have a composite index yet.
        if (error instanceof FirestoreError
          && error.code === "firestore_precondition"
          && /FAILED_PRECONDITION/i.test(error.detail)) return this.selectLocal();
        throw error;
      }
    }

    async run() {
      try {
        if (this.mode === "insert" || this.mode === "insertIfAbsent") {
          const records = Array.isArray(this.payload) ? this.payload : [this.payload];
          if (this.mode === "insertIfAbsent") {
            const inserted = [];
            for (const record of records) {
              const result = await insertIfAbsent(this.table, record, this.conflict, this.projection);
              inserted.push(...result);
            }
            return { data: inserted, error: null };
          }
          const prepared = records.map((record) => {
            const row = withoutUndefined({ ...record });
            if (!row.id && ID_TABLES.has(this.table)) row.id = docIdFor(this.table, row);
            return { row, id: docIdFor(this.table, row) };
          });
          await commit(prepared.map(({ row, id }) => createWrite(this.table, id, row)));
          return { data: prepared.map(({ row }) => project(row, this.projection)), error: null };
        }

        if (this.mode === "update") {
          const patch = withoutUndefined(this.payload || {});
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const entries = (await listEntries(this.table)).filter((entry) => this.matches(entry.row));
            if (!entries.length) return { data: [], error: null };
            try {
              await commit(entries.map((entry) => updateWrite(this.table, entry.id, patch, entry.updateTime)));
              return {
                data: entries.map((entry) => project({ ...entry.row, ...patch }, this.projection)),
                error: null,
              };
            } catch (error) {
              if (!(error instanceof FirestoreError) || error.code !== "firestore_precondition") throw error;
            }
          }
          return { data: null, error: { code: "firestore_conflict", status: 409 } };
        }

        if (this.mode === "delete") {
          const entries = (await listEntries(this.table)).filter((entry) => this.matches(entry.row));
          if (!entries.length) return { data: [], error: null };
          await commit(entries.map((entry) => deleteWrite(this.table, entry.id)));
          return {
            data: entries.map((entry) => project(entry.row, this.projection)),
            error: null,
          };
        }

        return { data: await this.selectRows(), error: null };
      } catch (error) {
        if (error instanceof FirestoreError) {
          return { data: null, error: { code: error.code, status: error.status, detail: error.detail } };
        }
        return { data: null, error: { code: "firestore_unavailable", status: 503, detail: "firestore_client_error" } };
      }
    }

    then(resolve, reject) { return this.run().then(resolve, reject); }
  }

  return {
    backend: "firestore",
    projectId,
    from(table) { return new Query(table); },
    async health() {
      await listEntries(META_COLLECTION);
      return true;
    },
    // Used by the one-time importer, not by request handlers.
    async listRows(table) {
      return (await listEntries(table)).map((entry) => entry.row);
    },
    async createRow(table, record) {
      const row = withoutUndefined({ ...record });
      if (!row.id && ID_TABLES.has(table)) row.id = docIdFor(table, row);
      const id = docIdFor(table, row);
      await createDoc(table, id, row);
      return row;
    },
    async createRows(table, records) {
      const prepared = records.map((record) => {
        const row = withoutUndefined({ ...record });
        if (!row.id && ID_TABLES.has(table)) row.id = docIdFor(table, row);
        return { row, id: docIdFor(table, row) };
      });
      if (!prepared.length) return { copied: 0, present: 0 };
      const existing = new Set((await listEntries(table)).map((entry) => entry.id));
      const missing = prepared.filter((entry) => !existing.has(entry.id));
      if (missing.length) {
        try {
          await commit(missing.map(({ row, id }) => createWrite(table, id, row)));
        } catch (error) {
          if (!(error instanceof FirestoreError) || error.code !== "firestore_precondition") throw error;
          for (const { row, id } of missing) {
            try {
              await createDoc(table, id, row);
            } catch (createError) {
              if (!(createError instanceof FirestoreError) || createError.code !== "firestore_precondition") throw createError;
            }
          }
        }
      }
      return { copied: missing.length, present: prepared.length - missing.length };
    },
    async putRow(table, record) {
      const row = withoutUndefined({ ...record });
      if (!row.id && ID_TABLES.has(table)) row.id = docIdFor(table, row);
      const id = docIdFor(table, row);
      const entries = await listEntries(table);
      if (entries.some((entry) => entry.id === id)) {
        await commit([updateWrite(table, id, row, entries.find((entry) => entry.id === id).updateTime)]);
      } else {
        await commit([createWrite(table, id, row)]);
      }
      return row;
    },
  };
}

export const FIRESTORE_TABLES = [
  "admins",
  "campaigns",
  "contacts",
  "conversations",
  "customer_notices",
  "customers",
  "invoices",
  "manual_invoices",
  "invoice_events",
  "invoice_locks",
  "invoice_payments",
  "invoice_profiles",
  "messages",
  "notifications",
  "op_audit",
  "op_bookings",
  "op_clients",
  "op_documents",
  "op_itineraries",
  "op_library",
  "op_members",
  "op_notifications",
  "op_operators",
  "op_payments",
  "op_templates",
  "orders",
  "posts",
  "proposal_events",
  "proposal_links",
  "proposal_versions",
  "safari_groups",
  "safari_requests",
  "security_blocks",
  "security_events",
  "security_limiter",
  "security_settings",
  "store_designs",
  "store_discounts",
  "store_orders",
  "store_products",
  "store_shipping_zones",
  "store_slug_aliases",
  "studio_auth_limiter",
  "studio_sessions",
  "studio_users",
];
