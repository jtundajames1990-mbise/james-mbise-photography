# Qoder Sites React starter

A React, TypeScript, Vite and Tailwind frontend with a bundled Shadcn component catalog. Vite produces static files in `dist/`. Server behavior belongs in the optional Qoder Sites Function, not a Node or framework server.

## Firestore database

The site Function can use the Firebase project `james-mbise-photographer` as its database. The browser never contacts Firestore: every request goes through `/api/*`, and the Function authenticates with a service account. [`firestore.rules`](firestore.rules) therefore stays default-deny.

1. Create the Firestore database in the Firebase console (production mode).
2. Create a service account with the **Cloud Datastore User** role and download its JSON key.
3. In Qoder Sites Settings → Secrets, add `FIREBASE_SERVICE_ACCOUNT` and paste the JSON key. Never commit the key to the repository.
4. Publish a new Function version. Keep the Sites database backend allocated until the first start has copied the legacy rows.
5. Enable Email/Password Authentication and add the site's authorized domain as described below.

On the first request with the secret present, the Function copies every known table from the Sites database into Firestore. Copies are create-if-absent, and `_meta/migration` is written only when all tables were read successfully. `/api/health` reports `backend` and `migration` status. Without the secret, the same build keeps using the Sites database, so publishing it before configuration does not take the site down.

Rules and indexes are declared in [`firebase.json`](firebase.json), [`firestore.rules`](firestore.rules) and [`firestore.indexes.json`](firestore.indexes.json). Deploy them with the Firebase CLI (`firebase deploy --only firestore:rules,firestore:indexes`) or paste the rules into the console. The Function's service account bypasses rules; no client access should be added.

## Firebase Authentication

Account creation, sign-in, email verification and password reset are handled by Firebase Authentication. The browser signs in with the public web config in [`lib/firebase.ts`](lib/firebase.ts), and the Function verifies the resulting ID token server-side before returning private data. The web API key is a public client identifier, not a server secret.

1. In the Firebase console open **Authentication → Sign-in method** and enable **Email/Password**.
2. Under **Authentication → Settings → Authorized domains**, add the published site host (for example `james-photography-8twh6hazued.qoder.website`), plus `localhost` and `127.0.0.1` for local development.
3. Keep the default email templates, or customise the verification and password-reset emails. The sender domain does not need to be verified for Firebase's default mail.

**Customers:** `/account` offers sign-up, sign-in, email verification, password reset and order history. Guest checkout is unchanged. Order history is shown only after the email is verified, and it links print orders and Safari Store orders by email address. Customer profile rows are mirrored into the `customers` collection.

**Studio:** first-time setup is still gated by the Qoder owner sign-in. It creates or attaches a Firebase account for the studio email, then keeps an authenticator-app second step, recovery codes and a 12-hour HttpOnly `studio_session` cookie. A desk sign-in requires a verified Firebase email **and** a valid TOTP or recovery code; changing the password uses Firebase re-authentication and revokes the other desk sessions. Password reset emails come from Firebase.

The Function uses the bundled public API key for Identity Toolkit token lookup. Set an optional Function secret `FIREBASE_WEB_API_KEY` only if the web key is rotated. No service-account key is needed for Authentication; the Firestore service account above remains required for data. Never expose a service-account key to the browser.

## Develop

Use a Node version accepted by `package.json` (`^22.13.0 || >=24.0.0`). Select an installed compatible runtime and keep it selected for installation, development and build:

```sh
npm ci
npm run dev
```

Use the loopback URL printed by Vite. Edit `src/App.tsx`, `src/globals.css` and the title/description in `index.html`. Replace the sample page with the requested product before presenting a first meaningful preview. Import existing UI primitives from `@/components/ui/<component>` and compose them for the site's design. The neutral starter theme is a starting point, not the finished visual direction.

For production output:

```sh
npm run build
npm run preview
```

