// Studio account auth: Firebase Authentication handles the email + password,
// while the desk still requires TOTP two-factor, one-time recovery codes and a
// database-backed HttpOnly session. The platform identity (requireUser) is used
// only to gate first-time setup; every desk request is authorised by the studio
// session alone.

const SESSION_COOKIE = 'studio_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEMO_USER_ID = 'demo:studio';
const DEMO_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const RECOVERY_CODE_COUNT = 8;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_WINDOW_STEPS = 1;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BODY_LIMIT = 8192;

const LIMITS = {
  login: { maxAttempts: 10, windowMs: 15 * 60 * 1000 },
  setup: { maxAttempts: 10, windowMs: 60 * 60 * 1000 },
  demo: { maxAttempts: 60, windowMs: 60 * 60 * 1000 },
};

const NO_STORE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };
const encoder = new TextEncoder();

const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

function timingSafeEqual(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function base32Decode(input) {
  const clean = String(input).toUpperCase().replace(/[=\s]/g, '');
  if (!clean) return null;
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) return null;
    value = ((value << 5) | index) >>> 0;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) >>> 0;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function newTotpSecret() {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

async function totpCodeAt(secretBytes, counter) {
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const message = new Uint8Array(8);
  let remaining = counter;
  for (let index = 7; index >= 0; index -= 1) {
    message[index] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 1_000_000).padStart(6, '0');
}

async function verifyTotp(secret, code, nowMs = Date.now()) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const secretBytes = base32Decode(secret);
  if (!secretBytes || secretBytes.length < 10) return false;
  const step = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  for (let delta = -TOTP_WINDOW_STEPS; delta <= TOTP_WINDOW_STEPS; delta += 1) {
    const expected = await totpCodeAt(secretBytes, step + delta);
    if (timingSafeEqual(expected, normalized)) return true;
  }
  return false;
}

function normalizeRecoveryCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function makeRecoveryCodes() {
  const codes = [];
  for (let index = 0; index < RECOVERY_CODE_COUNT; index += 1) {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    let body = '';
    for (const byte of bytes) body += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
    codes.push(`${body.slice(0, 5)}-${body.slice(5)}`);
  }
  return codes;
}

function bearerToken(request) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (token.length < 100 || token.length > 4096) return null;
  return token;
}

