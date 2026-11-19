// Studio account auth: email + password (PBKDF2), mandatory TOTP two-factor,
// one-time recovery codes and database-backed HttpOnly sessions.
// The platform identity (requireUser) is only used to gate first-time setup and
// password reset; every desk request is authorised by the studio session alone.

const SESSION_COOKIE = 'studio_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 600000;
const KEY_BITS = 256;
const SALT_BYTES = 16;
const MIN_PASSWORD_CHARS = 12;
const MAX_PASSWORD_BYTES = 256;
const RECOVERY_CODE_COUNT = 8;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_WINDOW_STEPS = 1;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BODY_LIMIT = 8192;

const LIMITS = {
  login: { maxAttempts: 10, windowMs: 15 * 60 * 1000 },
  setup: { maxAttempts: 10, windowMs: 60 * 60 * 1000 },
  reset: { maxAttempts: 8, windowMs: 60 * 60 * 1000 },
};

const NO_STORE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };
const encoder = new TextEncoder();

const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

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

async function derivePassword(password, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

async function hashPassword(password) {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const derived = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return { salt: toBase64(salt), hash: toBase64(derived), iterations: PBKDF2_ITERATIONS };
}

async function verifyPassword(password, record) {
  if (typeof record?.password_salt !== 'string' || typeof record?.password_hash !== 'string') return false;
  const iterations = Number.isSafeInteger(record.password_iterations) ? record.password_iterations : PBKDF2_ITERATIONS;
  let salt;
  try {
    salt = fromBase64(record.password_salt);
  } catch {
    return false;
  }
  const derived = await derivePassword(password, salt, iterations);
  return timingSafeEqual(toBase64(derived), record.password_hash);
}

const DUMMY_SALT = new Uint8Array(SALT_BYTES);
const DUMMY_HASH = toBase64(new Uint8Array(32));

// Unknown email still pays the full derivation cost so response timing cannot
// reveal whether an account exists.
async function verifyPasswordAgainstDummy(password) {
  const derived = await derivePassword(password, DUMMY_SALT, PBKDF2_ITERATIONS);
  return timingSafeEqual(toBase64(derived), DUMMY_HASH);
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

export function studioApplication({ db, requireUser, fail, rows, now, input }) {
  const emailOf = (value) => {
    if (typeof value !== 'string') return null;
    const email = value.trim().toLowerCase();
    if (email.length < 5 || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email;
  };

  const textOf = (value, max) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > max) return null;
    return trimmed;
  };

  const passwordOf = (value) => {
    if (typeof value !== 'string' || [...value].length < MIN_PASSWORD_CHARS) return null;
    if (encoder.encode(value).length > MAX_PASSWORD_BYTES) return null;
    return value;
  };

  const cookieFor = (request, value, maxAgeSeconds) => {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  };
  const clearCookie = (request) => cookieFor(request, '', 0);

  const sessionCookieFor = (request, token) => cookieFor(request, token, Math.floor(SESSION_TTL_MS / 1000));

  function tokenFrom(request) {
    const header = request.headers.get('cookie') || '';
    if (!header || header.length > 8192) return null;
    for (const part of header.split(';')) {
      const trimmed = part.trim();
      const at = trimmed.indexOf('=');
      if (at < 1) continue;
      if (trimmed.slice(0, at).trim() !== SESSION_COOKIE) continue;
      const token = trimmed.slice(at + 1);
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
      return token;
    }
    return null;
  }

  async function createSession(request, userId) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

  async function validateSession(request) {
    const token = tokenFrom(request);
    if (!token) return { state: 'missing', session: null };
    const digest = await sha256Hex(token);
    const found = rows(await db.from('studio_sessions')
      .select('token_digest,user_id,expires_at,revoked_at').eq('token_digest', digest).limit(1));
    if (found.length !== 1) return { state: 'invalid', session: null };
    const row = found[0];
    if (row.revoked_at) return { state: 'invalid', session: null };
    const expiresAt = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return { state: 'invalid', session: null };
    return { state: 'valid', session: { digest, userId: row.user_id } };
  }

  async function revokeSessionByDigest(digest) {
    rows(await db.from('studio_sessions')
      .update({ revoked_at: now() }).eq('token_digest', digest).select('token_digest'));
  }

  async function revokeAllSessions(userId) {
    rows(await db.from('studio_sessions')
      .update({ revoked_at: now() }).eq('user_id', userId).select('token_digest'));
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

  async function sessionInfo(ctx) {
    const account = await firstAccount();
    if (!account) {
      return json({ configured: false, signedIn: false, platformSignedIn: platformSignedIn(ctx) });
    }
    const result = await validateSession(ctx.request);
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
    const user = requireUser(ctx);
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
    const user = requireUser(ctx);
    const limit = await consumeLimit('setup', `setup:${user.id}`);
    if (!limit.allowed) return rateLimited(limit);
    if (await firstAccount()) fail('studio_configured', 409);

    const body = await input(request, BODY_LIMIT);
    const email = emailOf(body?.email);
    const password = passwordOf(body?.password);
    const secret = typeof body?.secret === 'string' ? body.secret.toUpperCase().replace(/[=\s]/g, '') : '';
    const code = String(body?.code || '').replace(/\s+/g, '');
    if (!email || !password) fail('invalid_input', 400);
    if (!/^[A-Z2-7]{16,64}$/.test(secret)) fail('invalid_input', 400);
    if (!(await verifyTotp(secret, code))) return json({ ok: false, error: 'invalid_code' }, 401);

    const derived = await hashPassword(password);
    const codes = makeRecoveryCodes();
    const hashes = await Promise.all(codes.map((entry) => sha256Hex(normalizeRecoveryCode(entry))));
    const id = crypto.randomUUID();
    const stamp = now();
    const inserted = rows(await db.from('studio_users').insertIfAbsent({
      id,
      email,
      password_salt: derived.salt,
      password_hash: derived.hash,
      password_iterations: derived.iterations,
      totp_secret: secret,
      recovery_hashes: JSON.stringify(hashes),
      platform_user_id: typeof user.id === 'string' ? user.id : null,
      created_at: stamp,
      updated_at: stamp,
    }, { onConflict: 'email' }).select('id'));

    if (inserted.length !== 1) fail('studio_configured', 409);
    const { token } = await createSession(request, id);
    return json({ email, recoveryCodes: codes }, 201, { 'set-cookie': sessionCookieFor(request, token) });
  }

  async function login(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const body = await input(request, BODY_LIMIT);
    const email = emailOf(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || !password) fail('invalid_input', 400);

    const limit = await consumeLimit('login', email);
    if (!limit.allowed) return rateLimited(limit);

    const found = rows(await db.from('studio_users')
      .select('id,email,password_salt,password_hash,password_iterations,totp_secret,recovery_hashes')
      .eq('email', email).limit(1));
    if (found.length !== 1) {
      await verifyPasswordAgainstDummy(password);
      return json({ ok: false, error: 'invalid_credentials' }, 401);
    }
    const account = found[0];
    if (!(await verifyPassword(password, account))) {
      return json({ ok: false, error: 'invalid_credentials' }, 401);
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

  async function logout(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const result = await validateSession(request);
    if (result.state === 'valid' && result.session) await revokeSessionByDigest(result.session.digest);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie(request) });
  }

  async function accountInfo(ctx) {
    const { account } = await requireAccount(ctx);
    return json({
      email: account.email,
      createdAt: account.created_at,
      recoveryCodesLeft: recoveryLeft(account),
      twoFactor: 'totp',
    });
  }

  async function changePassword(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const { account, session } = await requireAccount(ctx);
    const body = await input(request, BODY_LIMIT);
    const current = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const next = passwordOf(body?.newPassword);
    if (!current || !next) fail('invalid_input', 400);
    const full = rows(await db.from('studio_users')
      .select('id,password_salt,password_hash,password_iterations,totp_secret,recovery_hashes')
      .eq('id', account.id).limit(1))[0];
    if (!full) fail('login_required', 401);
    if (!(await verifyPassword(current, full))) return json({ ok: false, error: 'invalid_credentials' }, 401);
    if (!(await verifySecondFactor(full, body?.code))) return json({ ok: false, error: 'invalid_code' }, 401);
    const derived = await hashPassword(next);
    rows(await db.from('studio_users').update({
      password_salt: derived.salt,
      password_hash: derived.hash,
      password_iterations: derived.iterations,
      updated_at: now(),
    }).eq('id', account.id).select('id'));
    const sessions = rows(await db.from('studio_sessions')
      .select('token_digest,revoked_at').eq('user_id', account.id).limit(200));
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
    const { account } = await requireAccount(ctx);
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

  async function resetPassword(ctx) {
    const request = ctx.request;
    guardWrite(request);
    const user = requireUser(ctx);
    const body = await input(request, BODY_LIMIT);
    const email = emailOf(body?.email);
    const next = passwordOf(body?.newPassword);
    if (!email || !next) fail('invalid_input', 400);
    const limit = await consumeLimit('reset', `reset:${user.id}:${email}`);
    if (!limit.allowed) return rateLimited(limit);

    const found = rows(await db.from('studio_users')
      .select('id,totp_secret,recovery_hashes').eq('email', email).limit(1));
    if (found.length !== 1) return json({ ok: false, error: 'invalid_credentials' }, 401);
    if (!(await verifySecondFactor(found[0], body?.code))) {
      return json({ ok: false, error: 'invalid_code' }, 401);
    }
    const derived = await hashPassword(next);
    rows(await db.from('studio_users').update({
      password_salt: derived.salt,
      password_hash: derived.hash,
      password_iterations: derived.iterations,
      updated_at: now(),
    }).eq('id', found[0].id).select('id'));
    await revokeAllSessions(found[0].id);
    return json({ ok: true });
  }

  const studio = async function studio(ctx, path) {
    const request = ctx.request;
    if (!path.startsWith('/api/studio/')) return null;
    const method = request.method;

    if (path === '/api/studio/session' && method === 'GET') return sessionInfo(ctx);
    if (path === '/api/studio/setup/start' && method === 'POST') return setupStart(ctx);
    if (path === '/api/studio/setup/complete' && method === 'POST') return setupComplete(ctx);
    if (path === '/api/studio/login' && method === 'POST') return login(ctx);
    if (path === '/api/studio/logout' && method === 'POST') return logout(ctx);
    if (path === '/api/studio/account' && method === 'GET') return accountInfo(ctx);
    if (path === '/api/studio/password' && method === 'POST') return changePassword(ctx);
    if (path === '/api/studio/recovery-codes' && method === 'POST') return regenerateRecoveryCodes(ctx);
    if (path === '/api/studio/reset' && method === 'POST') return resetPassword(ctx);
    fail('not_found', 404);
  };
  studio.requireAccount = requireAccount;
  return studio;
}
