// Request-level protection for the public API: fixed-window rate limits,
// pseudonymous security events and temporary network blocks.
//
// Privacy: a raw network address is never stored. Events and blocks only keep
// a SHA-256 hash of the address, a truncated user agent, the route and time.
// If the security tables are missing the site keeps working (fail open) and the
// studio desk reports that the migration still has to be applied.
import { PHOTOS } from './photo-manifest.mjs';

const NO_STORE = { 'cache-control': 'no-store' };
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

const SALT = 'james-mbise/security/v1';
const LIMITS = {
  read: { windowMs: 10 * 60 * 1000, max: 900 },
  write: { windowMs: 10 * 60 * 1000, max: 150 },
};
const BOT_RE = /bot\b|crawl|spider|scrapy|headless|python-requests|python-urllib|curl\/|wget|libwww|go-http-client|httpclient|okhttp|java\/|phantomjs|puppeteer|playwright/i;
const DEFAULTS = {
  overlay_enabled: false,
  overlay_text: '© James Mbise Photographer',
  overlay_opacity: 16,
  rate_limit_enabled: true,
  log_retention_days: 30,
};
const MAX_BLOCK_HOURS = 720;
const SETTINGS_TTL_MS = 30 * 1000;

const encoder = new TextEncoder();

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function clientIp(request) {
  const candidates = [
    request.headers.get('cf-connecting-ip'),
    request.headers.get('x-real-ip'),
    (request.headers.get('x-forwarded-for') || '').split(',')[0],
    request.headers.get('x-client-ip'),
  ];
  for (const candidate of candidates) {
    const value = (candidate || '').trim();
    if (value && value.length <= 64 && /^[0-9a-fA-F:.]+$/.test(value)) return value;
  }
  return '';
}

const PRIVATE_IP = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i;

