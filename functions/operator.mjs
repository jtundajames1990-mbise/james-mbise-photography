// Tour operator itinerary builder API.
//
// Operators sign in with the site's existing Firebase Authentication. Every
// record carries operatorId and every read/write is filtered by it, so one
// operator can never reach another operator's clients, costs or proposals.
// Issued proposals are immutable snapshots reached only through an unguessable,
// hashed-at-rest token; internal costs and margins never enter the snapshot.

import {
  BOOKING_STATUSES,
  COST_CATEGORIES,
  COST_UNITS,
  ITINERARY_STATUSES,
  LIBRARY_KINDS,
  ROLES,
  ROLE_RANK,
  TRAVEL_STYLES,
  addDaysToDate,
  bookingTransitionAllowed,
  buildPublicSnapshot,
  clampNumber,
  computeQuote,
  dayDate,
  deriveDuration,
  makeReference,
  normalizeQuoteSettings,
  paymentStatusFor,
  rolePermissions,
  round2,
} from './operator-engine.mjs';

const NO_STORE = { 'cache-control': 'private, no-store' };
const PUBLIC_NO_STORE = { 'cache-control': 'no-store' };
const SALT = 'operator/proposals/v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,120}$/;
const BOOKING_METHODS = ['bank_transfer', 'cash', 'card_terminal', 'mobile_money', 'online_gateway', 'other'];
const DOCUMENT_KINDS = ['itinerary_detailed', 'itinerary_compact', 'quotation', 'booking_confirmation', 'payment_schedule'];
const PROPOSAL_ACTION_LIMIT = { windowMs: 10 * 60 * 1000, max: 12 };
const PROPOSAL_READ_LIMIT = { windowMs: 60 * 1000, max: 90 };

const json = (body, init = {}) =>
  Response.json(body, { ...init, headers: { ...NO_STORE, ...(init.headers || {}) } });
const publicJson = (body, init = {}) =>
  Response.json(body, { ...init, headers: { ...PUBLIC_NO_STORE, ...(init.headers || {}) } });

function base64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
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

