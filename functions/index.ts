import { createDatabaseClient, createSiteContext, requireUser, errorResponse, BackendError } from './_qoder/backend.mjs';
import { application } from './routes.mjs';
import { createFirestoreDb } from './firestore.mjs';
import { createIdTokenVerifier } from './firebase-auth.mjs';
import { ensureFirestoreMigrated, shouldUseLegacyFallback } from './migrate.mjs';

function database() {
  const serviceAccount = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!serviceAccount) return { db: createDatabaseClient(), backend: 'sites', legacy: null };
  return {
    db: createFirestoreDb({ serviceAccountJson: serviceAccount }),
    backend: 'firestore',
    legacy: createDatabaseClient(),
  };
}

const { db, backend, legacy } = database();
const migration: { status: string; completedAt?: string; copied?: number; code?: string; detail?: string; stage?: string; completed?: number; total?: number; table?: string; httpStatus?: number } = {
  status: backend === 'firestore' ? 'pending' : 'skipped',
};
let migrationRun = null;
let retryAt = 0;

function migrate() {
  if (!legacy || migration.status === 'done') return Promise.resolve();
  if (Date.now() < retryAt) return Promise.resolve();
  migrationRun ??= ensureFirestoreMigrated({ source: legacy, target: db, maxTables: 1 })
    .then(result => {
      migrationRun = null;
      migration.status = result.status;
      if (result.completedAt) migration.completedAt = result.completedAt;
      if (result.copied !== undefined) migration.copied = result.copied;
      if (result.completed !== undefined) migration.completed = result.completed;
      if (result.total !== undefined) migration.total = result.total;
      if (result.status === 'partial') {
        migration.code = result.failed?.[0]?.code || 'migration_partial';
        migration.table = result.failed?.[0]?.table;
        migration.httpStatus = result.failed?.[0]?.status;
        retryAt = Date.now() + 5 * 60 * 1000;
        migrationRun = null;
      }
      return result;
    })
    .catch(error => {
      migration.status = 'failed';
      migration.code = (error as { code?: string })?.code || 'migration_failed';
      migration.detail = (error as { detail?: string })?.detail || '';
      migration.stage = (error as { stage?: string })?.stage || '';
      retryAt = Date.now() + 5 * 60 * 1000;
      migrationRun = null;
    });
  return migrationRun;
}

const verifyIdToken = createIdTokenVerifier({
  apiKey: Deno.env.get('FIREBASE_WEB_API_KEY') || undefined,
});

const migrationHealth = () => ({
  migration: migration.status,
  ...(migration.code ? { migrationCode: migration.code } : {}),
  ...(migration.detail ? { migrationDetail: migration.detail } : {}),
  ...(migration.stage ? { migrationStage: migration.stage } : {}),
  ...(migration.table ? { migrationTable: migration.table } : {}),
  ...(migration.httpStatus ? { migrationHttpStatus: migration.httpStatus } : {}),
  ...(migration.completed !== undefined ? { migrationCompleted: migration.completed, migrationTotal: migration.total } : {}),
});

const handle = application({
  db,
  requireUser,
  verifyIdToken,
  BackendError,
  backend,
  health: () => ({ ...migrationHealth(), auth: 'firebase' }),
  webhookSecret: Deno.env.get('INVOICE_WEBHOOK_SECRET') || null,
});

const legacyHandle = legacy && backend === 'firestore'
  ? application({
      db: legacy,
      requireUser,
      verifyIdToken,
      BackendError,
      backend: 'sites',
      health: () => ({ ...migrationHealth(), firestoreFallback: true, auth: 'firebase' }),
      webhookSecret: Deno.env.get('INVOICE_WEBHOOK_SECRET') || null,
    })
  : null;

function activeHandle() {
  // A marker-read quota failure happens before any Firestore rows are copied.
  if (legacyHandle && shouldUseLegacyFallback(migration)) return legacyHandle;
  return handle;
}

Deno.serve(async request => {
  let context;
  try {
    // The studio desk owns its session cookie, so application credentials must
    // reach the Function; the platform identity is still read from its own header.
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    await migrate();
    return await activeHandle()(context);
  }
  catch (error) {
    const path = new URL(request.url).pathname;
    const status = (error as { status?: number })?.status;
    if (path.includes('/api/studio/setup/') && [401, 403, 409].includes(status || 0)) {
      return Response.json({ ok: false, error: 'owner_signin_required' }, { status: 401 });
    }
    return errorResponse(error, context?.requestId);
  }
});