export function securityApplication({ db, requireAdmin, fail, now, input }) {
  // Any storage failure must degrade to "allow", never take the site down.
  async function safely(operation, fallback) {
    try {
      const result = await operation();
      if (result?.error) {
        state.lastError = result.error.code || 'storage_error';
        return fallback;
      }
      return result?.data ?? fallback;
    } catch (error) {
      state.lastError = error?.code || 'storage_error';
      return fallback;
    }
  }

  const state = { ready: false, lastError: null, settings: null, settingsAt: 0 };

  // "Ready" means the security migration is applied: every table answers.
  async function checkReady() {
    const probes = ['security_events', 'security_blocks', 'security_limiter', 'security_settings'];
    for (const table of probes) {
      try {
        const result = await db.from(table).select('*').limit(1);
        if (result?.error) {
          state.ready = false;
          state.lastError = result.error.code || 'storage_error';
          return false;
        }
      } catch (error) {
        state.ready = false;
        state.lastError = error?.code || 'storage_error';
        return false;
      }
    }
    state.ready = true;
    state.lastError = null;
    return true;
  }

  async function loadSettings() {
    const fresh = Date.now() - state.settingsAt < SETTINGS_TTL_MS;
    if (state.settings && fresh) return state.settings;
    const rows = await safely(
      () => db.from('security_settings').select('overlay_enabled,overlay_text,overlay_opacity,rate_limit_enabled,log_retention_days').eq('id', 1).limit(1),
      [],
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    state.settings = row ? { ...DEFAULTS, ...row } : { ...DEFAULTS };
    state.settingsAt = Date.now();
    return state.settings;
  }

  async function event(kind, { route, method, ipHash, ua, detail = '', severity = 'info' }) {
    await safely(
      () => db.from('security_events').insert({
        id: crypto.randomUUID(),
        kind,
        route: String(route || '').slice(0, 200),
        method: String(method || '').slice(0, 10),
        ip_hash: ipHash || null,
        user_agent: String(ua || '').slice(0, 160),
        detail: String(detail || '').slice(0, 240),
        severity,
        created_at: now(),
      }),
      null,
    );
  }

  // Deduplicated logging: at most one event of a kind per key per window, so a
  // hammering client cannot flood the event table.
  async function logOnce(kind, dedupeKey, details, windowMs = 10 * 60 * 1000) {
    const slot = Math.floor(Date.now() / windowMs);
    const key = `once:${kind}:${dedupeKey}:${slot}`;
    const inserted = await safely(
      () => db.from('security_limiter')
        .insertIfAbsent({ key, window_started_at: now(), attempt_count: 1 }, { onConflict: 'key' })
        .select('key'),
      [],
    );
    if (inserted?.length === 1) await event(kind, details);
  }

  // Fixed-window counter with compare-and-set; a lost race retries.
  async function consume(bucket, key, limit) {
    const counterKey = `${bucket}:${key}`;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const found = await safely(
        () => db.from('security_limiter').select('key,window_started_at,attempt_count').eq('key', counterKey).limit(1),
        [],
      );
      if (!Array.isArray(found)) return { allowed: true };
      if (found.length === 0) {
        const inserted = await safely(
          () => db.from('security_limiter')
            .insertIfAbsent({ key: counterKey, window_started_at: new Date().toISOString(), attempt_count: 1 }, { onConflict: 'key' })
            .select('key'),
          [],
        );
        if (inserted?.length === 1) return { allowed: true };
        continue;
      }
      const row = found[0];
      const startedAt = Date.parse(row.window_started_at);
      const count = Number(row.attempt_count);
      if (!Number.isFinite(startedAt) || !Number.isSafeInteger(count)) return { allowed: true };
      const elapsed = Date.now() - startedAt;
      if (elapsed >= limit.windowMs) {
        const reset = await safely(
          () => db.from('security_limiter')
            .update({ window_started_at: new Date().toISOString(), attempt_count: 1 })
            .eq('key', counterKey).eq('window_started_at', row.window_started_at).select('key'),
          [],
        );
        if (reset?.length === 1) return { allowed: true };
        continue;
      }
      if (count >= limit.max) {
        return { allowed: false, retryAfterMs: Math.max(0, startedAt + limit.windowMs - Date.now()) };
      }
      const bumped = await safely(
        () => db.from('security_limiter')
          .update({ attempt_count: count + 1 })
          .eq('key', counterKey).eq('window_started_at', row.window_started_at).eq('attempt_count', count)
          .select('key'),
        [],
      );
      if (bumped?.length === 1) return { allowed: true };
    }
    return { allowed: true };
  }

  async function activeBlock(ipHash) {
    const rows = await safely(
      () => db.from('security_blocks').select('ip_hash,note,created_at,expires_at').eq('ip_hash', ipHash).limit(1),
      [],
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return null;
    if (Date.parse(row.expires_at) <= Date.now()) {
      await safely(() => db.from('security_blocks').delete().eq('ip_hash', ipHash), null);
      return null;
    }
    return row;
  }

  // Runs before any public route. Returns a Response to stop the request.
  async function inspect(ctx, path) {
    if (!path.startsWith('/api/')) return null;
    if (path === '/api/health') return null;
    const request = ctx.request;
    const privileged = path.startsWith('/api/studio/') || path.startsWith('/api/admin/');
    const ip = clientIp(request);
    if (!ip) return null;
    const ipHash = await sha256Hex(`${SALT}:${ip}`);
    const ua = request.headers.get('user-agent') || '';

    if (!privileged) {
      const block = await activeBlock(ipHash);
      if (block) {
        await logOnce('blocked', ipHash, {
          route: path, method: request.method, ipHash, ua,
          detail: `blocked until ${block.expires_at}`, severity: 'warning',
        });
        return json({ ok: false, error: 'access_blocked' }, 403, { 'retry-after': '3600' });
      }
    }

    const settings = await loadSettings();
    if (settings.rate_limit_enabled) {
      const bucket = request.method === 'GET' ? 'read' : 'write';
      const limit = await consume(bucket, ipHash, LIMITS[bucket]);
      if (!limit.allowed) {
        await logOnce('rate_limited', `${ipHash}:${bucket}:${path}`, {
          route: path, method: request.method, ipHash, ua,
          detail: `${bucket} window exhausted`, severity: 'warning',
        });
        const retryAfter = Math.max(1, Math.ceil(limit.retryAfterMs / 1000));
        return json({ ok: false, error: 'rate_limited' }, 429, { 'retry-after': String(retryAfter) });
      }
    }

    if (!privileged && BOT_RE.test(ua)) {
      await logOnce('bot_like', ipHash, {
        route: path, method: request.method, ipHash, ua,
        detail: 'automation-style user agent', severity: 'info',
      }, 60 * 60 * 1000);
    }
    return null;
  }

  function guardWrite(request) {
    if (request.headers.get('x-studio-request') !== '1') fail('invalid_input', 400);
  }

  async function pruneEvents(retentionDays) {
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const rows = await safely(
      () => db.from('security_events').select('id,created_at').order('created_at', { ascending: true }).limit(500),
      [],
    );
    const stale = (Array.isArray(rows) ? rows : [])
      .filter((row) => Date.parse(row.created_at) < cutoff)
      .slice(0, 150);
    for (const row of stale) {
      await safely(() => db.from('security_events').delete().eq('id', row.id), null);
    }
    // Counter and dedupe rows are meaningless after a day.
    const limiterCutoff = Date.now() - 24 * 60 * 60 * 1000;
    const counters = await safely(
      () => db.from('security_limiter').select('key,window_started_at').order('window_started_at', { ascending: true }).limit(500),
      [],
    );
    const staleCounters = (Array.isArray(counters) ? counters : [])
      .filter((row) => Date.parse(row.window_started_at) < limiterCutoff)
      .slice(0, 200);
    for (const row of staleCounters) {
      await safely(() => db.from('security_limiter').delete().eq('key', row.key), null);
    }
    return stale.length + staleCounters.length;
  }

  async function saveSettings(patch) {
    const current = await loadSettings();
    const next = {
      overlay_enabled: typeof patch.overlay_enabled === 'boolean' ? patch.overlay_enabled : current.overlay_enabled,
      overlay_text: typeof patch.overlay_text === 'string' ? patch.overlay_text.trim().slice(0, 120) : current.overlay_text,
      overlay_opacity: Number.isInteger(patch.overlay_opacity) ? Math.min(60, Math.max(5, patch.overlay_opacity)) : current.overlay_opacity,
      rate_limit_enabled: typeof patch.rate_limit_enabled === 'boolean' ? patch.rate_limit_enabled : current.rate_limit_enabled,
      log_retention_days: Number.isInteger(patch.log_retention_days) ? Math.min(365, Math.max(7, patch.log_retention_days)) : current.log_retention_days,
    };
    if (!next.overlay_text) fail('invalid_input', 400);
    const updated = await safely(
      () => db.from('security_settings').update({ ...next, updated_at: now() }).eq('id', 1).select('id'),
      [],
    );
    if (!updated?.length) {
      const inserted = await safely(
        () => db.from('security_settings').insert({ id: 1, ...next, updated_at: now() }).select('id'),
        [],
      );
      if (!inserted?.length) fail('security_unavailable', 503);
    }
    state.settings = next;
    state.settingsAt = Date.now();
    return next;
  }

  // ---- public ------------------------------------------------------------
  async function publicSettings() {
    const settings = await loadSettings();
    return json({
      ok: true,
      watermark: {
        baked: true,
        text: DEFAULTS.overlay_text,
        overlay: !!settings.overlay_enabled,
        overlayText: settings.overlay_text,
        overlayOpacity: settings.overlay_opacity,
      },
      photos: { count: PHOTOS.length, maxEdge: 1280 },
    });
  }

  // ---- studio desk -------------------------------------------------------
  async function adminRoutes(ctx, path) {
    const request = ctx.request;

    if (path === '/api/admin/security' && request.method === 'GET') {
      await requireAdmin(ctx);
      const ready = await checkReady();
      const settings = await loadSettings();
      const events = await safely(
        () => db.from('security_events')
          .select('id,kind,route,method,ip_hash,user_agent,detail,severity,created_at')
          .order('created_at', { ascending: false }).limit(500),
        [],
      );
      const blockRows = await safely(
        () => db.from('security_blocks').select('ip_hash,note,created_at,expires_at').order('created_at', { ascending: false }).limit(50),
        [],
      );
      const pruned = await pruneEvents(settings.log_retention_days);
      const all = Array.isArray(events) ? events : [];
      const since = Date.now() - 24 * 60 * 60 * 1000;
      const recent = all.filter((row) => Date.parse(row.created_at) >= since);
      const counts = recent.reduce((acc, row) => {
        acc[row.kind] = (acc[row.kind] || 0) + 1;
        return acc;
      }, {});
      const routeCounts = new Map();
      for (const row of recent) routeCounts.set(row.route, (routeCounts.get(row.route) || 0) + 1);
      const topRoutes = [...routeCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([route, count]) => ({ route, count }));
      const unique24h = new Set(recent.map((row) => row.ip_hash).filter(Boolean)).size;

      return json({
        ok: true,
        ready,
        lastError: state.lastError,
        summary: {
          events24h: recent.length,
          rateLimited24h: counts.rate_limited || 0,
          blocked24h: counts.blocked || 0,
          botLike24h: counts.bot_like || 0,
          unique24h,
          pruned,
        },
        topRoutes,
        events: all.slice(0, 100).map((row) => ({
          id: row.id,
          kind: row.kind,
          route: row.route,
          method: row.method,
          ip: row.ip_hash ? `${row.ip_hash.slice(0, 12)}…` : null,
          ua: row.user_agent || '',
          detail: row.detail || '',
          severity: row.severity || 'info',
          createdAt: row.created_at,
        })),
        blocks: (Array.isArray(blockRows) ? blockRows : []).map((row) => ({
          id: row.ip_hash,
          ip: `${row.ip_hash.slice(0, 12)}…`,
          note: row.note || '',
          createdAt: row.created_at,
          expiresAt: row.expires_at,
          active: Date.parse(row.expires_at) > Date.now(),
        })),
        settings,
        photos: {
          count: PHOTOS.length,
          totalBytes: PHOTOS.reduce((sum, item) => sum + (item.bytes || 0), 0),
          maxEdge: 1280,
        },
      });
    }

    if (path === '/api/admin/security/settings' && request.method === 'POST') {
      await requireAdmin(ctx);
      guardWrite(request);
      const body = await input(request);
      const settings = await saveSettings(body || {});
      await event('admin_action', {
        route: path, method: request.method, ipHash: await sha256Hex('studio-admin'),
        ua: request.headers.get('user-agent') || '', detail: 'security settings updated',
      });
      return json({ ok: true, settings });
    }

    if (path === '/api/admin/security/blocks' && request.method === 'POST') {
      const { user } = await requireAdmin(ctx);
      guardWrite(request);
      const body = await input(request);
      const ip = typeof body?.ip === 'string' ? body.ip.trim() : '';
      if (!ip || ip.length > 64 || !/^[0-9a-fA-F:.]+$/.test(ip)) fail('invalid_input', 400);
      if (PRIVATE_IP.test(ip)) fail('invalid_block_target', 400);
      const hours = Number.isInteger(body?.hours) ? Math.min(MAX_BLOCK_HOURS, Math.max(1, body.hours)) : 24;
      const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 120) : '';
      const ipHash = await sha256Hex(`${SALT}:${ip}`);
      const payload = {
        ip_hash: ipHash,
        note,
        created_at: now(),
        expires_at: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(),
        created_by: user?.id || null,
      };
      const updated = await safely(
        () => db.from('security_blocks').update({ note: payload.note, created_at: payload.created_at, expires_at: payload.expires_at }).eq('ip_hash', ipHash).select('ip_hash'),
        [],
      );
      if (!updated?.length) {
        await safely(() => db.from('security_blocks').insert(payload).select('ip_hash'), []);
      }
      await event('admin_action', {
        route: path, method: request.method, ipHash, ua: request.headers.get('user-agent') || '',
        detail: `network blocked for ${hours}h`, severity: 'notice',
      });
      return json({ ok: true, block: { id: ipHash, ip: `${ipHash.slice(0, 12)}…`, note, expiresAt: payload.expires_at } });
    }

    if (path === '/api/admin/security/blocks/remove' && request.method === 'POST') {
      await requireAdmin(ctx);
      guardWrite(request);
      const body = await input(request);
      const id = typeof body?.id === 'string' ? body.id : '';
      if (!/^[0-9a-f]{64}$/.test(id)) fail('invalid_input', 400);
      await safely(() => db.from('security_blocks').delete().eq('ip_hash', id), null);
      await event('admin_action', {
        route: path, method: request.method, ipHash: id.slice(0, 16),
        ua: request.headers.get('user-agent') || '', detail: 'network block removed',
      });
      return json({ ok: true });
    }

    return null;
  }

  async function routes(ctx, path) {
    if (path === '/api/site/security' && ctx.request.method === 'GET') return publicSettings();
    return adminRoutes(ctx, path);
  }

  return { inspect, routes, consume };
}
