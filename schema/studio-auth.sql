-- Studio desk account: password, TOTP two-factor, recovery codes and sessions.
-- Apply through the Sites reviewed migration flow (Sites management: create and
-- apply migration) before publishing a Function build that calls /api/studio/*.
-- Access policies stay private to the Function backend; the browser never talks
-- to these tables directly.

CREATE TABLE app.studio_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  password_iterations integer NOT NULL,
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
  user_id uuid NOT NULL REFERENCES app.studio_users (id),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

CREATE INDEX studio_sessions_user_id_idx ON app.studio_sessions (user_id);

-- Fixed-window attempt counters for login, setup and password reset.
CREATE TABLE app.studio_auth_limiter (
  key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL
);
