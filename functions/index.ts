import { createDatabaseClient, createSiteContext, requireUser, errorResponse, BackendError } from './_qoder/backend.mjs';
import { application } from './routes.mjs';

const handle = application({ db: createDatabaseClient(), requireUser, BackendError });
Deno.serve(async request => {
  let context;
  try {
    // The studio desk owns its session cookie, so application credentials must
    // reach the Function; the platform identity is still read from its own header.
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    return await handle(context);
  }
  catch (error) { return errorResponse(error, context?.requestId); }
});
