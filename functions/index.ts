import { createDatabaseClient, createSiteContext, requireUser, errorResponse, BackendError } from './_qoder/backend.mjs';
import { application } from './routes.mjs';
import { createFirestoreDb } from './firestore.mjs';
import { createIdTokenVerifier } from './firebase-auth.mjs';
import { ensureFirestoreMigrated } from './migrate.mjs';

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
const migration: { status: string; completedAt?: string; copied?: number; code?: string } = {
  status: backend === 'firestore' ? 'pending' : 'skipped',
};
let migrationRun = null;
let retryAt = 0;

function migrate() {
  if (!legacy || migration.status === 'done') return Promise.resolve();
  if (Date.now() < retryAt) return Promise.resolve();
  migrationRun ??= ensureFirestoreMigrated({ source: legacy, target: db })
    .then(result => {
      migration.status = result.status;
      if (result.completedAt) migration.completedAt = result.completedAt;
      if (result.copied !== undefined) migration.copied = result.copied;
      if (result.status === 'partial') {
        retryAt = Date.now() + 5 * 60 * 1000;
        migrationRun = null;
      }
      return result;
    })
    .catch(error => {
      migration.status = 'failed';
      migration.code = (error as { code?: string })?.code || 'migration_failed';
      retryAt = Date.now() + 5 * 60 * 1000;
      migrationRun = null;
    });
  return migrationRun;
}

const verifyIdToken = createIdTokenVerifier({
  apiKey: Deno.env.get('FIREBASE_WEB_API_KEY') || undefined,
});

const handle = application({
  db,
  requireUser,
  verifyIdToken,
  BackendError,
  backend,
  health: () => ({ migration: migration.status, auth: 'firebase' }),
});

Deno.serve(async request => {
  let context;
  try {
    // The studio desk owns its session cookie, so application credentials must
    // reach the Function; the platform identity is still read from its own header.
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    await migrate();
    return await handle(context);
  }
  catch (error) { return errorResponse(error, context?.requestId); }
});