function objectOf(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

// The operator tables store snake_case columns (the Sites DB convention);
// the rest of this module works with camelCase keys.
function operatorDb(source) {
  const column = (key) => String(key).replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  const field = (key) => String(key).replace(/_([a-z0-9])/g, (_, letter) => letter.toUpperCase());
  const record = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [column(key), item]));
  };
  const row = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [field(key), item]));
  };
  const projection = (cols) => {
    if (!cols || cols === '*') return '*';
    return String(cols).split(',').map((name) => {
      const trimmed = name.trim();
      return trimmed === '*' ? '*' : column(trimmed);
    }).join(',');
  };
  return {
    from(table) {
      let current = source.from(table);
      const builder = {
        select(cols) { current = current.select(projection(cols)); return builder; },
        eq(name, value) { current = current.eq(column(name), value); return builder; },
        order(name, options) { current = current.order(column(name), options); return builder; },
        limit(count) { current = current.limit(count); return builder; },
        insert(values) { current = current.insert(record(values)); return builder; },
        insertIfAbsent(values, options = {}) {
          const mapped = options.onConflict ? { ...options, onConflict: column(options.onConflict) } : options;
          current = current.insertIfAbsent(record(values), mapped);
          return builder;
        },
        update(values) { current = current.update(record(values)); return builder; },
        then(resolve, reject) {
          return Promise.resolve(current).then((result) => {
            if (!result || result.error || !Array.isArray(result.data)) return result;
            return { ...result, data: result.data.map(row) };
          }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

export function operatorApplication({ db, verifyIdToken, fail, rows, now, input, consume = null }) {
  db = operatorDb(db);
  // ---------- validation helpers ----------
  const text = (value, min, max) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < min || trimmed.length > max) return null;
    return trimmed;
  };
  const optionalText = (value, max) => {
    if (value === undefined || value === null || value === '') return '';
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > max ? null : trimmed;
  };
  const emailOf = (value) => {
    const email = text(value, 3, 200);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email.toLowerCase();
  };
  const optionalEmail = (value) => {
    if (value === undefined || value === null || value === '') return '';
    return emailOf(value) || null;
  };
  const phoneOf = (value) => {
    if (value === undefined || value === null || value === '') return '';
    const phone = text(value, 5, 40);
    if (!phone || !/^[+0-9][0-9 ()-]{4,38}$/.test(phone)) return null;
    return phone;
  };
  const uuidOf = (value) => (typeof value === 'string' && UUID_RE.test(value) ? value : null);
  const dateOf = (value) => {
    const date = typeof value === 'string' ? value.trim() : '';
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ? date : null;
  };
  const integerOf = (value, min, max) => {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return Number.isInteger(number) && number >= min && number <= max ? number : null;
  };
  const moneyOf = (value) => {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number <= 1000000000000
      ? round2(number)
      : null;
  };
  const boolOf = (value) => value === true;
  const imageOf = (value) => {
    const image = optionalText(value, 600);
    if (image === null) return null;
    if (!image) return '';
    return /^(https:\/\/|\/)[^\s]+$/.test(image) ? image : null;
  };
  const imagesOf = (value) => {
    if (!Array.isArray(value)) return [];
    const images = [];
    for (const entry of value.slice(0, 10)) {
      const image = imageOf(entry);
      if (image === null) continue;
      if (image) images.push(image);
    }
    return images;
  };
  const stringsOf = (value, maxItems = 60, itemMax = 300) => {
    if (!Array.isArray(value)) return [];
    const result = [];
    for (const entry of value.slice(0, maxItems)) {
      const item = optionalText(entry, itemMax);
      if (item === null) continue;
      if (item) result.push(item);
    }
    return result;
  };
  const hexColor = (value) => {
    const color = optionalText(value, 20);
    if (color === null) return null;
    if (!color) return '';
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
  };
  const timeOf = (value) => {
    if (value === undefined || value === null || value === '') return '';
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
  };
  const currencyOf = (value) => {
    const currency = text(value, 3, 3);
    return currency && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : null;
  };
  const statusOf = (value, allowed, fallback = null) =>
    allowed.includes(value) ? value : fallback;

  // ---------- auth ----------
  function bearerToken(request) {
    const header = request.headers.get('authorization') || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    if (token.length < 20 || token.length > 8192) return null;
    return token;
  }

  async function identityOf(request) {
    const token = bearerToken(request);
    if (!token) fail('invalid_token', 401);
    let identity;
    try {
      identity = await verifyIdToken(token);
    } catch (error) {
      if (error?.code === 'auth_configuration') fail('auth_configuration', 503);
      fail('auth_unavailable', 503);
    }
    if (!identity?.uid || typeof identity.email !== 'string' || !identity.email) fail('invalid_token', 401);
    return {
      uid: String(identity.uid),
      email: identity.email.trim().toLowerCase(),
      emailVerified: identity.emailVerified === true,
      name: typeof identity.name === 'string' ? identity.name : '',
    };
  }

  async function operatorById(operatorId) {
    const found = rows(await db.from('op_operators').select('*').eq('id', operatorId).limit(1));
    return found?.[0] || null;
  }

  async function resolveOperator(identity) {
    const direct = await operatorById(identity.uid);
    if (direct) return { operator: direct, role: 'owner', member: null };
    const membership = rows(await db.from('op_members')
      .select('*').eq('uid', identity.uid).eq('status', 'active').limit(1)) || [];
    if (membership.length) {
      const operator = await operatorById(membership[0].operatorId);
      if (operator) return { operator, role: membership[0].role, member: membership[0] };
    }
    if (identity.emailVerified) {
      const invites = rows(await db.from('op_members')
        .select('*').eq('email', identity.email).eq('status', 'invited').limit(1)) || [];
      if (invites.length) {
        const invite = invites[0];
        const updated = rows(await db.from('op_members')
          .update({ uid: identity.uid, status: 'active', acceptedAt: now(), updatedAt: now() })
          .eq('id', invite.id).eq('status', 'invited').select('*')) || [];
        if (updated.length) {
          const operator = await operatorById(invite.operatorId);
          if (operator) return { operator, role: invite.role, member: updated[0] };
        }
      }
    }
    return null;
  }

  async function requireOperator(request, minRole = 'viewer') {
    const identity = await identityOf(request);
    const resolved = await resolveOperator(identity);
    if (!resolved) fail('operator_setup_required', 403);
    const rank = ROLE_RANK[resolved.role] ?? 0;
    if (rank < (ROLE_RANK[minRole] ?? 0)) fail('forbidden', 403);
    return {
      identity,
      operator: resolved.operator,
      role: resolved.role,
      member: resolved.member,
      permissions: rolePermissions(resolved.role),
      operatorId: resolved.operator.id,
    };
  }

  // ---------- tenant-scoped access ----------
  async function findItinerary(operatorId, id) {
    const found = rows(await db.from('op_itineraries')
      .select('*').eq('id', id).eq('operatorId', operatorId).limit(1)) || [];
    return found[0] || null;
  }

  async function findClient(operatorId, id) {
    const found = rows(await db.from('op_clients')
      .select('*').eq('id', id).eq('operatorId', operatorId).limit(1)) || [];
    return found[0] || null;
  }

  async function findBooking(operatorId, id) {
    const found = rows(await db.from('op_bookings')
      .select('*').eq('id', id).eq('operatorId', operatorId).limit(1)) || [];
    return found[0] || null;
  }

  async function audit(operatorId, identity, action, entityType, entityId, detail = null) {
    try {
      await db.from('op_audit').insert({
        id: crypto.randomUUID(),
        operatorId,
        actorUid: identity?.uid || null,
        actorEmail: identity?.email || null,
        action,
        entityType,
        entityId,
        detail: detail && typeof detail === 'object' ? detail : null,
        createdAt: now(),
      }).select('id');
    } catch {
      // Auditing is best-effort; never block the business action it records.
    }
  }

  async function notify(operatorId, { kind, title, body, dedupeKey, referenceType = null, referenceId = null }) {
    if (!operatorId || !dedupeKey) return;
    try {
      await db.from('op_notifications').insertIfAbsent({
        id: crypto.randomUUID(),
        operatorId,
        kind,
        title,
        body,
        referenceType,
        referenceId,
        status: 'ready',
        createdAt: now(),
        dedupeKey,
      }, { onConflict: 'dedupeKey' }).select('id');
    } catch {
      // Notification delivery is best-effort; the desk still shows live records.
    }
  }

  async function limitPublic(request, bucket, scope, limit) {
    if (!consume) return;
    const ip = clientIp(request);
    if (!ip) return;
    const ipHash = await sha256(`${SALT}:${ip}`);
    const result = await consume(`operator_${bucket}`, `${ipHash}:${scope}`, limit);
    if (!result.allowed) fail('rate_limited', 429);
  }

  // ---------- sanitisation ----------
  function sanitizeActivity(raw, index) {
    const source = objectOf(raw);
    return {
      id: uuidOf(source.id) || crypto.randomUUID(),
      title: optionalText(source.title, 160) || '',
      description: optionalText(source.description, 2000) || '',
      startTime: timeOf(source.startTime) || '',
      durationMin: integerOf(source.durationMin, 0, 10000) ?? 0,
      libraryItemId: uuidOf(source.libraryItemId),
      optional: source.optional === true,
      notes: optionalText(source.notes, 500) || '',
      _index: index,
    };
  }

  function sanitizeDay(raw, index, startDate, autoDates) {
    const source = objectOf(raw);
    const id = uuidOf(source.id) || crypto.randomUUID();
    const date = autoDates && startDate ? dayDate(startDate, index) : (dateOf(source.date) || '');
    const accommodationSource = objectOf(source.accommodation);
    const transportSource = objectOf(source.transport);
    const mealsSource = objectOf(source.meals);
    const day = {
      id,
      date,
      kind: ['arrival', 'departure', 'explore', 'transfer', 'rest', 'custom'].includes(source.kind)
        ? source.kind
        : 'explore',
      title: optionalText(source.title, 160) || '',
      destination: optionalText(source.destination, 160) || '',
      route: optionalText(source.route, 240) || '',
      from: optionalText(source.from, 120) || '',
      to: optionalText(source.to, 120) || '',
      description: optionalText(source.description, 8000) || '',
      startTime: timeOf(source.startTime) || '',
      endTime: timeOf(source.endTime) || '',
      accommodation: {
        name: optionalText(accommodationSource.name, 160) || '',
        type: optionalText(accommodationSource.type, 60) || '',
        roomType: optionalText(accommodationSource.roomType, 120) || '',
        mealPlan: optionalText(accommodationSource.mealPlan, 120) || '',
        libraryItemId: uuidOf(accommodationSource.libraryItemId),
      },
      meals: {
        breakfast: mealsSource.breakfast === true,
        lunch: mealsSource.lunch === true,
        dinner: mealsSource.dinner === true,
        packedLunch: mealsSource.packedLunch === true,
      },
      transport: {
        vehicle: optionalText(transportSource.vehicle, 120) || '',
        vehicleLibraryId: uuidOf(transportSource.vehicleLibraryId),
        guide: optionalText(transportSource.guide, 120) || '',
        guideLibraryId: uuidOf(transportSource.guideLibraryId),
        distanceKm: round2(clampNumber(transportSource.distanceKm, 0, 100000)),
        durationMin: integerOf(transportSource.durationMin, 0, 20000) ?? 0,
        notes: optionalText(transportSource.notes, 1000) || '',
      },
      activities: (Array.isArray(source.activities) ? source.activities : [])
        .slice(0, 30).map(sanitizeActivity),
      optionalActivities: (Array.isArray(source.optionalActivities) ? source.optionalActivities : [])
        .slice(0, 30).map(sanitizeActivity),
      parkVisits: stringsOf(source.parkVisits, 12, 160),
      included: stringsOf(source.included, 30, 240),
      excluded: stringsOf(source.excluded, 30, 240),
      images: imagesOf(source.images),
      travelerNotes: optionalText(source.travelerNotes, 2000) || '',
      internalNotes: optionalText(source.internalNotes, 2000) || '',
    };
    return day;
  }

  function sanitizeCosts(raw) {
    if (!Array.isArray(raw)) return [];
    const costs = [];
    for (const entry of raw.slice(0, 240)) {
      const cost = objectOf(entry);
      const label = optionalText(cost.label, 160);
      const unitPrice = moneyOf(cost.unitPrice);
      if (label === null || unitPrice === null) continue;
      costs.push({
        id: uuidOf(cost.id) || crypto.randomUUID(),
        category: statusOf(cost.category, COST_CATEGORIES, 'other'),
        label: label || 'Cost item',
        unit: statusOf(cost.unit, COST_UNITS, 'per_trip'),
        qty: moneyOf(cost.qty ?? 1) ?? 1,
        unitPrice,
        optional: cost.optional === true,
        supplier: optionalText(cost.supplier, 160) || '',
        notes: optionalText(cost.notes, 500) || '',
        taxable: cost.taxable !== false,
        dayId: uuidOf(cost.dayId),
      });
    }
    return costs;
  }

  function sanitizePricing(raw, identity) {
    const source = objectOf(raw);
    const settings = normalizeQuoteSettings(source);
    if (source.override && typeof source.override === 'object' && moneyOf(source.override.total) > 0) {
      const reason = text(source.override.reason, 3, 500);
      if (!reason) fail('override_reason_required', 400);
      settings.override = {
        total: moneyOf(source.override.total),
        reason,
        by: identity?.email || null,
        at: now(),
      };
    } else {
      settings.override = null;
    }
    return settings;
  }

  function sanitizePolicies(raw) {
    const source = objectOf(raw);
    const field = (key, max) => optionalText(source[key], max) || '';
    return {
      bookingConditions: field('bookingConditions', 8000),
      paymentSchedule: field('paymentSchedule', 8000),
      cancellationPolicy: field('cancellationPolicy', 8000),
      childPolicy: field('childPolicy', 4000),
      luggageGuidance: field('luggageGuidance', 4000),
      clothingGuidance: field('clothingGuidance', 4000),
      healthPreparation: field('healthPreparation', 4000),
      importantNotes: field('importantNotes', 4000),
      emergencyContact: field('emergencyContact', 2000),
    };
  }

  function sanitizeInclusions(raw) {
    const source = objectOf(raw);
    return {
      included: stringsOf(source.included, 80, 300),
      excluded: stringsOf(source.excluded, 80, 300),
      accommodation: optionalText(source.accommodation, 4000) || '',
      transport: optionalText(source.transport, 4000) || '',
      parkFees: optionalText(source.parkFees, 4000) || '',
      activities: optionalText(source.activities, 4000) || '',
    };
  }

  function dayWarnings(days, startDate, endDate) {
    const warnings = [];
    const seenDates = new Set();
    let previousTo = '';
    days.forEach((day, index) => {
      const number = index + 1;
      if (!day.title) warnings.push({ code: 'day_title', day: number, message: `Day ${number} needs a title.` });
      if (!day.date) warnings.push({ code: 'day_date', day: number, message: `Day ${number} has no date.` });
      if (day.date && (day.date < startDate || day.date > endDate)) {
        warnings.push({ code: 'day_outside_range', day: number, message: `Day ${number} falls outside the trip dates.` });
      }
      if (day.date && seenDates.has(day.date)) {
        warnings.push({ code: 'day_duplicate_date', day: number, message: `Day ${number} shares a date with another day.` });
      }
      if (day.date) seenDates.add(day.date);
      if (day.kind !== 'rest' && index > 0 && previousTo && day.from && day.from.toLowerCase() !== previousTo.toLowerCase()) {
        warnings.push({
          code: 'route_gap',
          day: number,
          message: `Day ${number} starts in ${day.from} but the previous overnight was ${previousTo}.`,
        });
      }
      if (day.to) previousTo = day.to;
      else if (day.accommodation.name) previousTo = day.accommodation.name;
      if (index < days.length - 1 && !day.accommodation.name && day.kind !== 'rest') {
        warnings.push({ code: 'day_accommodation', day: number, message: `Day ${number} has no overnight accommodation.` });
      }
      if (day.transport.distanceKm > 0 && !day.transport.vehicle) {
        warnings.push({ code: 'day_vehicle', day: number, message: `Day ${number} records driving distance without a vehicle.` });
      }
    });
    return warnings;
  }

  function dayModels(days) {
    return days.map((day) => {
      const { _index, ...rest } = day;
      rest.activities = rest.activities.map(({ _index: ignored, ...activity }) => activity);
      rest.optionalActivities = rest.optionalActivities.map(({ _index: ignored, ...activity }) => activity);
      return rest;
    });
  }

  function publicItinerary(itinerary) {
    if (!itinerary) return null;
    return {
      ...itinerary,
      // Costs, supplier names, margins and override reasons stay server-side in
      // the authoring payload; the client-facing page receives the issued snapshot.
      costs: itinerary.costs,
      pricing: itinerary.pricing,
    };
  }

  function summaryOf(itinerary) {
    const quote = itinerary.quote || {};
    return {
      id: itinerary.id,
      reference: itinerary.reference,
      title: itinerary.title,
      status: itinerary.status,
      clientName: itinerary.clientName,
      clientEmail: itinerary.clientEmail,
      startDate: itinerary.startDate,
      endDate: itinerary.endDate,
      daysCount: itinerary.daysCount,
      nightsCount: itinerary.nightsCount,
      adults: itinerary.adults,
      children: itinerary.children,
      currency: itinerary.currency,
      destinations: Array.isArray(itinerary.destinations) ? itinerary.destinations.slice(0, 6) : [],
      travelStyle: itinerary.travelStyle,
      clientTotal: quote.clientTotal ?? 0,
      costTotal: quote.costSubtotal ?? 0,
      marginBp: quote.marginBp ?? 0,
      deposit: quote.depositAmount ?? 0,
      balance: quote.balanceDue ?? 0,
      issuedVersion: itinerary.issuedVersion ?? null,
      updatedAt: itinerary.updatedAt,
      createdAt: itinerary.createdAt,
      archived: itinerary.archived === true,
      bookingId: itinerary.bookingId || null,
    };
  }

  async function uniqueReference(operatorId, prefix = 'TRL') {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const reference = makeReference(prefix);
      const found = rows(await db.from('op_itineraries')
        .select('id').eq('operatorId', operatorId).eq('reference', reference).limit(1));
      if (!found?.length) return reference;
    }
    fail('reference_unavailable', 503);
  }

  function operatorPrefix(operator) {
    const name = String(operator?.companyName || 'Trip').replace(/[^A-Za-z]/g, '').toUpperCase();
    return (name.slice(0, 3) || 'TRL').padEnd(3, 'X');
  }

  function quoteFor(record) {
    return computeQuote({
      currency: record.currency,
      adults: record.adults,
      children: record.children,
      days: record.daysCount,
      nights: record.nightsCount,
      rooms: record.rooms,
      singleRooms: record.singleRooms,
      vehicles: record.vehicles,
      costs: record.costs,
      pricing: record.pricing,
    });
  }

  function buildItinerary({ raw, existing, identity, operator, clientId, reference }) {
    const body = objectOf(raw);
    const pick = (key, fallback) => (has(body, key) ? body[key] : fallback);
    const title = text(pick('title', existing?.title), 2, 160);
    if (!title) fail('invalid_input', 400);
    const startDate = dateOf(pick('startDate', existing?.startDate));
    const endDate = dateOf(pick('endDate', existing?.endDate));
    if (!startDate || !endDate) fail('invalid_input', 400);
    const duration = deriveDuration(startDate, endDate);
    if (!duration.valid) fail('invalid_date_range', 400);
    const adults = integerOf(pick('adults', existing?.adults ?? 1), 1, 60);
    const children = integerOf(pick('children', existing?.children ?? 0), 0, 30);
    if (adults === null || children === null) fail('invalid_input', 400);
    const currency = currencyOf(pick('currency', existing?.currency || operator.settings?.currency || 'USD'));
    if (!currency) fail('invalid_input', 400);
    const status = statusOf(pick('status', existing?.status || 'draft'), ['draft', 'ready'], 'draft');
    const travelStyle = statusOf(pick('travelStyle', existing?.travelStyle), TRAVEL_STYLES, 'custom');
    const language = optionalText(pick('language', existing?.language || 'English'), 60) || 'English';
    const country = optionalText(pick('country', existing?.country || 'Tanzania'), 120) || 'Tanzania';
    const regions = stringsOf(pick('regions', existing?.regions), 20, 120);
    const autoDates = pick('autoDates', existing?.autoDates ?? true) !== false;
    const rooms = integerOf(pick('rooms', existing?.rooms ?? Math.max(1, Math.ceil((adults + children) / 2))), 1, 60);
    const singleRooms = integerOf(pick('singleRooms', existing?.singleRooms ?? 0), 0, 60);
    const vehicles = integerOf(pick('vehicles', existing?.vehicles ?? 1), 0, 30);
    if (rooms === null || singleRooms === null || vehicles === null) fail('invalid_input', 400);

    const rawDays = pick('days', existing?.days);
    const daysSource = Array.isArray(rawDays) ? rawDays : [];
    const days = [];
    for (let index = 0; index < duration.days; index += 1) {
      days.push(sanitizeDay(daysSource[index] || {}, index, startDate, autoDates));
    }
    const dayList = dayModels(days);
    const destinations = stringsOf(pick('destinations', existing?.destinations), 24, 160);
    const inferredDestinations = dayList
      .map((day) => day.destination)
      .filter(Boolean);
    const mergedDestinations = destinations.length ? destinations : Array.from(new Set(inferredDestinations)).slice(0, 24);
    const costs = sanitizeCosts(pick('costs', existing?.costs));
    const pricing = sanitizePricing(pick('pricing', existing?.pricing), identity);
    const clientName = optionalText(pick('clientName', existing?.clientName), 160);
    const clientEmail = optionalEmail(pick('clientEmail', existing?.clientEmail));
    const clientPhone = phoneOf(pick('clientPhone', existing?.clientPhone));
    const heroImage = imageOf(pick('heroImage', existing?.heroImage));
    if (clientName === null || clientEmail === null || clientPhone === null || heroImage === null) fail('invalid_input', 400);
    const daysCount = duration.days;
    const nightsCount = duration.nights;
    const record = {
      id: existing?.id || crypto.randomUUID(),
      operatorId: operator.id,
      reference: existing?.reference || reference,
      title,
      status,
      clientId: clientId || null,
      clientName: clientName || '',
      clientEmail: clientEmail || '',
      clientPhone: clientPhone || '',
      adults,
      children,
      childrenAges: Array.isArray(pick('childrenAges', existing?.childrenAges))
        ? pick('childrenAges', existing?.childrenAges).slice(0, 30).map((age) => integerOf(age, 0, 17)).filter((age) => age !== null)
        : [],
      startDate,
      endDate,
      daysCount,
      nightsCount,
      country,
      regions,
      destinations: mergedDestinations,
      travelStyle,
      language,
      currency,
      introduction: optionalText(pick('introduction', existing?.introduction), 4000) || '',
      internalNotes: optionalText(pick('internalNotes', existing?.internalNotes), 4000) || '',
      highlights: stringsOf(pick('highlights', existing?.highlights), 12, 200),
      heroImage: heroImage || '',
      rooms,
      singleRooms,
      vehicles,
      autoDates,
      requiresTravelerInfo: pick('requiresTravelerInfo', existing?.requiresTravelerInfo) === true,
      days: dayList,
      costs,
      pricing,
      inclusions: sanitizeInclusions(pick('inclusions', existing?.inclusions)),
      policies: sanitizePolicies(pick('policies', existing?.policies)),
      optionalActivities: (Array.isArray(pick('optionalActivities', existing?.optionalActivities))
        ? pick('optionalActivities', existing?.optionalActivities)
        : []).slice(0, 30).map((item, index) => {
        const source = objectOf(item);
        return {
          id: uuidOf(source.id) || crypto.randomUUID(),
          title: optionalText(source.title, 160) || '',
          description: optionalText(source.description, 1000) || '',
          price: moneyOf(source.price) ?? 0,
          _index: index,
        };
      }).map(({ _index, ...item }) => item),
      createdBy: existing?.createdBy || identity.uid,
      updatedBy: identity.uid,
      createdAt: existing?.createdAt || now(),
      updatedAt: now(),
      revision: (existing?.revision || 0) + 1,
      archived: false,
      issuedVersion: existing?.issuedVersion ?? null,
      lastIssuedAt: existing?.lastIssuedAt || null,
      acceptedAt: existing?.acceptedAt || null,
      bookingId: existing?.bookingId || null,
    };
    const quote = quoteFor(record);
    record.quote = quote;
    record.summary = {
      clientTotal: quote.clientTotal,
      costTotal: quote.costSubtotal,
      marginBp: quote.marginBp,
      deposit: quote.depositAmount,
      balance: quote.balanceDue,
      currency: quote.currency,
    };
    record.quoteUpdatedAt = now();
    return { record, quote, warnings: [...dayWarnings(dayList, startDate, endDate), ...quote.warnings] };
  }

  function issueReadiness(itinerary, quote) {
    const issues = [];
    if (!itinerary.clientName) issues.push('Add the client name before issuing.');
    if (!itinerary.clientEmail && !itinerary.clientPhone) issues.push('Add a client email or phone so the proposal can be followed up.');
    if (!itinerary.startDate || !itinerary.endDate) issues.push('Set the travel dates.');
    if (!Array.isArray(itinerary.days) || itinerary.days.length === 0) issues.push('Add at least one itinerary day.');
    if (itinerary.days?.some((day) => !day.title)) issues.push('Give every day a title.');
    if (!itinerary.costs?.length) issues.push('Add at least one cost item.');
    if (!(quote.clientTotal > 0)) issues.push('The client price must be greater than zero.');
    return issues;
  }

  function linkStatus(link) {
    if (link.revokedAt) return 'revoked';
    if (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) return 'expired';
    return 'active';
  }

  function publicEvent(event) {
    return {
      id: event.id,
      type: event.type,
      actorName: event.actorName || 'Client',
      message: event.message || '',
      createdAt: event.createdAt,
    };
  }

  async function proposalForToken(token, request) {
    if (!TOKEN_RE.test(token)) fail('proposal_not_found', 404);
    const tokenHash = await sha256(token);
    const links = rows(await db.from('proposal_links')
      .select('*').eq('tokenHash', tokenHash).limit(1)) || [];
    const link = links[0];
    if (!link) fail('proposal_not_found', 404);
    if (link.revokedAt) fail('proposal_not_found', 404);
    if (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) fail('proposal_expired', 410);
    const versions = rows(await db.from('proposal_versions')
      .select('*').eq('id', link.versionId).eq('operatorId', link.operatorId).limit(1)) || [];
    const version = versions[0];
    if (!version) fail('proposal_not_found', 404);
    const latestRows = rows(await db.from('proposal_versions')
      .select('id,version,status,createdAt')
      .eq('itineraryId', link.itineraryId)
      .eq('operatorId', link.operatorId)
      .limit(300)) || [];
    const latest = latestRows.reduce((max, row) => (row.version > (max?.version || 0) ? row : max), null);
    const bookings = rows(await db.from('op_bookings')
      .select('*').eq('itineraryId', link.itineraryId).eq('operatorId', link.operatorId)
      .order('createdAt', { ascending: false }).limit(1)) || [];
    const events = rows(await db.from('proposal_events')
      .select('*').eq('versionId', version.id).eq('operatorId', link.operatorId)
      .order('createdAt', { ascending: false }).limit(20)) || [];
    if (request) await limitPublic(request, 'read', link.id, PROPOSAL_READ_LIMIT);
    return { link, version, latest, booking: bookings[0] || null, events };
  }

  function publicBooking(booking) {
    if (!booking) return null;
    return {
      id: booking.id,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      total: booking.total,
      currency: booking.currency,
      deposit: booking.deposit,
      balance: booking.balance,
      depositDueDate: booking.depositDueDate || '',
      balanceDueDate: booking.balanceDueDate || '',
      createdAt: booking.createdAt,
      confirmedAt: booking.confirmedAt || null,
      cancelledAt: booking.cancelledAt || null,
    };
  }

  // ---------- profile / session ----------
  async function session(identity) {
    const resolved = await resolveOperator(identity);
    if (!resolved) {
      const invites = rows(await db.from('op_members')
        .select('id,email,role,status,operatorId').eq('email', identity.email).eq('status', 'invited').limit(1)) || [];
      return {
        signedIn: true,
        needsSetup: true,
        needsVerification: invites.length > 0 && !identity.emailVerified,
        identity: {
          email: identity.email,
          name: identity.name || '',
          emailVerified: identity.emailVerified,
        },
      };
    }
    return {
      signedIn: true,
      needsSetup: false,
      identity: { email: identity.email, name: identity.name || '', emailVerified: identity.emailVerified },
      operator: resolved.operator,
      membership: { role: resolved.role, memberId: resolved.member?.id || null },
      permissions: rolePermissions(resolved.role),
    };
  }

  // ---------- routes ----------
  async function operatorRoutes(ctx, path) {
    const request = ctx.request;

    if (path === '/api/operator/session' && request.method === 'GET') {
      const identity = await identityOf(request);
      return json({ ok: true, ...(await session(identity)) });
    }

    if (path === '/api/operator/setup' && request.method === 'POST') {
      const identity = await identityOf(request);
      const existing = await resolveOperator(identity);
      if (existing) return json({ ok: true, ...(await session(identity)) });
      const invites = rows(await db.from('op_members')
        .select('id,operatorId,role,status').eq('email', identity.email).limit(1)) || [];
      if (invites.length) {
        if (!identity.emailVerified) fail('email_verification_required', 403);
        const resolved = await resolveOperator(identity);
        if (resolved) return json({ ok: true, ...(await session(identity)) });
        fail('invitation_unavailable', 409);
      }
      const body = await input(request);
      const companyName = text(body?.companyName, 2, 160);
      const contactName = optionalText(body?.contactName, 120) || identity.name || '';
      const phone = phoneOf(body?.phone);
      const website = optionalText(body?.website, 200);
      const address = optionalText(body?.address, 400);
      const country = optionalText(body?.country || 'Tanzania', 120) || 'Tanzania';
      const currency = currencyOf(body?.currency || 'USD');
      if (!companyName || phone === null || website === null || address === null || !currency) fail('invalid_input', 400);
      const stamp = now();
      const operator = {
        id: identity.uid,
        ownerEmail: identity.email,
        companyName,
        contactName,
        email: identity.email,
        phone,
        website,
        address,
        country,
        logoUrl: '',
        brandColor: '#173d32',
        footerNote: '',
        settings: {
          currency,
          defaultCountry: country,
          defaultLanguage: 'English',
          proposalValidDays: 14,
          depositDueDays: 7,
          balanceDueDaysBeforeStart: 30,
          autoConfirmOnAccept: false,
          requireDepositToConfirm: true,
          requestTravelerInfo: false,
          taxLabel: 'Tax',
          pricing: normalizeQuoteSettings({ mode: 'markup', markupBp: 2500, deposit: { kind: 'percent', valueBp: 2000 } }),
        },
        createdAt: stamp,
        updatedAt: stamp,
      };
      rows(await db.from('op_operators').insert(operator).select('id'));
      rows(await db.from('op_members').insert({
        id: crypto.randomUUID(),
        operatorId: identity.uid,
        uid: identity.uid,
        email: identity.email,
        role: 'owner',
        status: 'active',
        invitedBy: identity.uid,
        createdAt: stamp,
        acceptedAt: stamp,
        updatedAt: stamp,
      }).select('id'));
      await audit(identity.uid, identity, 'operator.setup', 'operator', identity.uid, { companyName });
      return json({ ok: true, ...(await session(identity)) }, { status: 201 });
    }

    const auth = await requireOperator(request);
    const { identity, operator } = auth;

    if (path === '/api/operator/profile' && request.method === 'PATCH') {
      if (!auth.permissions.manageSettings) fail('forbidden', 403);
      const body = await input(request);
      const patch = { updatedAt: now() };
      if (has(body, 'companyName')) patch.companyName = text(body.companyName, 2, 160) || fail('invalid_input', 400);
      if (has(body, 'contactName')) patch.contactName = optionalText(body.contactName, 120);
      if (has(body, 'phone')) patch.phone = phoneOf(body.phone) ?? fail('invalid_input', 400);
      if (has(body, 'website')) patch.website = optionalText(body.website, 200);
      if (has(body, 'address')) patch.address = optionalText(body.address, 400);
      if (has(body, 'country')) patch.country = optionalText(body.country, 120) || 'Tanzania';
      if (has(body, 'logoUrl')) patch.logoUrl = imageOf(body.logoUrl) ?? fail('invalid_input', 400);
      if (has(body, 'brandColor')) patch.brandColor = hexColor(body.brandColor) ?? fail('invalid_input', 400);
      if (has(body, 'footerNote')) patch.footerNote = optionalText(body.footerNote, 500);
      if (Object.values(patch).some((value) => value === null)) fail('invalid_input', 400);
      const updated = rows(await db.from('op_operators').update(patch).eq('id', operator.id).select('*'));
      await audit(operator.id, identity, 'operator.profile', 'operator', operator.id, null);
      return json({ ok: true, operator: updated?.[0] || operator });
    }

    if (path === '/api/operator/settings' && request.method === 'PATCH') {
      if (!auth.permissions.manageSettings) fail('forbidden', 403);
      const body = await input(request);
      const current = objectOf(operator.settings);
      const settings = {
        currency: has(body, 'currency')
          ? currencyOf(body.currency) || fail('invalid_input', 400)
          : current.currency || 'USD',
        defaultCountry: has(body, 'defaultCountry') ? optionalText(body.defaultCountry, 120) || 'Tanzania' : current.defaultCountry || 'Tanzania',
        defaultLanguage: has(body, 'defaultLanguage') ? optionalText(body.defaultLanguage, 60) || 'English' : current.defaultLanguage || 'English',
        proposalValidDays: has(body, 'proposalValidDays')
          ? integerOf(body.proposalValidDays, 1, 365) ?? fail('invalid_input', 400)
          : current.proposalValidDays ?? 14,
        depositDueDays: has(body, 'depositDueDays')
          ? integerOf(body.depositDueDays, 0, 90) ?? fail('invalid_input', 400)
          : current.depositDueDays ?? 7,
        balanceDueDaysBeforeStart: has(body, 'balanceDueDaysBeforeStart')
          ? integerOf(body.balanceDueDaysBeforeStart, 0, 180) ?? fail('invalid_input', 400)
          : current.balanceDueDaysBeforeStart ?? 30,
        autoConfirmOnAccept: has(body, 'autoConfirmOnAccept') ? body.autoConfirmOnAccept === true : current.autoConfirmOnAccept === true,
        requireDepositToConfirm: has(body, 'requireDepositToConfirm')
          ? body.requireDepositToConfirm === true
          : current.requireDepositToConfirm !== false,
        requestTravelerInfo: has(body, 'requestTravelerInfo') ? body.requestTravelerInfo === true : current.requestTravelerInfo === true,
        taxLabel: has(body, 'taxLabel') ? optionalText(body.taxLabel, 40) || 'Tax' : current.taxLabel || 'Tax',
        pricing: has(body, 'pricing')
          ? sanitizePricing(body.pricing, identity)
          : normalizeQuoteSettings(current.pricing),
      };
      const updated = rows(await db.from('op_operators').update({ settings, updatedAt: now() }).eq('id', operator.id).select('*'));
      await audit(operator.id, identity, 'operator.settings', 'operator', operator.id, null);
      return json({ ok: true, operator: updated?.[0] || operator });
    }

    if (path === '/api/operator/team' && request.method === 'GET') {
      if (!auth.permissions.manageTeam) fail('forbidden', 403);
      const members = rows(await db.from('op_members')
        .select('id,operatorId,uid,email,role,status,createdAt,acceptedAt,updatedAt')
        .eq('operatorId', operator.id).limit(100)) || [];
      return json({ ok: true, members });
    }

    if (path === '/api/operator/team' && request.method === 'POST') {
      if (!auth.permissions.manageTeam) fail('forbidden', 403);
      const body = await input(request);
      const email = emailOf(body?.email);
      const role = statusOf(body?.role, ['manager', 'agent', 'viewer'], null);
      if (!email || !role) fail('invalid_input', 400);
      const existing = rows(await db.from('op_members')
        .select('id,status,role').eq('operatorId', operator.id).eq('email', email).limit(1)) || [];
      if (existing.length && existing[0].status !== 'revoked') {
        if (existing[0].status === 'invited') {
          const updated = rows(await db.from('op_members')
            .update({ role, updatedAt: now() }).eq('id', existing[0].id).eq('operatorId', operator.id).select('*'));
          return json({ ok: true, member: updated?.[0] || null });
        }
        fail('member_exists', 409);
      }
      const stamp = now();
      const inserted = rows(await db.from('op_members').insert({
        id: crypto.randomUUID(),
        operatorId: operator.id,
        uid: null,
        email,
        role,
        status: 'invited',
        invitedBy: identity.uid,
        createdAt: stamp,
        acceptedAt: null,
        updatedAt: stamp,
      }).select('*'));
      await audit(operator.id, identity, 'team.invite', 'member', inserted?.[0]?.id, { email, role });
      return json({ ok: true, member: inserted?.[0] || null }, { status: 201 });
    }

    const memberMatch = path.match(/^\/api\/operator\/team\/([0-9a-f-]{36})$/);
    if (memberMatch && request.method === 'PATCH') {
      if (!auth.permissions.manageTeam) fail('forbidden', 403);
      const body = await input(request);
      const found = rows(await db.from('op_members')
        .select('*').eq('id', memberMatch[1]).eq('operatorId', operator.id).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      if (found[0].role === 'owner') fail('forbidden', 403);
      const patch = { updatedAt: now() };
      if (has(body, 'role')) patch.role = statusOf(body.role, ['manager', 'agent', 'viewer'], null) || fail('invalid_input', 400);
      if (has(body, 'status')) patch.status = statusOf(body.status, ['invited', 'active', 'revoked'], null) || fail('invalid_input', 400);
      const updated = rows(await db.from('op_members')
        .update(patch).eq('id', memberMatch[1]).eq('operatorId', operator.id).select('*'));
      await audit(operator.id, identity, 'team.update', 'member', memberMatch[1], { role: patch.role, status: patch.status });
      return json({ ok: true, member: updated?.[0] || null });
    }

    // ---------- dashboard ----------
    if (path === '/api/operator/dashboard' && request.method === 'GET') {
      const today = now().slice(0, 10);
      const [itineraryRows, versionRows, bookingRows, linkRows] = await Promise.all([
        db.from('op_itineraries').select('*').eq('operatorId', operator.id).order('updatedAt', { ascending: false }).limit(1000),
        db.from('proposal_versions').select('id,itineraryId,version,status,totals,createdAt').eq('operatorId', operator.id).order('createdAt', { ascending: false }).limit(1000),
        db.from('op_bookings').select('*').eq('operatorId', operator.id).order('createdAt', { ascending: false }).limit(1000),
        db.from('proposal_links').select('id,itineraryId,versionId,expiresAt,revokedAt,createdAt').eq('operatorId', operator.id).limit(500),
      ]);
      const itineraries = rows(itineraryRows) || [];
      const versions = rows(versionRows) || [];
      const bookings = rows(bookingRows) || [];
      const links = rows(linkRows) || [];
      const liveItineraries = itineraries.filter((item) => !item.archived);
      const latestByItinerary = new Map();
      for (const version of versions) {
        const current = latestByItinerary.get(version.itineraryId);
        if (!current || version.version > current.version) latestByItinerary.set(version.itineraryId, version);
      }
      const quotedRevenue = Array.from(latestByItinerary.values())
        .filter((version) => ['issued', 'accepted', 'superseded'].includes(version.status))
        .reduce((sum, version) => sum + (Number(version.totals?.total) || 0), 0);
      const proposalsSent = versions.length;
      const accepted = versions.filter((version) => version.status === 'accepted').length;
      const activeBookings = bookings.filter((booking) => booking.status !== 'cancelled');
      const upcoming = activeBookings.filter((booking) => ['confirmed', 'completed'].includes(booking.status)
        && booking.startDate && booking.startDate >= today && booking.status !== 'completed').length;
      const pendingPayments = activeBookings.filter((booking) => Number(booking.balance) > 0).length;
      const confirmedBookings = bookings.filter((booking) => ['confirmed', 'completed'].includes(booking.status)).length;
      const conversion = proposalsSent > 0 ? Math.round((confirmedBookings / proposalsSent) * 1000) / 10 : 0;

      // Reminders are generated lazily on dashboard reads, which avoids a cron
      // worker while keeping notifications idempotent through dedupe keys.
      for (const booking of activeBookings.slice(0, 200)) {
        if (Number(booking.balance) > 0 && booking.depositDueDate && booking.depositDueDate <= addDaysToDate(today, 7)
          && Number(booking.paidTotal || 0) < Number(booking.deposit || 0)) {
          await notify(operator.id, {
            kind: 'deposit_due',
            title: `Deposit due - ${booking.reference || booking.clientName || 'booking'}`,
            body: `A deposit of ${booking.currency} ${booking.deposit} is due by ${booking.depositDueDate}.`,
            dedupeKey: `deposit:${booking.id}:${booking.depositDueDate}`,
            referenceType: 'booking',
            referenceId: booking.id,
          });
        }
        if (booking.status === 'confirmed' && booking.startDate && booking.startDate >= today
          && booking.startDate <= addDaysToDate(today, 14)) {
          await notify(operator.id, {
            kind: 'departure',
            title: `Trip departing ${booking.startDate}`,
            body: `${booking.clientName || 'A client'} departs on ${booking.startDate}. Check final documents and transfers.`,
            dedupeKey: `departure:${booking.id}`,
            referenceType: 'booking',
            referenceId: booking.id,
          });
        }
      }
      for (const link of links) {
        if (link.revokedAt || !link.expiresAt) continue;
        if (link.expiresAt.slice(0, 10) <= addDaysToDate(today, 3) && link.expiresAt.slice(0, 10) >= today) {
          await notify(operator.id, {
            kind: 'proposal_expiry',
            title: 'Proposal expiring soon',
            body: `A shared proposal expires on ${link.expiresAt.slice(0, 10)}.`,
            dedupeKey: `expiry:${link.id}:${link.expiresAt.slice(0, 10)}`,
            referenceType: 'itinerary',
            referenceId: link.itineraryId,
          });
        }
      }

      return json({
        ok: true,
        counts: {
          itineraries: liveItineraries.length,
          drafts: liveItineraries.filter((item) => item.status === 'draft').length,
          ready: liveItineraries.filter((item) => item.status === 'ready').length,
          proposalsSent,
          clientApproved: accepted,
          confirmedBookings,
          upcoming,
          pendingPayments,
          quotedRevenue: round2(quotedRevenue),
          conversion,
        },
        recent: liveItineraries.slice(0, 8).map(summaryOf),
        currency: operator.settings?.currency || 'USD',
      });
    }

    // ---------- notifications ----------
    if (path === '/api/operator/notifications' && request.method === 'GET') {
      const notifications = rows(await db.from('op_notifications')
        .select('*').eq('operatorId', operator.id)
        .order('createdAt', { ascending: false }).limit(60)) || [];
      return json({
        ok: true,
        notifications,
        unread: notifications.filter((item) => item.status === 'ready').length,
      });
    }
    const notificationMatch = path.match(/^\/api\/operator\/notifications\/([0-9a-f-]{36})$/);
    if (notificationMatch && request.method === 'PATCH') {
      const updated = rows(await db.from('op_notifications')
        .update({ status: 'read', readAt: now() })
        .eq('id', notificationMatch[1]).eq('operatorId', operator.id).select('id,status'));
      if (!updated?.length) fail('not_found', 404);
      return json({ ok: true });
    }
    if (path === '/api/operator/notifications/read-all' && request.method === 'POST') {
      rows(await db.from('op_notifications')
        .update({ status: 'read', readAt: now() })
        .eq('operatorId', operator.id).eq('status', 'ready').select('id'));
      return json({ ok: true });
    }

    // ---------- audit ----------
    if (path === '/api/operator/audit' && request.method === 'GET') {
      if (ROLE_RANK[auth.role] < ROLE_RANK.manager) fail('forbidden', 403);
      const entries = rows(await db.from('op_audit')
        .select('*').eq('operatorId', operator.id)
        .order('createdAt', { ascending: false }).limit(60)) || [];
      return json({ ok: true, entries });
    }

    // ---------- clients ----------
    if (path === '/api/operator/clients' && request.method === 'GET') {
      const search = (new URL(request.url).searchParams.get('q') || '').trim().toLowerCase();
      const clients = rows(await db.from('op_clients')
        .select('*').eq('operatorId', operator.id)
        .order('updatedAt', { ascending: false }).limit(500)) || [];
      const filtered = clients.filter((client) => {
        if (client.archived === true) return false;
        if (!search) return true;
        return [client.name, client.email, client.phone, client.country]
          .filter(Boolean).some((value) => String(value).toLowerCase().includes(search));
      });
      return json({ ok: true, clients: filtered });
    }
    if (path === '/api/operator/clients' && request.method === 'POST') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const body = await input(request);
      const name = text(body?.name, 1, 160);
      const email = optionalEmail(body?.email);
      const phone = phoneOf(body?.phone);
      if (!name || email === null || phone === null) fail('invalid_input', 400);
      const stamp = now();
      const inserted = rows(await db.from('op_clients').insert({
        id: crypto.randomUUID(),
        operatorId: operator.id,
        name,
        email,
        phone,
        country: optionalText(body?.country, 120) || '',
        notes: optionalText(body?.notes, 2000) || '',
        archived: false,
        createdBy: identity.uid,
        createdAt: stamp,
        updatedAt: stamp,
      }).select('*'));
      await audit(operator.id, identity, 'client.create', 'client', inserted?.[0]?.id, { name });
      return json({ ok: true, client: inserted?.[0] || null }, { status: 201 });
    }
    const clientMatch = path.match(/^\/api\/operator\/clients\/([0-9a-f-]{36})$/);
    if (clientMatch && request.method === 'PATCH') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const existing = await findClient(operator.id, clientMatch[1]);
      if (!existing) fail('not_found', 404);
      const body = await input(request);
      const patch = { updatedAt: now() };
      if (has(body, 'name')) patch.name = text(body.name, 1, 160) || fail('invalid_input', 400);
      if (has(body, 'email')) {
        const email = optionalEmail(body.email);
        if (email === null) fail('invalid_input', 400);
        patch.email = email;
      }
      if (has(body, 'phone')) {
        const phone = phoneOf(body.phone);
        if (phone === null) fail('invalid_input', 400);
        patch.phone = phone;
      }
      if (has(body, 'country')) patch.country = optionalText(body.country, 120);
      if (has(body, 'notes')) patch.notes = optionalText(body.notes, 2000);
      if (has(body, 'archived')) patch.archived = body.archived === true;
      if (Object.values(patch).some((value) => value === null)) fail('invalid_input', 400);
      const updated = rows(await db.from('op_clients')
        .update(patch).eq('id', clientMatch[1]).eq('operatorId', operator.id).select('*'));
      await audit(operator.id, identity, 'client.update', 'client', clientMatch[1], null);
      return json({ ok: true, client: updated?.[0] || null });
    }

    // ---------- library ----------
    if (path === '/api/operator/library' && request.method === 'GET') {
      const search = (new URL(request.url).searchParams.get('q') || '').trim().toLowerCase();
      const kind = (new URL(request.url).searchParams.get('kind') || '').trim();
      const [ownRows, marketRows] = await Promise.all([
        db.from('op_library').select('*').eq('operatorId', operator.id).order('updatedAt', { ascending: false }).limit(500),
        db.from('op_library').select('*').eq('visibility', 'marketplace').eq('active', true).limit(500),
      ]);
      const own = rows(ownRows) || [];
      const market = (rows(marketRows) || []).filter((item) => item.operatorId !== operator.id);
      const filter = (items) => items.filter((item) => {
        if (kind && item.kind !== kind) return false;
        if (!search) return true;
        return [item.name, item.location, item.category, item.supplier]
          .filter(Boolean).some((value) => String(value).toLowerCase().includes(search));
      });
      return json({ ok: true, items: filter(own), marketplace: filter(market) });
    }
    if (path === '/api/operator/library' && request.method === 'POST') {
      if (!auth.permissions.manageLibrary) fail('forbidden', 403);
      const body = await input(request);
      const kind = statusOf(body?.kind, LIBRARY_KINDS, null);
      const name = text(body?.name, 1, 160);
      const price = body?.price === undefined || body?.price === '' ? 0 : moneyOf(body.price);
      const currency = currencyOf(body?.currency || operator.settings?.currency || 'USD');
      if (!kind || !name || price === null || !currency) fail('invalid_input', 400);
      const stamp = now();
      const inserted = rows(await db.from('op_library').insert({
        id: crypto.randomUUID(),
        operatorId: operator.id,
        kind,
        name,
        category: optionalText(body?.category, 80) || '',
        description: optionalText(body?.description, 4000) || '',
        location: optionalText(body?.location, 200) || '',
        country: optionalText(body?.country, 120) || operator.settings?.defaultCountry || 'Tanzania',
        region: optionalText(body?.region, 120) || '',
        images: imagesOf(body?.images),
        durationMin: integerOf(body?.durationMin, 0, 20000) ?? 0,
        price,
        currency,
        supplier: optionalText(body?.supplier, 160) || '',
        included: stringsOf(body?.included, 30, 240),
        notes: optionalText(body?.notes, 2000) || '',
        availability: optionalText(body?.availability, 500) || '',
        latitude: body?.latitude === '' || body?.latitude === undefined ? null : round2(clampNumber(body.latitude, -90, 90)),
        longitude: body?.longitude === '' || body?.longitude === undefined ? null : round2(clampNumber(body.longitude, -180, 180)),
        active: body?.active !== false,
        visibility: body?.visibility === 'marketplace' ? 'marketplace' : 'private',
        sourceItemId: null,
        createdBy: identity.uid,
        createdAt: stamp,
        updatedAt: stamp,
      }).select('*'));
      await audit(operator.id, identity, 'library.create', 'library', inserted?.[0]?.id, { kind, name });
      return json({ ok: true, item: inserted?.[0] || null }, { status: 201 });
    }
    const libraryMatch = path.match(/^\/api\/operator\/library\/([0-9a-f-]{36})$/);
    if (libraryMatch && request.method === 'PATCH') {
      if (!auth.permissions.manageLibrary) fail('forbidden', 403);
      const found = rows(await db.from('op_library')
        .select('*').eq('id', libraryMatch[1]).eq('operatorId', operator.id).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const body = await input(request);
      const patch = { updatedAt: now() };
      if (has(body, 'kind')) patch.kind = statusOf(body.kind, LIBRARY_KINDS, null) || fail('invalid_input', 400);
      if (has(body, 'name')) patch.name = text(body.name, 1, 160) || fail('invalid_input', 400);
      if (has(body, 'category')) patch.category = optionalText(body.category, 80);
      if (has(body, 'description')) patch.description = optionalText(body.description, 4000);
      if (has(body, 'location')) patch.location = optionalText(body.location, 200);
      if (has(body, 'country')) patch.country = optionalText(body.country, 120);
      if (has(body, 'region')) patch.region = optionalText(body.region, 120);
      if (has(body, 'images')) patch.images = imagesOf(body.images);
      if (has(body, 'durationMin')) patch.durationMin = integerOf(body.durationMin, 0, 20000) ?? fail('invalid_input', 400);
      if (has(body, 'price')) patch.price = moneyOf(body.price) ?? fail('invalid_input', 400);
      if (has(body, 'currency')) patch.currency = currencyOf(body.currency) || fail('invalid_input', 400);
      if (has(body, 'supplier')) patch.supplier = optionalText(body.supplier, 160);
      if (has(body, 'included')) patch.included = stringsOf(body.included, 30, 240);
      if (has(body, 'notes')) patch.notes = optionalText(body.notes, 2000);
      if (has(body, 'availability')) patch.availability = optionalText(body.availability, 500);
      if (has(body, 'latitude')) patch.latitude = body.latitude === '' || body.latitude === null ? null : round2(clampNumber(body.latitude, -90, 90));
      if (has(body, 'longitude')) patch.longitude = body.longitude === '' || body.longitude === null ? null : round2(clampNumber(body.longitude, -180, 180));
      if (has(body, 'active')) patch.active = body.active !== false;
      if (has(body, 'visibility')) patch.visibility = body.visibility === 'marketplace' ? 'marketplace' : 'private';
      if (Object.values(patch).some((value) => value === null)) fail('invalid_input', 400);
      const updated = rows(await db.from('op_library')
        .update(patch).eq('id', libraryMatch[1]).eq('operatorId', operator.id).select('*'));
      await audit(operator.id, identity, 'library.update', 'library', libraryMatch[1], null);
      return json({ ok: true, item: updated?.[0] || null });
    }
    if (libraryMatch && request.method === 'DELETE') {
      if (!auth.permissions.delete) fail('forbidden', 403);
      const found = rows(await db.from('op_library')
        .select('id').eq('id', libraryMatch[1]).eq('operatorId', operator.id).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      rows(await db.from('op_library')
        .update({ active: false, updatedAt: now() })
        .eq('id', libraryMatch[1]).eq('operatorId', operator.id).select('id'));
      await audit(operator.id, identity, 'library.archive', 'library', libraryMatch[1], null);
      return json({ ok: true });
    }
    const copyMatch = path.match(/^\/api\/operator\/library\/([0-9a-f-]{36})\/copy$/);
    if (copyMatch && request.method === 'POST') {
      if (!auth.permissions.manageLibrary) fail('forbidden', 403);
      const found = rows(await db.from('op_library').select('*').eq('id', copyMatch[1]).limit(1)) || [];
      const item = found[0];
      if (!item || (!(item.operatorId === operator.id) && !(item.visibility === 'marketplace' && item.active))) fail('not_found', 404);
      const stamp = now();
      const inserted = rows(await db.from('op_library').insert({
        ...item,
        id: crypto.randomUUID(),
        operatorId: operator.id,
        visibility: 'private',
        active: true,
        sourceItemId: item.id,
        createdBy: identity.uid,
        createdAt: stamp,
        updatedAt: stamp,
      }).select('*'));
      await audit(operator.id, identity, 'library.copy', 'library', inserted?.[0]?.id, { source: item.id });
      return json({ ok: true, item: inserted?.[0] || null }, { status: 201 });
    }

    // ---------- templates ----------
    if (path === '/api/operator/templates' && request.method === 'GET') {
      const [ownRows, marketRows] = await Promise.all([
        db.from('op_templates').select('*').eq('operatorId', operator.id).order('updatedAt', { ascending: false }).limit(300),
        db.from('op_templates').select('*').eq('visibility', 'marketplace').eq('active', true).limit(300),
      ]);
      const own = rows(ownRows) || [];
      const market = (rows(marketRows) || []).filter((item) => item.operatorId !== operator.id);
      return json({ ok: true, templates: own, marketplace: market });
    }
    if (path === '/api/operator/templates' && request.method === 'POST') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const body = await input(request);
      const name = text(body?.name, 2, 160);
      if (!name) fail('invalid_input', 400);
      const stamp = now();
      const inserted = rows(await db.from('op_templates').insert({
        id: crypto.randomUUID(),
        operatorId: operator.id,
        name,
        description: optionalText(body?.description, 2000) || '',
        durationDays: 1,
        travelStyle: 'custom',
        currency: operator.settings?.currency || 'USD',
        days: [],
        costs: [],
        pricing: normalizeQuoteSettings(operator.settings?.pricing),
        inclusions: sanitizeInclusions({}),
        policies: sanitizePolicies({}),
        highlights: [],
        heroImage: '',
        visibility: 'private',
        active: true,
        sourceItineraryId: null,
        createdBy: identity.uid,
        createdAt: stamp,
        updatedAt: stamp,
      }).select('*'));
      await audit(operator.id, identity, 'template.create', 'template', inserted?.[0]?.id, { name });
      return json({ ok: true, template: inserted?.[0] || null }, { status: 201 });
    }
    const templateMatch = path.match(/^\/api\/operator\/templates\/([0-9a-f-]{36})$/);
    if (templateMatch && request.method === 'GET') {
      const found = rows(await db.from('op_templates').select('*').eq('id', templateMatch[1]).limit(1)) || [];
      const template = found[0];
      if (!template || (!(template.operatorId === operator.id) && !(template.visibility === 'marketplace' && template.active))) {
        fail('not_found', 404);
      }
      return json({ ok: true, template, owned: template.operatorId === operator.id });
    }
    if (templateMatch && request.method === 'PATCH') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const found = rows(await db.from('op_templates')
        .select('*').eq('id', templateMatch[1]).eq('operatorId', operator.id).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const body = await input(request);
      const patch = { updatedAt: now() };
      if (has(body, 'name')) patch.name = text(body.name, 2, 160) || fail('invalid_input', 400);
      if (has(body, 'description')) patch.description = optionalText(body.description, 2000);
      if (has(body, 'travelStyle')) patch.travelStyle = statusOf(body.travelStyle, TRAVEL_STYLES, 'custom');
      if (has(body, 'currency')) patch.currency = currencyOf(body.currency) || fail('invalid_input', 400);
      if (has(body, 'highlights')) patch.highlights = stringsOf(body.highlights, 12, 200);
      if (has(body, 'heroImage')) patch.heroImage = imageOf(body.heroImage) ?? fail('invalid_input', 400);
      if (has(body, 'visibility')) patch.visibility = body.visibility === 'marketplace' ? 'marketplace' : 'private';
      if (has(body, 'active')) patch.active = body.active !== false;
      if (has(body, 'inclusions')) patch.inclusions = sanitizeInclusions(body.inclusions);
      if (has(body, 'policies')) patch.policies = sanitizePolicies(body.policies);
      if (has(body, 'pricing')) patch.pricing = sanitizePricing(body.pricing, identity);
      if (has(body, 'costs')) patch.costs = sanitizeCosts(body.costs);
      if (has(body, 'days')) {
        const rawDays = Array.isArray(body.days) ? body.days.slice(0, 60) : [];
        const startDate = dateOf(found[0].startDate) || '';
        patch.days = rawDays.map((day, index) => {
          const sanitized = sanitizeDay(day, index, startDate, false);
          return { ...dayModels([sanitized])[0], date: '' };
        });
        patch.durationDays = Math.max(1, patch.days.length);
      }
      if (Object.values(patch).some((value) => value === null)) fail('invalid_input', 400);
      const updated = rows(await db.from('op_templates')
        .update(patch).eq('id', templateMatch[1]).eq('operatorId', operator.id).select('*'));
      await audit(operator.id, identity, 'template.update', 'template', templateMatch[1], null);
      return json({ ok: true, template: updated?.[0] || null });
    }
    if (templateMatch && request.method === 'DELETE') {
      if (!auth.permissions.delete) fail('forbidden', 403);
      rows(await db.from('op_templates')
        .update({ active: false, updatedAt: now() })
        .eq('id', templateMatch[1]).eq('operatorId', operator.id).select('id'));
      await audit(operator.id, identity, 'template.archive', 'template', templateMatch[1], null);
      return json({ ok: true });
    }
    const templateCopyMatch = path.match(/^\/api\/operator\/templates\/([0-9a-f-]{36})\/copy$/);
    if (templateCopyMatch && request.method === 'POST') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const found = rows(await db.from('op_templates').select('*').eq('id', templateCopyMatch[1]).limit(1)) || [];
      const template = found[0];
      if (!template || (!(template.operatorId === operator.id) && !(template.visibility === 'marketplace' && template.active))) {
        fail('not_found', 404);
      }
      const stamp = now();
      const inserted = rows(await db.from('op_templates').insert({
        ...template,
        id: crypto.randomUUID(),
        operatorId: operator.id,
        name: `${template.name} (copy)`,
        visibility: 'private',
        active: true,
        sourceItineraryId: template.sourceItineraryId || null,
        createdBy: identity.uid,
        createdAt: stamp,
        updatedAt: stamp,
      }).select('*'));
      return json({ ok: true, template: inserted?.[0] || null }, { status: 201 });
    }
    const templateUseMatch = path.match(/^\/api\/operator\/templates\/([0-9a-f-]{36})\/create-itinerary$/);
    if (templateUseMatch && request.method === 'POST') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const found = rows(await db.from('op_templates').select('*').eq('id', templateUseMatch[1]).limit(1)) || [];
      const template = found[0];
      if (!template || (!(template.operatorId === operator.id) && !(template.visibility === 'marketplace' && template.active))) {
        fail('not_found', 404);
      }
      const body = await input(request);
      const startDate = dateOf(body?.startDate);
      if (!startDate) fail('invalid_input', 400);
      const lengthDays = Math.max(1, Number(template.durationDays) || (template.days?.length || 1));
      const endDate = dateOf(body?.endDate) || dayDate(startDate, lengthDays - 1);
      const clientId = body?.clientId ? uuidOf(body.clientId) : null;
      if (body?.clientId && !clientId) fail('invalid_input', 400);
      if (clientId && !(await findClient(operator.id, clientId))) fail('not_found', 404);
      const templateDays = Array.isArray(template.days) ? template.days : [];
      const days = Array.from({ length: lengthDays }, (_, index) => {
        const source = objectOf(templateDays[index]);
        const sanitized = sanitizeDay(source, index, startDate, true);
        sanitized.activities = sanitized.activities.map((activity) => ({ ...activity, id: crypto.randomUUID() }));
        sanitized.optionalActivities = sanitized.optionalActivities.map((activity) => ({ ...activity, id: crypto.randomUUID() }));
        return sanitized;
      });
      const costs = sanitizeCosts(template.costs).map((cost) => ({ ...cost, id: crypto.randomUUID() }));
      const reference = await uniqueReference(operator.id, operatorPrefix(operator));
      const { record, quote, warnings } = buildItinerary({
        raw: {
          title: body?.title || `${template.name} - ${dayDate(startDate, 0)}`,
          clientName: body?.clientName || '',
          clientEmail: body?.clientEmail || '',
          clientPhone: body?.clientPhone || '',
          adults: body?.adults ?? 2,
          children: body?.children ?? 0,
          childrenAges: body?.childrenAges || [],
          startDate,
          endDate,
          country: operator.settings?.defaultCountry || 'Tanzania',
          travelStyle: template.travelStyle,
          currency: template.currency || operator.settings?.currency || 'USD',
          highlights: template.highlights || [],
          heroImage: template.heroImage || '',
          days: days.map(({ id, ...day }) => day),
          costs: costs.map((cost) => ({ ...cost, id: undefined })),
          pricing: template.pricing,
          inclusions: template.inclusions,
          policies: template.policies,
          autoDates: true,
        },
        existing: null,
        identity,
        operator,
        clientId,
        reference,
      });
      rows(await db.from('op_itineraries').insert(record).select('id'));
      await audit(operator.id, identity, 'itinerary.from_template', 'itinerary', record.id, { templateId: template.id });
      return json({ ok: true, itinerary: record, quote, warnings }, { status: 201 });
    }

    // ---------- itineraries ----------
    if (path === '/api/operator/itineraries' && request.method === 'GET') {
      const params = new URL(request.url).searchParams;
      const search = (params.get('q') || '').trim().toLowerCase();
      const statusFilter = (params.get('status') || '').split(',').filter((status) => ITINERARY_STATUSES.includes(status));
      const destination = (params.get('destination') || '').trim().toLowerCase();
      const from = dateOf(params.get('from'));
      const to = dateOf(params.get('to'));
      const min = params.get('min') ? Number(params.get('min')) : null;
      const max = params.get('max') ? Number(params.get('max')) : null;
      const sort = params.get('sort') || 'updated_desc';
      const page = Math.max(1, integerOf(params.get('page'), 1, 10000) ?? 1);
      const limit = Math.min(50, Math.max(5, integerOf(params.get('limit'), 5, 50) ?? 12));
      const all = rows(await db.from('op_itineraries')
        .select('*').eq('operatorId', operator.id)
        .order('updatedAt', { ascending: false }).limit(1000)) || [];
      let filtered = all.filter((item) => item.archived !== true);
      if (search) {
        filtered = filtered.filter((item) => [
          item.title, item.reference, item.clientName, item.clientEmail,
          ...(Array.isArray(item.destinations) ? item.destinations : []),
          ...(Array.isArray(item.regions) ? item.regions : []),
        ].filter(Boolean).some((value) => String(value).toLowerCase().includes(search)));
      }
      if (statusFilter.length) filtered = filtered.filter((item) => statusFilter.includes(item.status));
      if (destination) {
        filtered = filtered.filter((item) => [
          ...(Array.isArray(item.destinations) ? item.destinations : []),
          item.country,
        ].filter(Boolean).some((value) => String(value).toLowerCase().includes(destination)));
      }
      if (from) filtered = filtered.filter((item) => item.endDate >= from);
      if (to) filtered = filtered.filter((item) => item.startDate <= to);
      if (Number.isFinite(min)) filtered = filtered.filter((item) => (item.quote?.clientTotal || 0) >= min);
      if (Number.isFinite(max)) filtered = filtered.filter((item) => (item.quote?.clientTotal || 0) <= max);
      const compare = {
        updated_desc: (a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)),
        updated_asc: (a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)),
        start_asc: (a, b) => String(a.startDate).localeCompare(String(b.startDate)),
        start_desc: (a, b) => String(b.startDate).localeCompare(String(a.startDate)),
        value_desc: (a, b) => (b.quote?.clientTotal || 0) - (a.quote?.clientTotal || 0),
        value_asc: (a, b) => (a.quote?.clientTotal || 0) - (b.quote?.clientTotal || 0),
        client_asc: (a, b) => String(a.clientName).localeCompare(String(b.clientName)),
      }[sort] || ((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      filtered = [...filtered].sort(compare);
      const pages = Math.max(1, Math.ceil(filtered.length / limit));
      const pageItems = filtered.slice((page - 1) * limit, page * limit);
      return json({
        ok: true,
        itineraries: pageItems.map(summaryOf),
        total: filtered.length,
        page,
        pages,
        limit,
      });
    }

    if (path === '/api/operator/itineraries' && request.method === 'POST') {
      if (!auth.permissions.write) fail('forbidden', 403);
      const body = await input(request);
      const clientId = body?.clientId ? uuidOf(body.clientId) : null;
      if (body?.clientId && !clientId) fail('invalid_input', 400);
      if (clientId && !(await findClient(operator.id, clientId))) fail('not_found', 404);
      const reference = await uniqueReference(operator.id, operatorPrefix(operator));
      const { record, quote, warnings } = buildItinerary({
        raw: {
          ...objectOf(body),
          title: body?.title || 'Untitled safari',
          startDate: body?.startDate || dayDate(now().slice(0, 10), 0),
          endDate: body?.endDate || dayDate(now().slice(0, 10), 2),
          adults: body?.adults ?? 2,
          children: body?.children ?? 0,
          currency: body?.currency || operator.settings?.currency || 'USD',
          country: body?.country || operator.settings?.defaultCountry || 'Tanzania',
          language: body?.language || operator.settings?.defaultLanguage || 'English',
          pricing: body?.pricing || operator.settings?.pricing,
          autoDates: true,
        },
        existing: null,
        identity,
        operator,
        clientId,
        reference,
      });
      rows(await db.from('op_itineraries').insert(record).select('id'));
      await audit(operator.id, identity, 'itinerary.create', 'itinerary', record.id, { reference });
      return json({ ok: true, itinerary: record, quote, warnings }, { status: 201 });
    }

    const itineraryMatch = path.match(/^\/api\/operator\/itineraries\/([0-9a-f-]{36})(.*)$/);
    if (itineraryMatch) {
      const itineraryId = itineraryMatch[1];
      const rest = itineraryMatch[2] || '';
      const itinerary = await findItinerary(operator.id, itineraryId);
      if (!itinerary) fail('not_found', 404);

      if (!rest && request.method === 'GET') {
        const [versionRows, linkRows, eventRows, bookingRows] = await Promise.all([
          db.from('proposal_versions').select('*').eq('itineraryId', itineraryId).eq('operatorId', operator.id)
            .order('createdAt', { ascending: false }).limit(100),
          db.from('proposal_links').select('*').eq('itineraryId', itineraryId).eq('operatorId', operator.id)
            .order('createdAt', { ascending: false }).limit(100),
          db.from('proposal_events').select('*').eq('itineraryId', itineraryId).eq('operatorId', operator.id)
            .order('createdAt', { ascending: false }).limit(100),
          db.from('op_bookings').select('*').eq('itineraryId', itineraryId).eq('operatorId', operator.id)
            .order('createdAt', { ascending: false }).limit(1),
        ]);
        const versions = (rows(versionRows) || []).map((version) => ({
          ...version,
          snapshot: undefined,
        }));
        const links = (rows(linkRows) || []).map((link) => ({ ...link, tokenHash: undefined, status: linkStatus(link) }));
        const events = (rows(eventRows) || []).map((event) => ({
          ...event,
          actorEmail: undefined,
          payload: undefined,
        }));
        return json({
          ok: true,
          itinerary,
          quote: itinerary.quote || quoteFor(itinerary),
          versions,
          links,
          events,
          booking: (rows(bookingRows) || [])[0] || null,
        });
      }

      if (!rest && request.method === 'PATCH') {
        if (!auth.permissions.write) fail('forbidden', 403);
        const body = await input(request);
        const clientId = has(body, 'clientId') ? (body.clientId ? uuidOf(body.clientId) : null) : (itinerary.clientId || null);
        if (has(body, 'clientId') && body.clientId && !clientId) fail('invalid_input', 400);
        if (clientId && !(await findClient(operator.id, clientId))) fail('not_found', 404);
        const { record, quote, warnings } = buildItinerary({
          raw: body,
          existing: itinerary,
          identity,
          operator,
          clientId,
          reference: itinerary.reference,
        });
        const updated = rows(await db.from('op_itineraries')
          .update(record).eq('id', itineraryId).eq('operatorId', operator.id).select('*'));
        if (!updated?.length) fail('not_found', 404);
        await audit(operator.id, identity, 'itinerary.update', 'itinerary', itineraryId, { revision: record.revision });
        return json({ ok: true, itinerary: updated[0], quote, warnings });
      }

      if (!rest && request.method === 'DELETE') {
        if (!auth.permissions.delete) fail('forbidden', 403);
        rows(await db.from('op_itineraries')
          .update({ archived: true, updatedAt: now() })
          .eq('id', itineraryId).eq('operatorId', operator.id).select('id'));
        await audit(operator.id, identity, 'itinerary.archive', 'itinerary', itineraryId, null);
        return json({ ok: true });
      }

      if (rest === '/duplicate' && request.method === 'POST') {
        if (!auth.permissions.write) fail('forbidden', 403);
        const copy = JSON.parse(JSON.stringify(itinerary));
        copy.id = crypto.randomUUID();
        copy.reference = await uniqueReference(operator.id, operatorPrefix(operator));
        copy.title = `${itinerary.title} (copy)`;
        copy.status = 'draft';
        copy.archived = false;
        copy.issuedVersion = null;
        copy.lastIssuedAt = null;
        copy.acceptedAt = null;
        copy.bookingId = null;
        copy.createdAt = now();
        copy.updatedAt = now();
        copy.createdBy = identity.uid;
        copy.updatedBy = identity.uid;
        copy.revision = 1;
        copy.days = (itinerary.days || []).map((day) => ({
          ...day,
          id: crypto.randomUUID(),
          activities: (day.activities || []).map((activity) => ({ ...activity, id: crypto.randomUUID() })),
          optionalActivities: (day.optionalActivities || []).map((activity) => ({ ...activity, id: crypto.randomUUID() })),
        }));
        copy.costs = (itinerary.costs || []).map((cost) => ({ ...cost, id: crypto.randomUUID() }));
        copy.optionalActivities = (itinerary.optionalActivities || []).map((item) => ({ ...item, id: crypto.randomUUID() }));
        copy.pricing = itinerary.pricing;
        copy.quote = quoteFor(copy);
        copy.summary = {
          clientTotal: copy.quote.clientTotal,
          costTotal: copy.quote.costSubtotal,
          marginBp: copy.quote.marginBp,
          deposit: copy.quote.depositAmount,
          balance: copy.quote.balanceDue,
          currency: copy.quote.currency,
        };
        copy.quoteUpdatedAt = now();
        rows(await db.from('op_itineraries').insert(copy).select('id'));
        await audit(operator.id, identity, 'itinerary.duplicate', 'itinerary', copy.id, { source: itineraryId });
        return json({ ok: true, itinerary: copy, quote: copy.quote, warnings: [] }, { status: 201 });
      }

      if (rest === '/save-template' && request.method === 'POST') {
        if (!auth.permissions.write) fail('forbidden', 403);
        const body = await input(request);
        const name = text(body?.name, 2, 160);
        if (!name) fail('invalid_input', 400);
        const stamp = now();
        const days = (itinerary.days || []).map((day, index) => {
          const { date, ...rest } = day;
          return {
            ...rest,
            id: crypto.randomUUID(),
            date: '',
            activities: (day.activities || []).map((activity) => ({ ...activity, id: crypto.randomUUID() })),
            optionalActivities: (day.optionalActivities || []).map((activity) => ({ ...activity, id: crypto.randomUUID() })),
          };
        });
        const inserted = rows(await db.from('op_templates').insert({
          id: crypto.randomUUID(),
          operatorId: operator.id,
          name,
          description: optionalText(body?.description, 2000) || '',
          durationDays: days.length,
          travelStyle: itinerary.travelStyle,
          currency: itinerary.currency,
          days,
          costs: (itinerary.costs || []).map((cost) => ({ ...cost, id: crypto.randomUUID() })),
          pricing: itinerary.pricing,
          inclusions: itinerary.inclusions,
          policies: itinerary.policies,
          highlights: itinerary.highlights || [],
          heroImage: itinerary.heroImage || '',
          visibility: body?.visibility === 'marketplace' ? 'marketplace' : 'private',
          active: true,
          sourceItineraryId: itinerary.id,
          createdBy: identity.uid,
          createdAt: stamp,
          updatedAt: stamp,
        }).select('*'));
        await audit(operator.id, identity, 'template.from_itinerary', 'template', inserted?.[0]?.id, { itineraryId });
        return json({ ok: true, template: inserted?.[0] || null }, { status: 201 });
      }

      if (rest === '/issue' && request.method === 'POST') {
        if (!auth.permissions.issue) fail('forbidden', 403);
        const body = await input(request);
        const quote = quoteFor(itinerary);
        const issues = issueReadiness(itinerary, quote);
        if (issues.length) return json({ ok: false, error: 'not_ready', issues }, { status: 409 });
        const validDays = integerOf(body?.validDays, 1, 365)
          ?? Number(operator.settings?.proposalValidDays)
          ?? 14;
        const expiresAt = new Date(Date.now() + validDays * 86400000).toISOString();
        const existingVersions = rows(await db.from('proposal_versions')
          .select('id,version,status').eq('itineraryId', itineraryId).eq('operatorId', operator.id).limit(300)) || [];
        const nextVersion = existingVersions.reduce((max, row) => Math.max(max, row.version || 0), 0) + 1;
        const snapshot = buildPublicSnapshot({
          itinerary,
          quote,
          version: nextVersion,
          operator,
          expiresAt,
          requiresTravelerInfo: itinerary.requiresTravelerInfo === true || operator.settings?.requestTravelerInfo === true,
          paymentSettings: {
            depositDueDays: operator.settings?.depositDueDays ?? 7,
            balanceDueDaysBeforeStart: operator.settings?.balanceDueDaysBeforeStart ?? 30,
          },
          issuedAt: now(),
        });
        const versionId = crypto.randomUUID();
        const versionRecord = {
          id: versionId,
          operatorId: operator.id,
          itineraryId,
          version: nextVersion,
          status: 'issued',
          snapshot,
          totals: {
            currency: quote.currency,
            total: quote.clientTotal,
            perPerson: quote.sellingPerTraveler,
            deposit: quote.depositAmount,
            balance: quote.balanceDue,
          },
          internal: {
            costSubtotal: quote.costSubtotal,
            grossProfit: quote.grossProfit,
            marginBp: quote.marginBp,
            costs: quote.costs,
            settings: quote.settings,
          },
          validUntil: expiresAt,
          notes: optionalText(body?.message, 2000) || '',
          createdAt: now(),
          createdBy: identity.email,
          acceptedAt: null,
          acceptedBy: null,
          declinedAt: null,
          declinedBy: null,
        };
        rows(await db.from('proposal_versions').insert(versionRecord).select('id'));
        for (const old of existingVersions) {
          if (old.status === 'issued') {
            rows(await db.from('proposal_versions')
              .update({ status: 'superseded' })
              .eq('id', old.id).eq('operatorId', operator.id).select('id'));
          }
        }
        const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = await sha256(token);
        const linkId = crypto.randomUUID();
        rows(await db.from('proposal_links').insert({
          id: linkId,
          operatorId: operator.id,
          itineraryId,
          versionId,
          tokenHash,
          tokenHint: token.slice(0, 6),
          expiresAt,
          revokedAt: null,
          requiresTravelerInfo: snapshot.requiresTravelerInfo,
          viewCount: 0,
          lastViewedAt: null,
          createdAt: now(),
          createdBy: identity.uid,
        }).select('id'));
        rows(await db.from('op_itineraries').update({
          status: 'issued',
          issuedVersion: nextVersion,
          lastIssuedAt: now(),
          updatedAt: now(),
          updatedBy: identity.uid,
          revision: (itinerary.revision || 0) + 1,
        }).eq('id', itineraryId).eq('operatorId', operator.id).select('id'));
        await audit(operator.id, identity, 'proposal.issue', 'itinerary', itineraryId, { version: nextVersion, validDays });
        await notify(operator.id, {
          kind: 'proposal_issued',
          title: `Proposal v${nextVersion} issued`,
          body: `${itinerary.reference} for ${itinerary.clientName || 'the client'} was issued and expires ${expiresAt.slice(0, 10)}.`,
          dedupeKey: `issued:${versionId}`,
          referenceType: 'itinerary',
          referenceId: itineraryId,
        });
        return json({
          ok: true,
          version: { ...versionRecord, snapshot: undefined, internal: undefined },
          link: { id: linkId, url: `/proposal/${token}`, expiresAt, tokenHint: token.slice(0, 6) },
          token,
        }, { status: 201 });
      }

      if (rest === '/proposals' && request.method === 'GET') {
        const versions = rows(await db.from('proposal_versions')
          .select('*').eq('itineraryId', itineraryId).eq('operatorId', operator.id)
          .order('createdAt', { ascending: false }).limit(100)) || [];
        return json({ ok: true, versions: versions.map((version) => ({ ...version, snapshot: undefined })) });
      }

      const versionMatch = rest.match(/^\/proposals\/([0-9a-f-]{36})$/);
      if (versionMatch && request.method === 'GET') {
        const versions = rows(await db.from('proposal_versions')
          .select('*').eq('id', versionMatch[1]).eq('operatorId', operator.id).eq('itineraryId', itineraryId).limit(1)) || [];
        if (!versions.length) fail('not_found', 404);
        const links = rows(await db.from('proposal_links')
          .select('*').eq('versionId', versionMatch[1]).eq('operatorId', operator.id)
          .order('createdAt', { ascending: false }).limit(50)) || [];
        const events = rows(await db.from('proposal_events')
          .select('*').eq('versionId', versionMatch[1]).eq('operatorId', operator.id)
          .order('createdAt', { ascending: false }).limit(100)) || [];
        return json({
          ok: true,
          version: versions[0],
          links: links.map((link) => ({ ...link, tokenHash: undefined, status: linkStatus(link) })),
          events,
        });
      }

      const linkMatch = rest.match(/^\/proposals\/([0-9a-f-]{36})\/link$/);
      if (linkMatch && request.method === 'POST') {
        if (!auth.permissions.issue) fail('forbidden', 403);
        const versions = rows(await db.from('proposal_versions')
          .select('id,validUntil').eq('id', linkMatch[1]).eq('operatorId', operator.id).eq('itineraryId', itineraryId).limit(1)) || [];
        if (!versions.length) fail('not_found', 404);
        const body = await input(request, 4096).catch(() => ({}));
        const validDays = integerOf(body?.validDays, 1, 365) ?? 14;
        const expiresAt = new Date(Date.now() + validDays * 86400000).toISOString();
        const oldLinks = rows(await db.from('proposal_links')
          .select('id').eq('versionId', linkMatch[1]).eq('operatorId', operator.id).limit(50)) || [];
        for (const link of oldLinks) {
          rows(await db.from('proposal_links')
            .update({ revokedAt: now() }).eq('id', link.id).eq('operatorId', operator.id).select('id'));
        }
        const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = await sha256(token);
        const linkId = crypto.randomUUID();
        const version = versions[0];
        const versionFull = rows(await db.from('proposal_versions').select('snapshot').eq('id', version.id).eq('operatorId', operator.id).limit(1)) || [];
        const requiresTravelerInfo = versionFull[0]?.snapshot?.requiresTravelerInfo === true;
        rows(await db.from('proposal_links').insert({
          id: linkId,
          operatorId: operator.id,
          itineraryId,
          versionId: version.id,
          tokenHash,
          tokenHint: token.slice(0, 6),
          expiresAt,
          revokedAt: null,
          requiresTravelerInfo,
          viewCount: 0,
          lastViewedAt: null,
          createdAt: now(),
          createdBy: identity.uid,
        }).select('id'));
        await audit(operator.id, identity, 'proposal.reissue_link', 'version', version.id, { linkId });
        return json({ ok: true, link: { id: linkId, url: `/proposal/${token}`, expiresAt, tokenHint: token.slice(0, 6) }, token }, { status: 201 });
      }

      if (rest === '/documents' && request.method === 'POST') {
        if (!auth.permissions.write) fail('forbidden', 403);
        const body = await input(request);
        const kind = statusOf(body?.kind, DOCUMENT_KINDS, null);
        if (!kind) fail('invalid_input', 400);
        const versionId = body?.versionId ? uuidOf(body.versionId) : null;
        const inserted = rows(await db.from('op_documents').insert({
          id: crypto.randomUUID(),
          operatorId: operator.id,
          itineraryId,
          versionId,
          kind,
          format: 'pdf',
          mode: body?.mode === 'compact' ? 'compact' : 'detailed',
          createdBy: identity.uid,
          createdAt: now(),
        }).select('id'));
        return json({ ok: true, document: inserted?.[0] || null }, { status: 201 });
      }
    }

    const linkRevokeMatch = path.match(/^\/api\/operator\/links\/([0-9a-f-]{36})\/revoke$/);
    if (linkRevokeMatch && request.method === 'POST') {
      if (!auth.permissions.issue) fail('forbidden', 403);
      const updated = rows(await db.from('proposal_links')
        .update({ revokedAt: now() })
        .eq('id', linkRevokeMatch[1]).eq('operatorId', operator.id).select('id,itineraryId'));
      if (!updated?.length) fail('not_found', 404);
      await audit(operator.id, identity, 'proposal.revoke', 'link', linkRevokeMatch[1], null);
      return json({ ok: true });
    }

    // ---------- bookings ----------
    if (path === '/api/operator/bookings' && request.method === 'GET') {
      const statusFilter = (new URL(request.url).searchParams.get('status') || '')
        .split(',').filter((status) => BOOKING_STATUSES.includes(status));
      const [bookingRows, itineraryRows] = await Promise.all([
        db.from('op_bookings').select('*').eq('operatorId', operator.id)
          .order('createdAt', { ascending: false }).limit(500),
        db.from('op_itineraries').select('id,reference,title,startDate,endDate,daysCount,currency,destinations,heroImage')
          .eq('operatorId', operator.id).limit(1000),
      ]);
      const itineraryMap = new Map((rows(itineraryRows) || []).map((item) => [item.id, item]));
      const bookings = (rows(bookingRows) || [])
        .filter((booking) => !statusFilter.length || statusFilter.includes(booking.status))
        .map((booking) => ({ ...booking, itinerary: itineraryMap.get(booking.itineraryId) || null }));
      return json({ ok: true, bookings });
    }

    const bookingMatch = path.match(/^\/api\/operator\/bookings\/([0-9a-f-]{36})(.*)$/);
    if (bookingMatch) {
      const booking = await findBooking(operator.id, bookingMatch[1]);
      if (!booking) fail('not_found', 404);
      const rest = bookingMatch[2] || '';
      if (!rest && request.method === 'GET') {
        const [payments, itineraries] = await Promise.all([
          db.from('op_payments').select('*').eq('bookingId', booking.id).eq('operatorId', operator.id)
            .order('createdAt', { ascending: false }).limit(200),
          db.from('op_itineraries').select('*').eq('id', booking.itineraryId).eq('operatorId', operator.id).limit(1),
        ]);
        return json({
          ok: true,
          booking,
          payments: rows(payments) || [],
          itinerary: (rows(itineraries) || [])[0] || null,
        });
      }
      if (!rest && request.method === 'PATCH') {
        if (!auth.permissions.manageMoney) fail('forbidden', 403);
        const body = await input(request);
        const target = statusOf(body?.status, BOOKING_STATUSES, null);
        if (!target) fail('invalid_input', 400);
        if (!bookingTransitionAllowed(booking.status, target)) fail('invalid_transition', 409);
        if (target === 'confirmed' && operator.settings?.requireDepositToConfirm !== false
          && Number(booking.paidTotal || 0) < Number(booking.deposit || 0)) {
          fail('deposit_required', 409);
        }
        const patch = { status: target, updatedAt: now() };
        const history = Array.isArray(booking.history) ? booking.history.slice(-38) : [];
        history.push({ status: target, at: now(), by: identity.email, note: optionalText(body?.note, 500) || '' });
        patch.history = history;
        if (target === 'confirmed') patch.confirmedAt = now();
        if (target === 'completed') patch.completedAt = now();
        if (target === 'cancelled') {
          const reason = text(body?.reason, 2, 500);
          if (!reason) fail('cancel_reason_required', 400);
          patch.cancelledAt = now();
          patch.cancelReason = reason;
        }
        rows(await db.from('op_bookings')
          .update(patch).eq('id', booking.id).eq('operatorId', operator.id).select('id'));
        const itineraryStatus = target === 'confirmed' ? 'confirmed'
          : target === 'completed' ? 'completed'
            : target === 'cancelled' ? 'cancelled' : 'accepted';
        rows(await db.from('op_itineraries')
          .update({ status: itineraryStatus, updatedAt: now() })
          .eq('id', booking.itineraryId).eq('operatorId', operator.id).select('id'));
        await audit(operator.id, identity, 'booking.status', 'booking', booking.id, { from: booking.status, to: target });
        await notify(operator.id, {
          kind: `booking_${target}`,
          title: `Booking ${target}`,
          body: `${booking.reference || booking.clientName || 'Booking'} is now ${target}.`,
          dedupeKey: `booking:${booking.id}:${target}:${now()}`,
          referenceType: 'booking',
          referenceId: booking.id,
        });
        return json({ ok: true, booking: { ...booking, ...patch } });
      }
      if (rest === '/payments' && request.method === 'POST') {
        if (!auth.permissions.manageMoney) fail('forbidden', 403);
        const body = await input(request);
        const amount = moneyOf(body?.amount);
        const method = statusOf(body?.method, BOOKING_METHODS, null);
        if (!amount || amount <= 0 || !method) fail('invalid_input', 400);
        if (amount > round2(Number(booking.balance) + 0.01)) fail('payment_exceeds_balance', 409);
        const stamp = now();
        const payment = {
          id: crypto.randomUUID(),
          operatorId: operator.id,
          bookingId: booking.id,
          amount,
          currency: booking.currency,
          method,
          reference: optionalText(body?.reference, 160) || '',
          note: optionalText(body?.note, 500) || '',
          paidAt: dateOf(body?.paidAt) || stamp.slice(0, 10),
          status: 'recorded',
          provider: null,
          createdBy: identity.email,
          createdAt: stamp,
        };
        rows(await db.from('op_payments').insert(payment).select('id'));
        const paymentRows = rows(await db.from('op_payments')
          .select('amount,status').eq('bookingId', booking.id).eq('operatorId', operator.id).limit(300)) || [];
        const paidTotal = round2(paymentRows.filter((row) => row.status === 'recorded')
          .reduce((sum, row) => sum + (Number(row.amount) || 0), 0));
        const balance = round2(Math.max(0, Number(booking.total) - paidTotal));
        const paymentStatus = paymentStatusFor(booking.total, booking.deposit, paidTotal);
        const updated = rows(await db.from('op_bookings').update({
          paidTotal,
          balance,
          paymentStatus,
          updatedAt: stamp,
          history: [...(Array.isArray(booking.history) ? booking.history.slice(-38) : []), {
            status: 'payment',
            at: stamp,
            by: identity.email,
            note: `${payment.currency} ${amount} via ${method}`,
          }],
        }).eq('id', booking.id).eq('operatorId', operator.id).select('*'));
        await audit(operator.id, identity, 'payment.record', 'booking', booking.id, { amount, method });
        await notify(operator.id, {
          kind: 'payment_recorded',
          title: `Payment recorded - ${booking.reference || booking.clientName || 'booking'}`,
          body: `${booking.currency} ${amount} recorded via ${method}. Balance ${booking.currency} ${balance}.`,
          dedupeKey: `payment:${payment.id}`,
          referenceType: 'booking',
          referenceId: booking.id,
        });
        return json({ ok: true, payment, booking: updated?.[0] || null }, { status: 201 });
      }
      const paymentVoidMatch = rest.match(/^\/payments\/([0-9a-f-]{36})\/void$/);
      if (paymentVoidMatch && request.method === 'POST') {
        if (!auth.permissions.manageMoney) fail('forbidden', 403);
        const body = await input(request);
        const reason = text(body?.reason, 2, 500);
        if (!reason) fail('invalid_input', 400);
        const payments = rows(await db.from('op_payments')
          .select('*').eq('id', paymentVoidMatch[1]).eq('bookingId', booking.id).eq('operatorId', operator.id).limit(1)) || [];
        if (!payments.length) fail('not_found', 404);
        if (payments[0].status !== 'recorded') fail('invalid_input', 400);
        rows(await db.from('op_payments')
          .update({ status: 'void', voidReason: reason, voidedAt: now(), voidedBy: identity.email })
          .eq('id', paymentVoidMatch[1]).eq('operatorId', operator.id).select('id'));
        const paymentRows = rows(await db.from('op_payments')
          .select('amount,status').eq('bookingId', booking.id).eq('operatorId', operator.id).limit(300)) || [];
        const paidTotal = round2(paymentRows.filter((row) => row.status === 'recorded')
          .reduce((sum, row) => sum + (Number(row.amount) || 0), 0));
        const balance = round2(Math.max(0, Number(booking.total) - paidTotal));
        const updated = rows(await db.from('op_bookings').update({
          paidTotal,
          balance,
          paymentStatus: paymentStatusFor(booking.total, booking.deposit, paidTotal),
          updatedAt: now(),
        }).eq('id', booking.id).eq('operatorId', operator.id).select('*'));
        await audit(operator.id, identity, 'payment.void', 'booking', booking.id, { paymentId: paymentVoidMatch[1], reason });
        return json({ ok: true, booking: updated?.[0] || null });
      }
      if (rest === '/payment-link' && request.method === 'POST') {
        if (!auth.permissions.manageMoney) fail('forbidden', 403);
        return json({
          ok: false,
          error: 'gateway_unconfigured',
          message: 'No card payment provider is connected. Record the payment manually when it arrives, or configure PAYMENT_PROVIDER and PAYMENT_SECRET in the Function secrets.',
          requiredSecrets: ['PAYMENT_PROVIDER', 'PAYMENT_SECRET'],
          bookingId: booking.id,
          amount: booking.balance,
          currency: booking.currency,
        }, { status: 409 });
      }
    }

    return null;
  }

  // ---------- public proposals ----------
  async function publicRoutes(ctx, path) {
    const request = ctx.request;
    const viewMatch = path.match(/^\/api\/proposals\/([A-Za-z0-9_-]{20,120})$/);
    if (viewMatch && request.method === 'GET') {
      const proposal = await proposalForToken(viewMatch[1], request);
      const state = proposal.version.status === 'accepted' ? 'accepted'
        : proposal.version.status === 'declined' ? 'declined'
          : proposal.link.revokedAt ? 'revoked'
            : proposal.version.version < (proposal.latest?.version || 0) ? 'superseded'
              : 'active';
      return publicJson({
        ok: true,
        state,
        proposal: proposal.version.snapshot,
        version: proposal.version.version,
        expiresAt: proposal.link.expiresAt,
        requiresTravelerInfo: proposal.link.requiresTravelerInfo === true,
        travelerInfoSubmitted: proposal.events.some((event) => event.type === 'travelers'),
        events: proposal.events
          .filter((event) => ['change_requested', 'comment', 'accepted', 'declined'].includes(event.type))
          .map(publicEvent),
        booking: publicBooking(proposal.booking),
        acceptedAt: proposal.version.acceptedAt || null,
        declinedAt: proposal.version.declinedAt || null,
      });
    }

    const actionMatch = path.match(/^\/api\/proposals\/([A-Za-z0-9_-]{20,120})\/(view|change-request|accept|decline|comment|travelers)$/);
    if (!actionMatch || request.method !== 'POST') return null;
    const token = actionMatch[1];
    const action = actionMatch[2];
    const proposal = await proposalForToken(token, null);
    await limitPublic(request, 'action', `${proposal.link.id}:${action}`, PROPOSAL_ACTION_LIMIT);
    const version = proposal.version;
    const latest = proposal.latest;
    const snapshot = version.snapshot || {};
    const body = await input(request, 32768);
    const stamp = now();
    const ip = clientIp(request);
    const ipHash = ip ? await sha256(`${SALT}:${ip}`) : '';

    const ensureCurrent = () => {
      if (version.status === 'accepted') fail('proposal_already_accepted', 409);
      if (version.status === 'declined') fail('proposal_declined', 409);
      if (version.version < (latest?.version || 0)) fail('proposal_superseded', 409);
    };
    const eventBase = {
      id: crypto.randomUUID(),
      operatorId: version.operatorId,
      itineraryId: version.itineraryId,
      versionId: version.id,
      linkId: proposal.link.id,
      type: action === 'change-request' ? 'change_requested'
        : action === 'accept' ? 'accepted'
          : action === 'decline' ? 'declined'
            : action,
      actorName: '',
      actorEmail: '',
      message: '',
      payload: null,
      ipHash,
      createdAt: stamp,
      dedupeKey: '',
    };

    if (action === 'view') {
      const hour = stamp.slice(0, 13);
      const event = {
        ...eventBase,
        actorName: optionalText(body?.name, 120) || 'Client',
        dedupeKey: `view:${proposal.link.id}:${ipHash}:${hour}`,
      };
      const inserted = rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      if (inserted?.length) {
        rows(await db.from('proposal_links').update({
          viewCount: (Number(proposal.link.viewCount) || 0) + 1,
          lastViewedAt: stamp,
        }).eq('id', proposal.link.id).select('id'));
      }
      return publicJson({ ok: true });
    }

    if (action === 'comment') {
      const message = text(body?.message, 1, 2000);
      if (!message) fail('invalid_input', 400);
      const event = {
        ...eventBase,
        actorName: optionalText(body?.name, 120) || 'Client',
        actorEmail: optionalEmail(body?.email) ?? '',
        message,
        dedupeKey: `comment:${version.id}:${await sha256(message)}:${ipHash}`,
      };
      const inserted = rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      if (inserted?.length) {
        await notify(version.operatorId, {
          kind: 'client_comment',
          title: `Client comment - ${snapshot.reference || 'proposal'}`,
          body: `${event.actorName}: ${message.slice(0, 400)}`,
          dedupeKey: `comment:${inserted[0].id}`,
          referenceType: 'itinerary',
          referenceId: version.itineraryId,
        });
      }
      return publicJson({ ok: true });
    }

    if (action === 'change-request') {
      ensureCurrent();
      const actorName = text(body?.name, 1, 120);
      const actorEmail = emailOf(body?.email);
      const message = text(body?.message, 5, 4000);
      if (!actorName || !actorEmail || !message) fail('invalid_input', 400);
      const event = {
        ...eventBase,
        actorName,
        actorEmail,
        message,
        dedupeKey: `change:${version.id}:${await sha256(message)}:${ipHash}`,
      };
      const inserted = rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      if (inserted?.length) {
        rows(await db.from('op_itineraries').update({
          status: 'changes_requested',
          updatedAt: stamp,
        }).eq('id', version.itineraryId).eq('operatorId', version.operatorId).select('id'));
        await notify(version.operatorId, {
          kind: 'changes_requested',
          title: `Change requested - ${snapshot.reference || 'proposal'}`,
          body: `${actorName}: ${message.slice(0, 600)}`,
          dedupeKey: `change:${inserted[0].id}`,
          referenceType: 'itinerary',
          referenceId: version.itineraryId,
        });
      }
      return publicJson({ ok: true, requestedAt: stamp });
    }

    if (action === 'accept') {
      if (version.status === 'accepted') {
        return publicJson({
          ok: true,
          alreadyAccepted: true,
          acceptedAt: version.acceptedAt || stamp,
          booking: publicBooking(proposal.booking),
        });
      }
      ensureCurrent();
      const actorName = text(body?.name, 1, 120);
      const actorEmail = emailOf(body?.email);
      if (!actorName || !actorEmail || body?.confirm !== true) fail('invalid_input', 400);
      const event = {
        ...eventBase,
        actorName,
        actorEmail,
        message: optionalText(body?.message, 2000) || '',
        dedupeKey: `accept:${version.id}`,
      };
      const inserted = rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      if (!inserted?.length) {
        const current = rows(await db.from('proposal_versions')
          .select('status,acceptedAt').eq('id', version.id).eq('operatorId', version.operatorId).limit(1)) || [];
        return publicJson({
          ok: true,
          alreadyAccepted: true,
          acceptedAt: current[0]?.acceptedAt || version.acceptedAt || stamp,
        });
      }
      const quote = snapshot.pricing || {};
      const totals = version.totals || {};
      const startDate = snapshot.startDate || '';
      const depositDue = quote.schedule?.find?.((item) => item.label === 'Deposit')?.dueDate || '';
      const balanceDue = quote.schedule?.find?.((item) => item.label === 'Balance' || item.label === 'Full payment')?.dueDate || '';
      rows(await db.from('proposal_versions').update({
        status: 'accepted',
        acceptedAt: stamp,
        acceptedBy: `${actorName} <${actorEmail}>`,
      }).eq('id', version.id).eq('operatorId', version.operatorId).select('id'));
      rows(await db.from('op_itineraries').update({
        status: 'accepted',
        acceptedAt: stamp,
        updatedAt: stamp,
      }).eq('id', version.itineraryId).eq('operatorId', version.operatorId).select('id'));
      let booking = proposal.booking;
      if (booking && booking.status === 'pending' && Number(booking.paidTotal || 0) === 0) {
        const updatedBookings = rows(await db.from('op_bookings').update({
          versionId: version.id,
          total: Number(totals.total) || 0,
          deposit: Number(totals.deposit) || 0,
          balance: Number(totals.balance) || 0,
          currency: totals.currency || booking.currency,
          depositDueDate: depositDue,
          balanceDueDate: balanceDue,
          updatedAt: stamp,
        }).eq('id', booking.id).eq('operatorId', version.operatorId).select('*'));
        booking = updatedBookings?.[0] || booking;
      }
      if (!booking || booking.status === 'cancelled') {
        const deposit = Number(totals.deposit) || 0;
        const operatorRow = await operatorById(version.operatorId);
        const settings = objectOf(operatorRow?.settings);
        const canAutoConfirm = settings.autoConfirmOnAccept === true
          && settings.requireDepositToConfirm !== true
          && deposit <= 0;
        const status = canAutoConfirm ? 'confirmed' : 'pending';
        booking = {
          id: crypto.randomUUID(),
          operatorId: version.operatorId,
          itineraryId: version.itineraryId,
          versionId: version.id,
          reference: snapshot.reference || '',
          clientName: snapshot.client?.name || actorName,
          clientEmail: actorEmail,
          startDate,
          endDate: snapshot.endDate || '',
          currency: totals.currency || quote.currency || 'USD',
          total: Number(totals.total) || 0,
          deposit: Number(totals.deposit) || 0,
          balance: Number(totals.balance) || 0,
          paidTotal: 0,
          paymentStatus: paymentStatusFor(totals.total, totals.deposit, 0),
          status,
          depositDueDate: depositDue,
          balanceDueDate: balanceDue,
          confirmedAt: status === 'confirmed' ? stamp : null,
          completedAt: null,
          cancelledAt: null,
          cancelReason: null,
          history: [{
            status,
            at: stamp,
            by: `client:${actorEmail}`,
            note: canAutoConfirm ? 'Accepted; automatic confirmation rule applied.' : 'Proposal accepted; operator confirmation required.',
          }],
          createdAt: stamp,
          updatedAt: stamp,
        };
        rows(await db.from('op_bookings').insert(booking).select('id'));
        rows(await db.from('op_itineraries').update({
          bookingId: booking.id,
          status: status === 'confirmed' ? 'confirmed' : 'accepted',
        }).eq('id', version.itineraryId).eq('operatorId', version.operatorId).select('id'));
      }
      await audit(version.operatorId, { uid: null, email: actorEmail }, 'proposal.accept', 'version', version.id, {
        version: version.version,
        bookingId: booking?.id || null,
      });
      await notify(version.operatorId, {
        kind: 'proposal_accepted',
        title: `Proposal accepted - ${snapshot.reference || 'proposal'}`,
        body: `${actorName} accepted version ${version.version}. ${booking?.status === 'confirmed' ? 'The booking is confirmed.' : 'Confirm the booking and deposit next.'}`,
        dedupeKey: `accept:${version.id}`,
        referenceType: 'itinerary',
        referenceId: version.itineraryId,
      });
      return publicJson({
        ok: true,
        acceptedAt: stamp,
        version: version.version,
        booking: publicBooking(booking),
      });
    }

    if (action === 'decline') {
      ensureCurrent();
      const actorName = text(body?.name, 1, 120);
      const actorEmail = emailOf(body?.email);
      if (!actorName || !actorEmail) fail('invalid_input', 400);
      const event = {
        ...eventBase,
        actorName,
        actorEmail,
        message: optionalText(body?.message, 2000) || '',
        dedupeKey: `decline:${version.id}`,
      };
      const inserted = rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      if (!inserted?.length) return publicJson({ ok: true, alreadyDeclined: true });
      rows(await db.from('proposal_versions').update({
        status: 'declined',
        declinedAt: stamp,
        declinedBy: `${actorName} <${actorEmail}>`,
      }).eq('id', version.id).eq('operatorId', version.operatorId).select('id'));
      rows(await db.from('op_itineraries').update({
        status: 'declined',
        updatedAt: stamp,
      }).eq('id', version.itineraryId).eq('operatorId', version.operatorId).select('id'));
      if (proposal.booking && proposal.booking.status === 'pending') {
        rows(await db.from('op_bookings').update({
          status: 'cancelled',
          cancelledAt: stamp,
          cancelReason: 'Client declined the proposal.',
          updatedAt: stamp,
        }).eq('id', proposal.booking.id).eq('operatorId', version.operatorId).select('id'));
      }
      await audit(version.operatorId, { uid: null, email: actorEmail }, 'proposal.decline', 'version', version.id, { version: version.version });
      await notify(version.operatorId, {
        kind: 'proposal_declined',
        title: `Proposal declined - ${snapshot.reference || 'proposal'}`,
        body: `${actorName} declined version ${version.version}.${event.message ? ` Note: ${event.message.slice(0, 400)}` : ''}`,
        dedupeKey: `decline:${version.id}`,
        referenceType: 'itinerary',
        referenceId: version.itineraryId,
      });
      return publicJson({ ok: true, declinedAt: stamp });
    }

    if (action === 'travelers') {
      if (version.status === 'declined') fail('proposal_declined', 409);
      if (!proposal.link.requiresTravelerInfo) fail('travelers_not_requested', 409);
      const travelers = Array.isArray(body?.travelers) ? body.travelers.slice(0, 30) : [];
      if (!travelers.length) fail('invalid_input', 400);
      const clean = [];
      for (const traveler of travelers) {
        const name = text(traveler?.name, 1, 160);
        const type = traveler?.type === 'child' ? 'child' : 'adult';
        const age = type === 'child' ? integerOf(traveler?.age, 0, 17) : null;
        if (!name) fail('invalid_input', 400);
        if (type === 'child' && age === null) fail('invalid_input', 400);
        clean.push({
          name,
          type,
          age,
          nationality: optionalText(traveler?.nationality, 120) || '',
          notes: optionalText(traveler?.notes, 500) || '',
        });
      }
      const event = {
        ...eventBase,
        actorName: optionalText(body?.name, 120) || snapshot.client?.name || 'Client',
        actorEmail: optionalEmail(body?.email) || '',
        payload: { travelers: clean },
        dedupeKey: `travelers:${version.id}:${await sha256(JSON.stringify(clean))}`,
      };
      rows(await db.from('proposal_events').insertIfAbsent(event, { onConflict: 'dedupeKey' }).select('id'));
      await notify(version.operatorId, {
        kind: 'traveler_info',
        title: `Traveller details submitted - ${snapshot.reference || 'proposal'}`,
        body: `${clean.length} traveller${clean.length === 1 ? '' : 's'} submitted for version ${version.version}.`,
        dedupeKey: `travelers:${event.dedupeKey}`,
        referenceType: 'itinerary',
        referenceId: version.itineraryId,
      });
      return publicJson({ ok: true });
    }

    return null;
  }

  return async function operator(ctx, path) {
    if (path.startsWith('/api/proposals/')) return publicRoutes(ctx, path);
    if (!path.startsWith('/api/operator/')) return null;
    return operatorRoutes(ctx, path);
  };
}
