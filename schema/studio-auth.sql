-- Legacy SQL shape for the studio desk and customer accounts. The live site uses
-- Firestore, where these collections are created on first write and the rules
-- remain default-deny. Apply this file only if the site ever falls back to the
-- Sites database; Firestore deployments do not need it.
--
-- Passwords, password resets and email verification live in Firebase
-- Authentication. These tables hold the studio's TOTP secret, recovery-code
-- hashes and desk sessions, keyed by the Firebase uid.

CREATE TABLE app.studio_users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  firebase_uid text NOT NULL UNIQUE,
  totp_secret text NOT NULL,
  recovery_hashes text NOT NULL,
  platform_user_id text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

-- Only the SHA-256 digest of the session token is stored; the plain token lives
-- in an HttpOnly cookie in the owner's browser.
CREATE TABLE app.studio_sessions (
  token_digest text PRIMARY KEY,
  user_id text NOT NULL REFERENCES app.studio_users (id),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

-- Customer accounts are mirrored from Firebase on first sign-in. Guest checkout
-- stays available; this table is only used to show a customer their own orders.
CREATE TABLE app.customers (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text,
  phone text,
  marketing_opt_in boolean NOT NULL DEFAULT false,
  email_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  last_sign_in_at timestamptz NOT NULL
);

CREATE INDEX studio_sessions_user_id_idx ON app.studio_sessions (user_id);

-- Fixed-window attempt counters for desk sign-in and setup.
CREATE TABLE app.studio_auth_limiter (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL
);
