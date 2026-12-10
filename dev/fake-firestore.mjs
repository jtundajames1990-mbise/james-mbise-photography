// Minimal in-memory Firestore REST server for local route tests.
// It implements the document listing, structured queries, create, patch,
// delete and commit calls used by functions/firestore.mjs; it is not a general
// Firestore emulator.
import { createServer } from "node:http";

const QUERY_PAGE_SIZE = 300;

function toValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === "object") return { mapValue: { fields: toFields(value) } };
  return { stringValue: String(value) };
}

function toFields(record) {
  const fields = {};
  for (const [key, value] of Object.entries(record || {})) {
    if (value !== undefined) fields[key] = toValue(value);
  }
  return fields;
}

function fromValue(value) {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("stringValue" in value) return value.stringValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(fromValue);
  if ("mapValue" in value) return fromFields(value.mapValue.fields || {});
  return null;
}

function fromFields(fields) {
  const record = {};
  for (const [key, value] of Object.entries(fields || {})) record[key] = fromValue(value);
  return record;
}

function compareValues(left, right) {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left) > String(right) ? 1 : -1;
}

export async function startFakeFirestore({ projectId = "test-project" } = {}) {
  const prefix = `/v1/projects/${projectId}/databases/(default)/documents`;
  const resourcePrefix = `projects/${projectId}/databases/(default)/documents`;
  const collections = new Map();
  const queries = [];
  const queryStats = new Map();
  let sequence = 0;

  const table = (name) => {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  };
  const nextTime = () => {
    sequence += 1;
    return `2026-01-01T00:00:00.${String(sequence).padStart(9, "0")}Z`;
  };
  const documentName = (collection, id) => `${resourcePrefix}/${collection}/${id}`;
  const documentFor = (collection, id, doc) => ({
    name: documentName(collection, id),
    fields: toFields(doc.fields),
    updateTime: doc.updateTime,
  });
  const parseName = (name) => {
    if (!name?.startsWith(`${resourcePrefix}/`)) return null;
    const rest = name.slice(resourcePrefix.length + 1);
    const slash = rest.indexOf("/");
    if (slash < 0) return null;
    return { collection: rest.slice(0, slash), id: rest.slice(slash + 1) };
  };

  function send(response, status, payload) {
    const body = payload === undefined ? "" : JSON.stringify(payload);
    response.writeHead(status, { "content-type": "application/json" });
    response.end(body);
  }

  function error(response, status, providerStatus) {
    send(response, status, { error: { code: status, status: providerStatus, message: providerStatus } });
  }

  async function bodyOf(request) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    if (!chunks.length) return {};
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return {}; }
  }

  function matchesFilter(id, fields, filter) {
    if (filter?.fieldFilter) {
      const { field, op, value } = filter.fieldFilter;
      const fieldPath = field?.fieldPath;
      if (!fieldPath || op !== "EQUAL" || !value || typeof value !== "object") throw new Error("INVALID_ARGUMENT");
      if (fieldPath === "__name__") return id === fromValue(value);
      return Object.hasOwn(fields, fieldPath) && fields[fieldPath] === fromValue(value);
    }
    if (filter?.compositeFilter) {
      const { op, filters } = filter.compositeFilter;
      if (op !== "AND" || !Array.isArray(filters) || !filters.length) throw new Error("INVALID_ARGUMENT");
      return filters.every((entry) => matchesFilter(id, fields, entry));
    }
    throw new Error("INVALID_ARGUMENT");
  }

  function runQuery(collection, body) {
    const structured = body.structuredQuery;
    if (!structured || typeof structured !== "object" || Array.isArray(structured)) throw new Error("INVALID_ARGUMENT");
    const limit = structured.limit === undefined ? Infinity : structured.limit;
    if (limit !== Infinity && (!Number.isInteger(limit) || limit <= 0)) throw new Error("INVALID_ARGUMENT");
    const orderBy = structured.orderBy || [];
    if (!Array.isArray(orderBy) || orderBy.some((entry) => !entry?.field?.fieldPath
      || !["ASCENDING", "DESCENDING"].includes(entry.direction))) throw new Error("INVALID_ARGUMENT");
    const selected = structured.select?.fields;
    if (selected !== undefined && (!Array.isArray(selected) || !selected.length
      || selected.some((entry) => !entry?.fieldPath))) throw new Error("INVALID_ARGUMENT");

    let stats = queryStats.get(collection);
    if (!stats) {
      stats = { requests: 0, documentsScanned: 0 };
      queryStats.set(collection, stats);
    }
    stats.requests += 1;

    const docs = [...table(collection).entries()].sort(([left], [right]) => (left > right ? 1 : left < right ? -1 : 0));
    const matches = [];
    for (const [id, doc] of docs) {
      stats.documentsScanned += 1;
      if (structured.where && !matchesFilter(id, doc.fields, structured.where)) continue;
      matches.push([id, doc]);
      if (!orderBy.length && matches.length >= limit) break;
    }

    if (orderBy.length) {
      const orderable = matches.filter(([id, doc]) => orderBy.every(({ field }) => (
        field.fieldPath === "__name__" || Object.hasOwn(doc.fields, field.fieldPath)
      )));
      orderable.sort(([leftId, left], [rightId, right]) => {
        for (const { field, direction } of orderBy) {
          const leftValue = field.fieldPath === "__name__" ? leftId : left.fields[field.fieldPath];
          const rightValue = field.fieldPath === "__name__" ? rightId : right.fields[field.fieldPath];
          const compared = compareValues(leftValue, rightValue);
          if (compared) return compared * (direction === "ASCENDING" ? 1 : -1);
        }
        return 0;
      });
      matches.splice(0, matches.length, ...orderable.slice(0, limit));
    }

    const offset = Math.max(0, Number(body.pageToken) || 0);
    const page = matches.slice(offset, offset + QUERY_PAGE_SIZE);
    const documents = page.map(([id, doc]) => {
      let fields = doc.fields;
      if (selected) {
        fields = {};
        for (const { fieldPath } of selected) {
          if (fieldPath !== "__name__" && Object.hasOwn(doc.fields, fieldPath)) fields[fieldPath] = doc.fields[fieldPath];
        }
      }
      return documentFor(collection, id, { ...doc, fields });
    });
    const results = documents.map((document) => ({ document }));
    if (offset + QUERY_PAGE_SIZE < matches.length && results.length) {
      results[results.length - 1].nextPageToken = String(offset + QUERY_PAGE_SIZE);
    }
    return results;
  }

  function commit(writes) {
    const prepared = [];
    for (const write of writes || []) {
      if (write.delete) {
        const parsed = parseName(write.delete);
        if (!parsed) throw new Error("bad delete name");
        prepared.push({ type: "delete", ...parsed, precondition: write.currentDocument });
        continue;
      }
      const parsed = parseName(write.update?.name);
      if (!parsed) throw new Error("bad update name");
      prepared.push({
        type: "update",
        ...parsed,
        fields: fromFields(write.update.fields || {}),
        mask: write.updateMask?.fieldPaths || [],
        precondition: write.currentDocument,
      });
    }

    for (const write of prepared) {
      const docs = table(write.collection);
      const current = docs.get(write.id);
      if (write.precondition?.exists === false && current) {
        return { conflict: true, current, write };
      }
      if (write.precondition?.updateTime && current?.updateTime !== write.precondition.updateTime) {
        return { conflict: true, current, write };
      }
      if (write.precondition?.exists === true && !current) {
        return { conflict: true, current, write };
      }
    }

    const results = [];
    for (const write of prepared) {
      const docs = table(write.collection);
      if (write.type === "delete") {
        const current = docs.get(write.id);
        docs.delete(write.id);
        results.push({ delete: documentName(write.collection, write.id), currentDocument: current ? documentFor(write.collection, write.id, current) : undefined });
        continue;
      }
      const current = docs.get(write.id);
      const merged = current ? { ...current.fields } : {};
      if (write.mask.length) {
        for (const field of write.mask) merged[field] = write.fields[field];
      } else {
        for (const key of Object.keys(merged)) delete merged[key];
        Object.assign(merged, write.fields);
      }
      const next = { fields: merged, updateTime: nextTime() };
      docs.set(write.id, next);
      results.push({ update: documentFor(write.collection, write.id, next) });
    }
    return { results };
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const path = url.pathname;

    if (request.method === "POST" && path === `${prefix}:commit`) {
      const body = await bodyOf(request);
      const result = commit(body.writes);
      if (result.conflict) {
        const status = result.write.precondition?.exists === false ? "ALREADY_EXISTS" : "FAILED_PRECONDITION";
        return error(response, status === "ALREADY_EXISTS" ? 409 : 400, status);
      }
      return send(response, 200, { writeResults: result.results, commitTime: nextTime() });
    }

    if (request.method === "POST" && path.startsWith(`${prefix}/`) && path.endsWith(":runQuery")) {
      const encodedCollection = path.slice(prefix.length + 1, -":runQuery".length);
      if (!encodedCollection || encodedCollection.includes("/")) return error(response, 400, "INVALID_ARGUMENT");
      const body = await bodyOf(request);
      try {
        const collection = decodeURIComponent(encodedCollection);
        const payload = runQuery(collection, body);
        queries.push({ collection, body, response: payload });
        return send(response, 200, payload);
      } catch {
        return error(response, 400, "INVALID_ARGUMENT");
      }
    }

    if (!path.startsWith(`${prefix}/`)) return error(response, 404, "NOT_FOUND");
    const rest = path.slice(prefix.length + 1);
    const slash = rest.indexOf("/");
    const collection = decodeURIComponent(slash < 0 ? rest : rest.slice(0, slash));
    const id = slash < 0 ? "" : decodeURIComponent(rest.slice(slash + 1));

    if (request.method === "GET" && !id) {
      const docs = [...table(collection).entries()]
        .sort(([left], [right]) => (left > right ? 1 : left < right ? -1 : 0));
      const pageSize = Math.min(300, Math.max(1, Number(url.searchParams.get("pageSize")) || 300));
      const offset = Math.max(0, Number(url.searchParams.get("pageToken")) || 0);
      const page = docs.slice(offset, offset + pageSize);
      return send(response, 200, {
        documents: page.map(([key, doc]) => documentFor(collection, key, doc)),
        ...(offset + pageSize < docs.length ? { nextPageToken: String(offset + pageSize) } : {}),
      });
    }

    if (request.method === "POST" && !id) {
      const documentId = url.searchParams.get("documentId");
      if (!documentId) return error(response, 400, "INVALID_ARGUMENT");
      if (table(collection).has(documentId)) return error(response, 409, "ALREADY_EXISTS");
      const body = await bodyOf(request);
      const doc = { fields: fromFields(body.fields || {}), updateTime: nextTime() };
      table(collection).set(documentId, doc);
      return send(response, 200, documentFor(collection, documentId, doc));
    }

    if (request.method === "PATCH" && id) {
      const current = table(collection).get(id);
      const updateTime = url.searchParams.get("currentDocument.updateTime");
      if (updateTime && current?.updateTime !== updateTime) return error(response, 400, "FAILED_PRECONDITION");
      const body = await bodyOf(request);
      const mask = url.searchParams.getAll("updateMask.fieldPaths");
      const merged = current ? { ...current.fields } : {};
      if (mask.length) {
        for (const field of mask) merged[field] = fromValue(body.fields?.[field]);
      } else {
        for (const key of Object.keys(merged)) delete merged[key];
        Object.assign(merged, fromFields(body.fields || {}));
      }
      const doc = { fields: merged, updateTime: nextTime() };
      table(collection).set(id, doc);
      return send(response, 200, documentFor(collection, id, doc));
    }

    if (request.method === "DELETE" && id) {
      if (!table(collection).has(id)) return error(response, 404, "NOT_FOUND");
      table(collection).delete(id);
      return send(response, 200, {});
    }

    return error(response, 405, "METHOD_NOT_ALLOWED");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}${prefix}`,
    collections,
    queries,
    queryStats,
    resetQueries() {
      queries.length = 0;
      queryStats.clear();
    },
    rows(collection) {
      return [...(collections.get(collection)?.values() || [])].map((doc) => ({ ...doc.fields }));
    },
    seed(collection, id, record) {
      table(collection).set(id, { fields: { ...record }, updateTime: nextTime() });
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