The build fixes `NODE_ENV=production` before loading Vite, independently of the terminal environment. It checks the frontend and bundled component types and emits `dist/index.html` and assets. `npm run preview` serves this output locally. Reuse passing checks while source is unchanged; no additional unit-test suite or browser QA is required by the template.

## Optional Function

The default page is entirely static and does not call a Function. For server behavior, adapt the public, credential-free example in `functions/handler.ts`. `functions/index.ts` is the Deno deployment entry point. Check `deno --version` before using a separate terminal for:

```sh
npm run check:function
npm run dev:function
```

If Deno is unavailable, the static frontend can still build and run. Keep Function validation pending until Deno or an equivalent existing Function checker is available; `npm run build` checks the frontend only. Local proxy requests also need a running compatible Function server.

Without Deno, run the Node fixture API in a second terminal instead:

```sh
npm run dev:api
```

It serves the same `/functions/v1/app` routes on `127.0.0.1:8000` with in-memory data, so the store, cart and test-mode checkout work locally. Data resets when it restarts. With neither server running, the store pages load but show "The store could not load just now" because Vite's proxy answers 502.

The local service binds to `127.0.0.1:8000`; Vite development and built preview proxy `/functions/v1/app` to it, preserving the path. Probe with an available HTTP tool or Node `fetch`; with `curl` installed, for example:

```sh
curl --fail 'http://127.0.0.1:5173/functions/v1/app?name=Visitor'
```

Use Vite's actual port if it differs. The same frontend request after deployment is routed by Qoder Sites. Local proxy configuration is not production routing. Keep local-only servers and fixtures in `dev/`, outside both publication directories. The included Function has no dependencies; add self-contained runtime imports as required. Frontend npm dependencies are not automatically installed in Functions.

## Publish with Qoder Sites

Open a local conversation in this project and follow the `sites-hosting` skill. Workspace registration is optional. Use the directory returned by `get_context` with:

- `webDirectory: "dist"` after the build.
- `spa: false` for the default single page; use `true` when adding client-side deep routes that need fallback.
- `functionDirectory: "functions"` only if the application uses the Function. Omit it for static-only delivery.

The Sites tools prepare artifacts and generate the publication descriptor; publish completed hosted work by default, unless the user explicitly requests a preview first or defers publication. Do not upload the project root, `node_modules`, `dev`, or source as the web artifact. A successful build or release does not prove an external integration works.

For a new database-backed React page, follow the installed `sites-building` Skill's `references/function-backend.md`. Its assembled `assets/function-backend/` example includes `Notes.tsx`, Function routes and a schema using the platform's private database credentials. For a runnable records-and-attachments workbench, use that Skill's `references/records-example.md`; its setup command assembles a new project from this starter and keeps local fixtures outside deployment outputs. Preserve and adapt its application identity and ownership checks before exposing private records. `references/database.md`, `assets/database-react/App.tsx` and `assets/database-function/` are for existing legacy allocations only. These optional assets stay in the Skill rather than being copied into every static project.

For database or Storage, follow the corresponding `sites-building` references and `sites-management` capability workflow. For AI, follow `sites-build-agent-app` and keep Cloud Agents access in the Function. Application credentials belong in server-side Sites Settings; frontend environment variables are public. This starter does not implement visitor login, database permissions, Cloud resource coordination or QCA sessions; add those only for the requested feature using the existing skills.

See `PROVENANCE.md` and `vendor/` for source attribution and the preserved stylesheet license.

After copying the starter, rename `gitignore.template` to `.gitignore` before installing dependencies. This keeps the file available in npm and bundled CLI resources.

## Design workbench

On Desktop, call `open_design_workbench` with the project name and design registration (pages and implemented Nudge capabilities). The tool creates the single `.站点名称.qoder.site` entry; update it through `update_design_workbench`. The starter deliberately contains no fixed-name project entry. Components consume `--site-*` variables defined in the existing application stylesheet. The workbench only previews temporary overrides and attaches requested changes to chat. The Agent implements changes and prepares publication artifacts before reporting completion; no dedicated theme file is required.