export function studioApplication({ db, requireUser, verifyIdToken, fail, rows, now, input }) {
  const emailOf = (value) => {
    if (typeof value !== 'string') return null;
    const email = value.trim().toLowerCase();
    if (email.length < 5 || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email;
  };

  async function identityFrom(request) {
    const token = bearerToken(request);
    if (!token) fail('invalid_token', 401);
    let identity;
    try {
      identity = await verifyIdToken(token);
    } catch (error) {
      if (error?.code === 'auth_configuration') fail('auth_configuration', 503);
      fail('auth_unavailable', 503);
    }
    if (!identity?.uid || typeof identity.email !== 'string') fail('invalid_token', 401);
    const email = emailOf(identity.email);
    if (!email) fail('invalid_token', 401);
    return { ...identity, email };
  }

  const cookieFor = (request, value, maxAgeSeconds) => {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  };
  const clearCookie = (request) => cookieFor(request, '', 0);

  const sessionCookieFor = (request, token, ttlMs = SESSION_TTL_MS) =>
    cookieFor(request, token, Math.floor(ttlMs / 1000));

  function tokenFrom(request) {
    const header = request.headers.get('cookie') || '';
    if (!header || header.length > 8192) return null;
    for (const part of header.split(';')) {
      const trimmed = part.trim();
      const at = trimmed.indexOf('=');
      if (at < 1) continue;
      if (trimmed.slice(0, at).trim() !== SESSION_COOKIE) continue;
      const token = trimmed.slice(at + 1);
      if (/^[A-Za-z0-9_-]{43}$/.test(token)) return token;
      if (/^demo\.[a-z0-9]+\.[A-Za-z0-9_-]{43}$/.test(token)) return token;
      return null;
    }
    return null;
  }

  function randomToken() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function createSession(request, userId) {
    const token = randomToken();
    const digest = await sha256Hex(token);
    const stamp = now();
    const inserted = rows(await db.from('studio_sessions').insertIfAbsent({
      token_digest: digest,
      user_id: userId,
      created_at: stamp,
      expires_at: new Date(Date.parse(stamp) + SESSION_TTL_MS).toISOString(),
    }, { onConflict: 'token_digest' }).select('token_digest'));
    if (inserted.length !== 1) fail('session_unavailable', 503);
    return { token, digest };
  }

  function createDemoSession(request) {
    const expiresAt = Date.now() + DEMO_SESSION_TTL_MS;
    const token = `demo.${expiresAt.toString(36)}.${randomToken()}`;
    return { token, expiresAt: new Date(expiresAt).toISOString() };
  }

  async function validateSession(request) {
    const token = tokenFrom(request);
    if (!token) return { state: 'missing', session: null };
    if (token.startsWith('demo.')) {
      const expiresAt = Number.parseInt(token.split('.')[1], 36);
      if (
        !Number.isFinite(expiresAt) ||
        expiresAt <= Date.now() ||
        expiresAt > Date.now() + DEMO_SESSION_TTL_MS
      ) {
        return { state: 'invalid', session: null };
      }
      return {
        state: 'valid',
        session: {
          demo: true,
          digest: null,
          userId: DEMO_USER_ID,
          expiresAt: new Date(expiresAt).toISOString(),
        },
      };
    }
    const digest = await sha256Hex(token);
    const found = rows(await db.from('studio_sessions')
      .select('token_digest,user_id,expires_at,revoked_at').eq('token_digest', digest).limit(1));
    if (found.length !== 1) return { state: 'invalid', session: null };
    const row = found[0];
    if (row.revoked_at) return { state: 'invalid', session: null };
    const expiresAt = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return { state: 'invalid', session: null };
    return { state: 'valid', session: { digest, userId: row.user_id, expiresAt: row.expires_at } };
  }

  async function revokeSessionByDigest(digest) {
    rows(await db.from('studio_sessions')
      .update({ revoked_at: now() }).eq('token_digest', digest).select('token_digest'));
  }

  async function firstAccount() {
    const found = rows(await db.from('studio_users').select('id,email').limit(1));
    return found[0] || null;
  }

  async function accountById(id) {
    const found = rows(await db.from('studio_users')
      .select('id,email,created_at,recovery_hashes').eq('id', id).limit(1));
    return found[0] || null;
  }

  // Desk requests are authorised only by the studio session cookie.
  async function requireAccount(ctx) {
    const result = await validateSession(ctx.request);
    if (result.state !== 'valid') fail('login_required', 401);
    if (result.session.demo) {
      return {
        account: {
          id: DEMO_USER_ID,
          email: 'demo@example.com',
          created_at: new Date().toISOString(),
          recovery_hashes: '[]',
          demo: true,
        },
        session: result.session,
      };
    }
    const account = await accountById(result.session.userId);
    if (!account) fail('login_required', 401);
    return { account, session: result.session };
  }

  const recoveryLeft = (account) => {
    try {
      const list = JSON.parse(account.recovery_hashes || '[]');
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  };

  async function consumeRecoveryCode(account, code) {
    const normalized = normalizeRecoveryCode(code);
    if (normalized.length < 8) return false;
    const digest = await sha256Hex(normalized);
    const raw = typeof account.recovery_hashes === 'string' ? account.recovery_hashes : '[]';
    let hashes;
    try {
      hashes = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!Array.isArray(hashes) || !hashes.includes(digest)) return false;
    const remaining = JSON.stringify(hashes.filter((hash) => hash !== digest));
    const updated = rows(await db.from('studio_users')
      .update({ recovery_hashes: remaining, updated_at: now() })
      .eq('id', account.id).eq('recovery_hashes', raw).select('id'));
    return updated.length === 1;
  }

  async function verifySecondFactor(account, code) {
    const value = String(code || '').replace(/\s+/g, '');
    if (/^\d{6}$/.test(value)) return verifyTotp(account.totp_secret, value);
    return consumeRecoveryCode(account, code);
  }

  // Fixed-window limiter with compare-and-set updates; a lost race retries the
  // read, an unresolvable one fails closed.
  async function consumeLimit(scope, keySuffix, nowMs = Date.now()) {
    const limit = LIMITS[scope];
    const key = `${scope}:${keySuffix}`;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const found = rows(await db.from('studio_auth_limiter')
        .select('key,window_started_at,attempt_count').eq('key', key).limit(1));
      if (found.length === 0) {
        const inserted = rows(await db.from('studio_auth_limiter').insertIfAbsent({
          key,
          window_started_at: new Date(nowMs).toISOString(),
          attempt_count: 1,
        }, { onConflict: 'key' }).select('key'));
        if (inserted.length === 1) return { allowed: true };
        continue;
      }
      const row = found[0];
      const startedAt = Date.parse(row.window_started_at);
      const count = Number(row.attempt_count);
      if (!Number.isFinite(startedAt) || !Number.isSafeInteger(count)) fail('limiter_unavailable', 503);
      if (nowMs - startedAt >= limit.windowMs) {
        const reset = rows(await db.from('studio_auth_limiter')
          .update({ window_started_at: new Date(nowMs).toISOString(), attempt_count: 1 })
          .eq('key', key).eq('window_started_at', row.window_started_at).select('key'));
        if (reset.length === 1) return { allowed: true };
        continue;
      }
      if (count >= limit.maxAttempts) {
        return { allowed: false, retryAfterMs: Math.max(0, startedAt + limit.windowMs - nowMs) };
      }
      const incremented = rows(await db.from('studio_auth_limiter')
        .update({ attempt_count: count + 1 })
        .eq('key', key).eq('window_started_at', row.window_started_at).eq('attempt_count', count)
        .select('key'));
      if (incremented.length === 1) return { allowed: true };
    }
    fail('limiter_busy', 503);
  }

  const rateLimited = (result) =>
    json({ ok: false, error: 'rate_limited' }, 429, {
      'retry-after': String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))),
    });

  // Writes require a custom header, which cross-site forms cannot set and
  // cross-origin scripts cannot add without a CORS preflight.
  const guardWrite = (request) => {
    if (request.headers.get('x-studio-request') !== '1') fail('invalid_input', 400);
  };

  const platformSignedIn = (ctx) => {
    try {
      requireUser(ctx);
      return true;
    } catch {
      return false;
    }
  };

  const setupOwner = (ctx) => {
    try {
      return requireUser(ctx);
    } catch (error) {
      const status = Number(error?.status || error?.statusCode || 0);
      if (status === 401 || status === 403 || status === 409) {
        fail('owner_signin_required', 401);
      }
      throw error;
    }
  };

  async function sessionInfo(ctx) {
    const result = await validateSession(ctx.request);
    if (result.state === 'valid' && result.session.demo) {
      return json({
        configured: false,
        signedIn: true,
        demo: true,
        readOnly: true,
        email: 'demo@example.com',
        createdAt: new Date().toISOString(),
        expiresAt: result.session.expiresAt,
        recoveryCodesLeft: 0,
        platformSignedIn: false,
      });
    }
    const account = await firstAccount();
    if (!account) {
      return json({ configured: false, signedIn: false, platformSignedIn: platformSignedIn(ctx) });
    }
    if (result.state !== 'valid') {
      return json({ configured: true, signedIn: false, platformSignedIn: platformSignedIn(ctx) });
    }
    const current = await accountById(result.session.userId);
    if (!current) return json({ configured: true, signedIn: false, platformSignedIn: platformSignedIn(ctx) });
    return json({
      configured: true,
      signedIn: true,
      email: current.email,
      createdAt: current.created_at,
      recoveryCodesLeft: recoveryLeft(current),
      platformSignedIn: platformSignedIn(ctx),
    });
  }

  async function setupStart(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const user = setupOwner(ctx);
    const limit = await consumeLimit('setup', `setup:${user.id}`);
    if (!limit.allowed) return rateLimited(limit);
    if (await firstAccount()) fail('studio_configured', 409);
    const secret = newTotpSecret();
    const label = encodeURIComponent('James Mbise Studio');
    return json({
      secret,
      otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=${label}&algorithm=SHA1&digits=6&period=30`,
    });
  }

  async function setupComplete(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const user = setupOwner(ctx);
    const limit = await consumeLimit('setup', `setup:${user.id}`);
    if (!limit.allowed) return rateLimited(limit);
    if (await firstAccount()) fail('studio_configured', 409);

    const identity = await identityFrom(request);
    const body = await input(request, BODY_LIMIT);
    const secret = typeof body?.secret === 'string' ? body.secret.toUpperCase().replace(/[=\s]/g, '') : '';
    const code = String(body?.code || '').replace(/\s+/g, '');
    if (!/^[A-Z2-7]{16,64}$/.test(secret)) fail('invalid_input', 400);
    if (!(await verifyTotp(secret, code))) return json({ ok: false, error: 'invalid_code' }, 401);

    const codes = makeRecoveryCodes();
    const hashes = await Promise.all(codes.map((entry) => sha256Hex(normalizeRecoveryCode(entry))));
    const stamp = now();
    const inserted = rows(await db.from('studio_users').insertIfAbsent({
      id: identity.uid,
      email: identity.email,
      firebase_uid: identity.uid,
      totp_secret: secret,
      recovery_hashes: JSON.stringify(hashes),
      platform_user_id: typeof user.id === 'string' ? user.id : null,
      created_at: stamp,
      updated_at: stamp,
    }, { onConflict: 'email' }).select('id'));

    if (inserted.length !== 1) fail('studio_configured', 409);
    const { token } = await createSession(request, identity.uid);
    return json({
      email: identity.email,
      recoveryCodes: codes,
      emailVerified: identity.emailVerified === true,
    }, 201, { 'set-cookie': sessionCookieFor(request, token) });
  }

  async function login(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const identity = await identityFrom(request);
    const limit = await consumeLimit('login', identity.email);
    if (!limit.allowed) return rateLimited(limit);
    if (!identity.emailVerified) return json({ ok: false, error: 'email_unverified' }, 403);

    const body = await input(request, BODY_LIMIT);
    const found = rows(await db.from('studio_users')
      .select('id,email,firebase_uid,totp_secret,recovery_hashes')
      .eq('email', identity.email).limit(1));
    if (found.length !== 1) return json({ ok: false, error: 'invalid_credentials' }, 401);

    const account = found[0];
    if (account.firebase_uid && account.firebase_uid !== identity.uid) {
      return json({ ok: false, error: 'invalid_credentials' }, 401);
    }
    if (!account.firebase_uid) {
      rows(await db.from('studio_users')
        .update({ firebase_uid: identity.uid, updated_at: now() })
        .eq('id', account.id).select('id'));
    }
    if (!(await verifySecondFactor(account, body?.code))) {
      return json({ ok: false, error: 'invalid_code' }, 401);
    }

    const { token } = await createSession(request, account.id);
    const current = (await accountById(account.id)) || account;
    return json({
      email: current.email,
      recoveryCodesLeft: recoveryLeft(current),
    }, 200, { 'set-cookie': sessionCookieFor(request, token) });
  }

  async function demoLogin(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const limit = await consumeLimit('demo', 'session');
    if (!limit.allowed) return rateLimited(limit);
    const demo = createDemoSession(request);
    return json({
      ok: true,
      demo: true,
      readOnly: true,
      expiresAt: demo.expiresAt,
    }, 200, { 'set-cookie': sessionCookieFor(request, demo.token, DEMO_SESSION_TTL_MS) });
  }

  async function logout(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const result = await validateSession(request);
    if (result.state === 'valid' && result.session && !result.session.demo) {
      await revokeSessionByDigest(result.session.digest);
    }
    return json({ ok: true }, 200, { 'set-cookie': clearCookie(request) });
  }

  async function accountInfo(ctx) {
    const { account, session } = await requireAccount(ctx);
    if (session.demo) {
      return json({
        email: account.email,
        createdAt: account.created_at,
        expiresAt: session.expiresAt,
        recoveryCodesLeft: 0,
        twoFactor: 'disabled-for-demo',
        demo: true,
        readOnly: true,
      });
    }
    return json({
      email: account.email,
      createdAt: account.created_at,
      recoveryCodesLeft: recoveryLeft(account),
      twoFactor: 'totp',
    });
  }

  async function passwordChanged(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const { session } = await requireAccount(ctx);
    if (session.demo) fail('demo_read_only', 403);
    const sessions = rows(await db.from('studio_sessions')
      .select('token_digest,revoked_at').eq('user_id', session.userId).limit(200));
    for (const entry of sessions) {
      if (entry.token_digest !== session.digest && !entry.revoked_at) {
        await revokeSessionByDigest(entry.token_digest);
      }
    }
    return json({ ok: true });
  }

  async function regenerateRecoveryCodes(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const { account, session } = await requireAccount(ctx);
    if (session.demo) fail('demo_read_only', 403);
    const body = await input(request, BODY_LIMIT);
    const full = rows(await db.from('studio_users')
      .select('id,totp_secret').eq('id', account.id).limit(1))[0];
    if (!full) fail('login_required', 401);
    if (!(await verifyTotp(full.totp_secret, body?.code))) {
      return json({ ok: false, error: 'invalid_code' }, 401);
    }
    const codes = makeRecoveryCodes();
    const hashes = await Promise.all(codes.map((entry) => sha256Hex(normalizeRecoveryCode(entry))));
    rows(await db.from('studio_users')
      .update({ recovery_hashes: JSON.stringify(hashes), updated_at: now() })
      .eq('id', account.id).select('id'));
    return json({ recoveryCodes: codes });
  }

  const studio = async function studio(ctx, path) {
    const request = ctx.request;
    if (!path.startsWith('/api/studio/')) return null;
    const method = request.method;

    if (path === '/api/studio/session' && method === 'GET') return sessionInfo(ctx);
    if (path === '/api/studio/demo' && method === 'POST') return demoLogin(ctx);
    if (path === '/api/studio/setup/start' && method === 'POST') return setupStart(ctx);
    if (path === '/api/studio/setup/complete' && method === 'POST') return setupComplete(ctx);
    if (path === '/api/studio/login' && method === 'POST') return login(ctx);
    if (path === '/api/studio/logout' && method === 'POST') return logout(ctx);
    if (path === '/api/studio/account' && method === 'GET') return accountInfo(ctx);
    if (path === '/api/studio/password-changed' && method === 'POST') return passwordChanged(ctx);
    if (path === '/api/studio/recovery-codes' && method === 'POST') return regenerateRecoveryCodes(ctx);
    fail('not_found', 404);
  };
  studio.requireAccount = requireAccount;
  studio.validateSession = validateSession;
  return studio;
}
