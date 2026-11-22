// Minimal in-memory Firestore REST server for local route tests.
// It implements the document listing, create, patch, delete and commit calls
// used by functions/firestore.mjs; it is not a general Firestore emulator.
import { createServer } from "node:http";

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

export async function startFakeFirestore({ projectId = "test-project" } = {}) {
  const prefix = `/v1/projects/${projectId}/databases/(default)/documents`;
  const resourcePrefix = `projects/${projectId}/databases/(default)/documents`;
  const collections = new Map();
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
