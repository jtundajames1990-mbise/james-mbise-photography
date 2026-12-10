// Invoice routes: business profiles, drafts, finalisation, payments, audit and
// the token-based public verification page.
//
// Authorization: every /api/admin/invoices path runs requireAdmin (studio
// session). Payments may also arrive from a payment provider, but only when the
// raw body carries a valid HMAC signature. The public verification route is
// read-only and never returns customer details.

import {
  DEFAULT_PROFILES,
  PROFILE_KEYS,
  InvoiceInputError,
  addDaysISO,
  computeInvoice,
  constantTimeEqual,
  dateField,
  deriveStatus,
  emailField,
  hmacHex,
  isCurrency,
  makeInvoiceNumber,
  minorToText,
  moneyToMinor,
  newVerificationToken,
  normalizeTaxSettings,
  optionalField,
  phoneField,
  rateBpField,
  sha256Hex,
  textField,
  todayISO,
} from "./invoice-engine.mjs";

const TABLE = "manual_invoices";
const ORDER_TABLE = "invoices";
const PROFILE_TABLE = "invoice_profiles";
const PAYMENTS = "invoice_payments";
const EVENTS = "invoice_events";
const LOCKS = "invoice_locks";

const COLUMNS = [
  "id", "invoice_number", "profile_key", "currency", "tax_settings", "issuer",
  "customer_name", "email", "phone", "address", "items",
  "subtotal", "shipping", "discount", "total",
  "subtotal_minor", "discount_minor", "shipping_minor", "tax_minor", "total_minor",
  "amount_paid_minor", "status", "notes", "due_at", "paid_at", "issued_at",
  "finalized_at", "cancelled_at", "cancel_reason", "corrects_invoice_id",
  "verification_token", "verification_token_hash", "created_by", "updated_by", "updated_at",
].join(",");

const ORDER_COLUMNS = "id,order_id,invoice_number,customer_name,email,phone,address,items,subtotal,shipping,discount,total,status,notes,due_at,paid_at,issued_at,updated_at";

const NO_STORE = { "cache-control": "no-store" };
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

const LEGACY_STATUS = { issued: "pending", sent: "pending", paid: "paid", void: "cancelled", draft: "draft" };

function asMinor(value, max = Number.MAX_SAFE_INTEGER) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 && number <= max ? number : null;
}

function legacyTextToMinor(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : 0;
}

function normalizeLegacyItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const unitPrice = Number(item?.unitPrice);
    const quantity = Number(item?.qty ?? item?.quantity) || 0;
    return {
      description: String(item?.description ?? item?.title ?? "Item"),
      detail: String(item?.detail ?? [item?.sizeDimensions, item?.frameLabel].filter(Boolean).join(" · ") ?? "") || null,
      quantity,
      unitPriceMinor: Number.isFinite(unitPrice) ? Math.round(unitPrice * 100) : 0,
      taxable: false,
      taxRateBp: 0,
      subtotalMinor: Math.round(unitPrice * quantity * 100) || 0,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: Math.round(unitPrice * quantity * 100) || 0,
      catalogProductId: item?.catalogProductId ?? item?.workSlug ?? null,
    };
  });
}

function normalizeNewItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    description: String(item?.description ?? "Item"),
    detail: item?.detail ? String(item.detail) : null,
    quantity: Number(item?.quantity) || 0,
    unitPriceMinor: asMinor(item?.unitPriceMinor) ?? 0,
    taxable: item?.taxable !== false,
    taxRateBp: Number(item?.taxRateBp) || 0,
    subtotalMinor: asMinor(item?.subtotalMinor) ?? 0,
    discountMinor: asMinor(item?.discountMinor) ?? 0,
    taxMinor: asMinor(item?.taxMinor) ?? 0,
    totalMinor: asMinor(item?.totalMinor) ?? 0,
    catalogProductId: item?.catalogProductId ?? null,
  }));
}

function profileFromRow(row, fallback) {
  if (!row) return { ...fallback };
  return {
    profileKey: row.profile_key ?? fallback.profileKey,
    businessName: row.business_name ?? fallback.businessName,
    logoUrl: row.logo_url ?? null,
    email: row.email ?? fallback.email,
    phone: row.phone ?? fallback.phone,
    website: row.website ?? fallback.website,
    address: row.address ?? fallback.address,
    footerNote: row.footer_note ?? fallback.footerNote,
    paymentInstructions: row.payment_instructions ?? fallback.paymentInstructions,
    currency: isCurrency(row.currency) ? row.currency : fallback.currency,
    invoicePrefix: row.invoice_prefix ?? fallback.invoicePrefix,
    defaultDueDays: Number.isInteger(Number(row.default_due_days)) ? Number(row.default_due_days) : fallback.defaultDueDays,
    taxLabel: row.tax_label ?? fallback.taxLabel,
    defaultTaxRateBp: Number.isInteger(Number(row.default_tax_rate_bp)) ? Number(row.default_tax_rate_bp) : fallback.defaultTaxRateBp,
    taxInclusive: row.tax_inclusive === true,
    shippingTaxable: row.shipping_taxable === true,
    defaultNotes: row.default_notes ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function publicIssuer(profile) {
  return {
    businessName: profile.businessName,
    logoUrl: profile.logoUrl,
    email: profile.email,
    phone: profile.phone,
    website: profile.website,
    address: profile.address,
    footerNote: profile.footerNote,
    paymentInstructions: profile.paymentInstructions,
    taxLabel: profile.taxLabel,
  };
}

export function invoiceApplication({
  db,
  requireAdmin,
  fail,
  rows,
  now,
  input,
  consume = null,
  webhookSecret = null,
}) {
  async function profilesByKey() {
    const result = {};
    let stored = [];
    try {
      stored = rows(await db.from(PROFILE_TABLE).select("*").limit(10)) || [];
    } catch {
      stored = [];
    }
    for (const key of PROFILE_KEYS) {
      const row = stored.find((entry) => entry.profile_key === key);
      result[key] = profileFromRow(row, DEFAULT_PROFILES[key]);
    }
    return result;
  }

  async function loadProfile(key) {
    const safeKey = PROFILE_KEYS.includes(key) ? key : "photographer";
    try {
      const found = rows(await db.from(PROFILE_TABLE).select("*").eq("profile_key", safeKey).limit(1));
      return profileFromRow(found?.[0], DEFAULT_PROFILES[safeKey]);
    } catch {
      return { ...DEFAULT_PROFILES[safeKey] };
    }
  }

  function effectivePaid(row) {
    const totalMinor = asMinor(row.total_minor) ?? legacyTextToMinor(row.total);
    const explicit = asMinor(row.amount_paid_minor);
    if (explicit !== null) return explicit;
    return row.status === "paid" ? totalMinor : 0;
  }

  function serializeManual(row, profile, { includeToken = false } = {}) {
    // Rows written before this module read back with null new columns on SQL,
    // so their legacy statuses carry the "already issued" meaning instead.
    const legacyShape = row.finalized_at === undefined
      || (row.finalized_at === null && row.status in LEGACY_STATUS && row.status !== "draft");
    const finalized = legacyShape ? row.status !== "draft" : row.finalized_at !== null;
    const cancelled = (row.cancelled_at !== undefined && row.cancelled_at !== null)
      || row.status === "cancelled" || row.status === "void";
    const totalMinor = asMinor(row.total_minor) ?? legacyTextToMinor(row.total);
    const paidMinor = effectivePaid(row);
    const storedStatus = row.status === "void" ? "cancelled" : row.status;
    const status = legacyShape
      ? (cancelled ? "cancelled" : (LEGACY_STATUS[storedStatus] ?? "pending"))
      : deriveStatus({ finalized, cancelled, dueAt: row.due_at, totalMinor, paidMinor });
    const items = legacyShape
      ? normalizeLegacyItems(row.items)
      : normalizeNewItems(row.items);
    const taxSettings = row.tax_settings && typeof row.tax_settings === "object"
      ? row.tax_settings
      : { inclusive: false, exempt: true, shippingTaxable: false, label: "VAT", defaultRateBp: 0 };
    const amounts = {
      subtotalMinor: asMinor(row.subtotal_minor) ?? legacyTextToMinor(row.subtotal),
      discountMinor: asMinor(row.discount_minor) ?? legacyTextToMinor(row.discount),
      shippingMinor: asMinor(row.shipping_minor) ?? legacyTextToMinor(row.shipping),
      taxMinor: asMinor(row.tax_minor) ?? 0,
      totalMinor,
      amountPaidMinor: paidMinor,
      balanceDueMinor: Math.max(totalMinor - paidMinor, 0),
    };
    const invoice = {
      id: row.id,
      source: "manual",
      invoiceNumber: row.invoice_number,
      profileKey: row.profile_key ?? profile.profileKey,
      currency: isCurrency(row.currency) ? row.currency : profile.currency,
      status,
      finalized,
      cancelled,
      customer: {
        name: row.customer_name ?? "",
        email: row.email ?? "",
        phone: row.phone ?? null,
        address: row.address ?? "",
      },
      items,
      amounts,
      taxSettings,
      taxBreakdown: Array.isArray(taxSettings.breakdown) ? taxSettings.breakdown : [],
      issuer: row.issuer ?? publicIssuer(profile),
      notes: row.notes ?? null,
      dueAt: row.due_at ?? null,
      paidAt: row.paid_at ?? null,
      issuedAt: row.issued_at ?? null,
      finalizedAt: row.finalized_at ?? null,
      cancelledAt: row.cancelled_at ?? null,
      cancelReason: row.cancel_reason ?? null,
      correctsInvoiceId: row.corrects_invoice_id ?? null,
      hasVerification: !!(row.verification_token_hash || row.verification_token),
      ...(includeToken ? { verificationToken: row.verification_token ?? null } : {}),
    };
    return invoice;
  }

  function serializeOrder(row) {
    const status = LEGACY_STATUS[row.status] ?? "pending";
    return {
      id: row.id,
      source: "order",
      invoiceNumber: row.invoice_number,
      profileKey: "photographer",
      currency: "USD",
      status,
      finalized: true,
      cancelled: row.status === "void",
      customer: {
        name: row.customer_name ?? "",
        email: row.email ?? "",
        phone: row.phone ?? null,
        address: row.address ?? "",
      },
      items: normalizeLegacyItems(row.items),
      amounts: {
        subtotalMinor: legacyTextToMinor(row.subtotal),
        discountMinor: legacyTextToMinor(row.discount),
        shippingMinor: legacyTextToMinor(row.shipping),
        taxMinor: 0,
        totalMinor: legacyTextToMinor(row.total),
        amountPaidMinor: row.status === "paid" ? legacyTextToMinor(row.total) : 0,
        balanceDueMinor: row.status === "paid" ? 0 : legacyTextToMinor(row.total),
      },
      taxSettings: { inclusive: false, exempt: true, shippingTaxable: false, label: "VAT", defaultRateBp: 0 },
      taxBreakdown: [],
      notes: row.notes ?? null,
      dueAt: row.due_at ?? null,
      paidAt: row.paid_at ?? null,
      issuedAt: row.issued_at ?? null,
      finalizedAt: row.issued_at ?? null,
      cancelledAt: null,
      cancelReason: null,
      correctsInvoiceId: null,
      hasVerification: false,
    };
  }

  async function findManual(id) {
    const found = rows(await db.from(TABLE).select(COLUMNS).eq("id", id).limit(1));
    return found?.[0] ?? null;
  }

  async function findOrder(id) {
    const found = rows(await db.from(ORDER_TABLE).select(ORDER_COLUMNS).eq("id", id).limit(1));
    return found?.[0] ?? null;
  }

  async function paymentsFor(invoiceId) {
    try {
      return rows(await db.from(PAYMENTS)
        .select("id,invoice_id,amount_minor,currency,method,reference,note,source,provider,provider_event_id,recorded_by,created_at")
        .eq("invoice_id", invoiceId)
        .order("created_at", { ascending: true }).limit(1000)) || [];
    } catch {
      return [];
    }
  }

  async function eventsFor(invoiceId) {
    try {
      return rows(await db.from(EVENTS)
        .select("id,invoice_id,event,actor,detail,created_at")
        .eq("invoice_id", invoiceId)
        .order("created_at", { ascending: true }).limit(1000)) || [];
    } catch {
      return [];
    }
  }

  async function recordEvent(invoiceId, event, actor, detail = null) {
    await db.from(EVENTS).insert({
      id: crypto.randomUUID(),
      invoice_id: invoiceId,
      event,
      actor: actor || null,
      detail,
      created_at: now(),
    }).select("id");
  }

  function serializePayment(row) {
    return {
      id: row.id,
      amountMinor: Number(row.amount_minor) || 0,
      currency: row.currency,
      method: row.method,
      reference: row.reference ?? null,
      note: row.note ?? null,
      source: row.source,
      provider: row.provider ?? null,
      recordedBy: row.recorded_by ?? null,
      createdAt: row.created_at,
    };
  }

  async function detail(invoiceId, profileMap) {
    const manual = await findManual(invoiceId);
    if (manual) {
      const profile = profileMap?.[manual.profile_key] ?? await loadProfile(manual.profile_key);
      const [payments, events] = await Promise.all([paymentsFor(invoiceId), eventsFor(invoiceId)]);
      return {
        invoice: serializeManual(manual, profile, { includeToken: true }),
        payments: payments.map(serializePayment),
        events: events.map((row) => ({
          id: row.id,
          event: row.event,
          actor: row.actor ?? null,
          detail: row.detail ?? null,
          createdAt: row.created_at,
        })),
      };
    }
    const order = await findOrder(invoiceId);
    if (order) return { invoice: serializeOrder(order), payments: [], events: [] };
    return null;
  }

  async function withLock(invoiceId, run) {
    const token = `${Date.now()}-${crypto.randomUUID()}`;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const inserted = rows(await db.from(LOCKS)
        .insertIfAbsent({ id: invoiceId, acquired_at: token }, { onConflict: "id" })
        .select("id"));
      if (inserted?.length) {
        try {
          return await run();
        } finally {
          try {
            await db.from(LOCKS).delete().eq("id", invoiceId).eq("acquired_at", token);
          } catch {
            // The lock will be taken over after its staleness window.
          }
        }
      }
      const held = rows(await db.from(LOCKS).select("id,acquired_at").eq("id", invoiceId).limit(1));
      const acquiredAt = held?.[0]?.acquired_at;
      if (acquiredAt && Date.now() - Date.parse(acquiredAt) > 20_000) {
        try {
          await db.from(LOCKS).delete().eq("id", invoiceId).eq("acquired_at", acquiredAt);
        } catch {
          // Retry the acquisition loop.
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    fail("invoice_busy", 503);
  }

  function taxSnapshot(taxSettings, breakdown) {
    return { ...taxSettings, breakdown };
  }

  function validateCustomer(body) {
    return {
      customerName: textField(body?.customerName ?? body?.customer?.name, 1, 120),
      email: emailField(body?.email ?? body?.customer?.email),
      phone: phoneField(body?.phone ?? body?.customer?.phone),
      address: optionalField(body?.address ?? body?.customer?.address, 500),
    };
  }

  async function distinctNumber(profile, build) {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const number = makeInvoiceNumber(profile.invoicePrefix);
      const inserted = rows(await db.from(TABLE)
        .insertIfAbsent(build(number), { onConflict: "invoice_number" })
        .select(COLUMNS));
      if (inserted?.length) return inserted[0];
    }
    fail("invoice_unavailable", 503);
  }

  async function adminProfiles(ctx) {
    await requireAdmin(ctx);
    return json({ profiles: Object.values(await profilesByKey()) });
  }

  async function adminSaveProfile(ctx, key) {
    const { user } = await requireAdmin(ctx);
    if (!PROFILE_KEYS.includes(key)) fail("not_found", 404);
    const body = await input(requestOf(ctx));
    const current = await loadProfile(key);
    let profile;
    try {
      profile = {
        profileKey: key,
        businessName: textField(body?.businessName, 1, 120),
        logoUrl: optionalField(body?.logoUrl, 500),
        email: emailField(body?.email),
        phone: phoneField(body?.phone),
        website: optionalField(body?.website, 300),
        address: optionalField(body?.address, 500),
        footerNote: optionalField(body?.footerNote, 300),
        paymentInstructions: optionalField(body?.paymentInstructions, 2000),
        currency: String(body?.currency ?? current.currency).toUpperCase(),
        invoicePrefix: String(body?.invoicePrefix ?? current.invoicePrefix).toUpperCase(),
        defaultDueDays: Number(body?.defaultDueDays ?? current.defaultDueDays),
        taxLabel: optionalField(body?.taxLabel, 20) || "VAT",
        defaultTaxRateBp: rateBpField(body?.defaultTaxRateBp ?? current.defaultTaxRateBp),
        taxInclusive: body?.taxInclusive === undefined ? current.taxInclusive : body.taxInclusive === true,
        shippingTaxable: body?.shippingTaxable === undefined ? current.shippingTaxable : body.shippingTaxable === true,
        defaultNotes: optionalField(body?.defaultNotes, 1000),
      };
    } catch {
      fail("invalid_input", 400);
    }
    if (!isCurrency(profile.currency)) fail("invalid_input", 400);
    if (!/^[A-Z0-9][A-Z0-9-]{1,11}$/.test(profile.invoicePrefix)) fail("invalid_input", 400);
    if (!Number.isInteger(profile.defaultDueDays) || profile.defaultDueDays < 0 || profile.defaultDueDays > 90) {
      fail("invalid_input", 400);
    }
    if (profile.logoUrl && !/^(https:\/\/|\/)/.test(profile.logoUrl)) fail("invalid_input", 400);
    if (profile.website && !/^https?:\/\//.test(profile.website)) fail("invalid_input", 400);

    const stamp = now();
    const patch = {
      business_name: profile.businessName,
      logo_url: profile.logoUrl,
      email: profile.email,
      phone: profile.phone,
      website: profile.website,
      address: profile.address,
      footer_note: profile.footerNote,
      payment_instructions: profile.paymentInstructions,
      currency: profile.currency,
      invoice_prefix: profile.invoicePrefix,
      default_due_days: profile.defaultDueDays,
      tax_label: profile.taxLabel,
      default_tax_rate_bp: profile.defaultTaxRateBp,
      tax_inclusive: profile.taxInclusive,
      shipping_taxable: profile.shippingTaxable,
      default_notes: profile.defaultNotes,
      updated_at: stamp,
    };
    const existing = rows(await db.from(PROFILE_TABLE).select("id").eq("profile_key", key).limit(1));
    let saved;
    if (existing?.length) {
      saved = rows(await db.from(PROFILE_TABLE).update(patch).eq("id", existing[0].id).select("*"));
    } else {
      saved = rows(await db.from(PROFILE_TABLE).insert({
        id: crypto.randomUUID(), profile_key: key, ...patch, created_at: stamp,
      }).select("*"));
    }
    const result = profileFromRow(saved?.[0] ?? { ...patch, profile_key: key }, DEFAULT_PROFILES[key]);
    return json({ ok: true, profile: result, savedBy: user.email });
  }

  async function adminList(ctx) {
    await requireAdmin(ctx);
    const [manual, orders, profileMap] = await Promise.all([
      db.from(TABLE).select(COLUMNS).order("issued_at", { ascending: false }).limit(400),
      db.from(ORDER_TABLE).select(ORDER_COLUMNS).order("issued_at", { ascending: false }).limit(400),
      profilesByKey(),
    ]);
    const invoices = [
      ...(rows(manual) || []).map((row) => serializeManual(row, profileMap[row.profile_key] ?? profileMap.photographer)),
      ...(rows(orders) || []).map(serializeOrder),
    ].sort((a, b) => String(b.issuedAt || "").localeCompare(String(a.issuedAt || ""))).slice(0, 400);
    return json({ invoices });
  }

  async function adminCreate(ctx) {
    const { user } = await requireAdmin(ctx);
    const body = await input(requestOf(ctx));

    if (body?.orderId !== undefined) {
      if (!/^[0-9a-f-]{36}$/.test(String(body.orderId))) fail("invalid_input", 400);
      const orders = rows(await db.from("orders")
        .select("id,order_number,customer_name,email,phone,address,items,subtotal,shipping,total")
        .eq("id", body.orderId).limit(1));
      if (!orders?.length) fail("not_found", 404);
      const existing = rows(await db.from(ORDER_TABLE).select(ORDER_COLUMNS).eq("order_id", body.orderId).limit(1));
      if (existing?.length) return json({ invoice: serializeOrder(existing[0]) });
      const order = orders[0];
      const record = {
        order_id: order.id,
        invoice_number: makeInvoiceNumber("INV"),
        customer_name: order.customer_name,
        email: order.email,
        phone: order.phone,
        address: order.address,
        items: order.items,
        subtotal: String(order.subtotal),
        shipping: String(order.shipping),
        discount: "0",
        total: String(order.total),
        status: "pending",
        notes: null,
        due_at: null,
        paid_at: null,
        issued_at: now(),
        updated_at: now(),
      };
      const inserted = rows(await db.from(ORDER_TABLE)
        .insertIfAbsent(record, { onConflict: "order_id" })
        .select(ORDER_COLUMNS));
      if (!inserted?.length) {
        const found = rows(await db.from(ORDER_TABLE).select(ORDER_COLUMNS).eq("order_id", body.orderId).limit(1));
        if (!found?.length) fail("invoice_unavailable", 503);
        return json({ invoice: serializeOrder(found[0]) });
      }
      return json({ invoice: serializeOrder(inserted[0]) }, 201);
    }

    const profile = await loadProfile(body?.profileKey);
    let customer;
    let computed;
    try {
      customer = validateCustomer(body);
      const taxSettings = normalizeTaxSettings(body?.taxSettings, profile);
      computed = computeInvoice({
        items: body?.items,
        shipping: body?.shipping ?? "0",
        discount: body?.discount ?? "0",
        taxSettings,
      });
    } catch (error) {
      if (error instanceof InvoiceInputError) fail(error.code, 400);
      throw error;
    }
    const dueAt = dateField(body?.dueDate) ?? addDaysISO(profile.defaultDueDays);
    const notes = optionalField(body?.notes, 2000) ?? profile.defaultNotes;
    const stamp = now();
    const row = await distinctNumber(profile, (number) => ({
      invoice_number: number,
      profile_key: profile.profileKey,
      currency: profile.currency,
      tax_settings: taxSnapshot(computed.taxSettings, computed.taxBreakdown),
      customer_name: customer.customerName,
      email: customer.email,
      phone: customer.phone,
      address: customer.address ?? "",
      items: computed.items,
      subtotal: minorToText(computed.amounts.subtotalMinor),
      shipping: minorToText(computed.amounts.shippingMinor),
      discount: minorToText(computed.amounts.discountMinor),
      total: minorToText(computed.amounts.totalMinor),
      subtotal_minor: computed.amounts.subtotalMinor,
      discount_minor: computed.amounts.discountMinor,
      shipping_minor: computed.amounts.shippingMinor,
      tax_minor: computed.amounts.taxMinor,
      total_minor: computed.amounts.totalMinor,
      amount_paid_minor: 0,
      status: "draft",
      notes,
      due_at: dueAt,
      paid_at: null,
      issued_at: stamp,
      finalized_at: null,
      cancelled_at: null,
      cancel_reason: null,
      corrects_invoice_id: null,
      verification_token: null,
      verification_token_hash: null,
      created_by: user.email,
      updated_by: user.email,
      updated_at: stamp,
    }));
    await recordEvent(row.id, "created", user.email, { totalMinor: computed.amounts.totalMinor });
    return json({ invoice: serializeManual(row, profile, { includeToken: true }) }, 201);
  }

  async function adminDetail(ctx, id) {
    await requireAdmin(ctx);
    const result = await detail(id);
    if (!result) fail("not_found", 404);
    return json(result);
  }

  async function adminPatch(ctx, id) {
    const { user } = await requireAdmin(ctx);
    const body = await input(requestOf(ctx));
    const current = await findManual(id);
    if (!current) {
      if (await findOrder(id)) fail("invoice_immutable", 409);
      fail("not_found", 404);
    }
    if (current.finalized_at != null || current.status !== "draft") fail("invoice_immutable", 409);
    const profile = await loadProfile(body?.profileKey ?? current.profile_key);

    const has = (key) => body?.[key] !== undefined;
    let customer;

    try {
      customer = {
        customerName: has("customerName") ? textField(body.customerName, 1, 120) : current.customer_name,
        email: has("email") ? emailField(body.email) : current.email,
        phone: has("phone") ? phoneField(body.phone) : current.phone,
        address: has("address") ? (optionalField(body.address, 500) ?? "") : (current.address ?? ""),
      };
      const itemSource = has("items") ? body.items : (Array.isArray(current.items) && current.items.every((item) => item?.description)
        ? current.items
        : normalizeLegacyItems(current.items));
      const taxSettings = normalizeTaxSettings(
        has("taxSettings") ? body.taxSettings : current.tax_settings,
        profile,
      );
      const computed = computeInvoice({
        items: itemSource,
        shipping: has("shipping") ? body.shipping : minorToText(asMinor(current.shipping_minor) ?? legacyTextToMinor(current.shipping)),
        discount: has("discount") ? body.discount : minorToText(asMinor(current.discount_minor) ?? legacyTextToMinor(current.discount)),
        taxSettings,
      });
      const dueAt = has("dueDate") ? dateField(body.dueDate) : current.due_at;
      const notes = has("notes") ? optionalField(body.notes, 2000) : current.notes;
      const patch = {
        profile_key: profile.profileKey,
        currency: isCurrency(body?.currency) ? body.currency : (current.currency ?? profile.currency),
        tax_settings: taxSnapshot(computed.taxSettings, computed.taxBreakdown),
        customer_name: customer.customerName,
        email: customer.email,
        phone: customer.phone,
        address: customer.address,
        items: computed.items,
        subtotal: minorToText(computed.amounts.subtotalMinor),
        shipping: minorToText(computed.amounts.shippingMinor),
        discount: minorToText(computed.amounts.discountMinor),
        total: minorToText(computed.amounts.totalMinor),
        subtotal_minor: computed.amounts.subtotalMinor,
        discount_minor: computed.amounts.discountMinor,
        shipping_minor: computed.amounts.shippingMinor,
        tax_minor: computed.amounts.taxMinor,
        total_minor: computed.amounts.totalMinor,
        due_at: dueAt,
        notes,
        updated_by: user.email,
        updated_at: now(),
      };
      const updated = rows(await db.from(TABLE)
        .update(patch).eq("id", id).eq("finalized_at", null).select(COLUMNS));
      if (!updated?.length) fail("invoice_immutable", 409);
      await recordEvent(id, "draft_updated", user.email, { totalMinor: computed.amounts.totalMinor });
      return json({ invoice: serializeManual(updated[0], profile, { includeToken: true }) });
    } catch (error) {
      if (error instanceof InvoiceInputError) fail(error.code, 400);
      throw error;
    }
  }

  async function adminFinalize(ctx, id) {
    const { user } = await requireAdmin(ctx);
    return withLock(id, async () => {
      const row = await findManual(id);
      if (!row) fail("not_found", 404);
      if (row.finalized_at != null) fail("invoice_immutable", 409);
      if (row.cancelled_at != null) fail("invoice_cancelled", 409);
      const profile = await loadProfile(row.profile_key);
      let computed;
      try {
        computed = computeInvoice({
          items: Array.isArray(row.items) && row.items.every((item) => item?.description)
            ? row.items
            : normalizeLegacyItems(row.items),
          shipping: minorToText(asMinor(row.shipping_minor) ?? legacyTextToMinor(row.shipping)),
          discount: minorToText(asMinor(row.discount_minor) ?? legacyTextToMinor(row.discount)),
          taxSettings: row.tax_settings,
        });
      } catch (error) {
        if (error instanceof InvoiceInputError) fail(error.code, 400);
        throw error;
      }
      const token = row.verification_token || newVerificationToken();
      const tokenHash = await sha256Hex(token);
      const stamp = now();
      const dueAt = row.due_at || addDaysISO(profile.defaultDueDays);
      const status = derivedPaidStatus(computed.amounts.totalMinor, 0, dueAt, true, false);
      const patch = {
        profile_key: profile.profileKey,
        currency: row.currency ?? profile.currency,
        tax_settings: taxSnapshot(computed.taxSettings, computed.taxBreakdown),
        issuer: publicIssuer(profile),
        items: computed.items,
        subtotal: minorToText(computed.amounts.subtotalMinor),
        shipping: minorToText(computed.amounts.shippingMinor),
        discount: minorToText(computed.amounts.discountMinor),
        total: minorToText(computed.amounts.totalMinor),
        subtotal_minor: computed.amounts.subtotalMinor,
        discount_minor: computed.amounts.discountMinor,
        shipping_minor: computed.amounts.shippingMinor,
        tax_minor: computed.amounts.taxMinor,
        total_minor: computed.amounts.totalMinor,
        amount_paid_minor: 0,
        status,
        due_at: dueAt,
        issued_at: row.issued_at || stamp,
        finalized_at: stamp,
        verification_token: token,
        verification_token_hash: tokenHash,
        updated_by: user.email,
        updated_at: stamp,
      };
      const updated = rows(await db.from(TABLE)
        .update(patch).eq("id", id).eq("finalized_at", null).select(COLUMNS));
      if (!updated?.length) fail("invoice_immutable", 409);
      await recordEvent(id, "finalized", user.email, {
        totalMinor: patch.total_minor,
        taxMinor: patch.tax_minor,
        currency: patch.currency,
      });
      return json({ invoice: serializeManual(updated[0], profile, { includeToken: true }) });
    });
  }

  function derivedPaidStatus(totalMinor, paidMinor, dueAt, finalized, cancelled) {
    return deriveStatus({ finalized, cancelled, dueAt, totalMinor, paidMinor }, todayISO());
  }

  async function adminPayment(ctx, id) {
    const { user } = await requireAdmin(ctx);
    const body = await input(requestOf(ctx));
    return recordPayment({
      invoiceId: id,
      amountMinorRaw: body?.amountMinor !== undefined ? body.amountMinor : body?.amount,
      method: body?.method,
      reference: optionalField(body?.reference, 120),
      note: optionalField(body?.note, 300),
      idempotencyKey: optionalField(body?.idempotencyKey, 200),
      source: "manual",
      actor: user.email,
      provider: null,
      providerEventId: null,
    });
  }

  async function recordPayment({ invoiceId, amountMinorRaw, method, reference, note, idempotencyKey, source, actor, provider, providerEventId }) {
    const amountMinor = asMinor(amountMinorRaw, 1_000_000_000);
    if (amountMinor === null || amountMinor <= 0) fail("payment_invalid", 400);
    if (!["bank", "cash", "card", "mobile", "other"].includes(method)) fail("payment_invalid", 400);
    return withLock(invoiceId, async () => {
      const row = await findManual(invoiceId);
      if (!row) fail("not_found", 404);
      if (row.finalized_at == null) fail("invoice_not_finalized", 409);
      if (row.cancelled_at != null) fail("invoice_cancelled", 409);
      const key = idempotencyKey || `manual:${crypto.randomUUID()}`;
      const existing = rows(await db.from(PAYMENTS).select("id").eq("idempotency_key", key).limit(1));
      if (existing?.length) {
        const result = await detail(invoiceId);
        return json({ ...result, replayed: true });
      }
      const paidBefore = effectivePaid(row);
      const totalMinor = asMinor(row.total_minor) ?? legacyTextToMinor(row.total);
      if (amountMinor > Math.max(totalMinor - paidBefore, 0)) fail("payment_exceeds_balance", 409);
      const stamp = now();
      const inserted = rows(await db.from(PAYMENTS)
        .insertIfAbsent({
          id: crypto.randomUUID(),
          invoice_id: invoiceId,
          amount_minor: amountMinor,
          currency: row.currency ?? "USD",
          method,
          reference,
          note,
          source,
          provider,
          provider_event_id: providerEventId,
          idempotency_key: key,
          recorded_by: actor,
          created_at: stamp,
        }, { onConflict: "idempotency_key" })
        .select("id"));
      if (!inserted?.length) {
        const result = await detail(invoiceId);
        return json({ ...result, replayed: true });
      }
      const payments = await paymentsFor(invoiceId);
      const paidMinor = payments.reduce((sum, payment) => sum + (Number(payment.amount_minor) || 0), 0);
      const status = derivedPaidStatus(totalMinor, paidMinor, row.due_at, true, false);
      const patch = {
        amount_paid_minor: paidMinor,
        status,
        paid_at: status === "paid" ? (row.paid_at || stamp) : null,
        updated_at: stamp,
        updated_by: actor || "provider",
      };
      rows(await db.from(TABLE).update(patch).eq("id", invoiceId).select("id"));
      await recordEvent(invoiceId, "payment_recorded", actor || "provider", {
        amountMinor,
        method,
        source,
        balanceDueMinor: Math.max(totalMinor - paidMinor, 0),
        paymentId: inserted[0].id,
      });
      const result = await detail(invoiceId);
      return json(result);
    });
  }

  async function adminCancel(ctx, id) {
    const { user } = await requireAdmin(ctx);
    const body = await input(requestOf(ctx));
    const reason = textField(body?.reason, 3, 300);
    return withLock(id, async () => {
      const row = await findManual(id);
      if (!row) fail("not_found", 404);
      if (row.finalized_at == null) {
        const removed = rows(await db.from(TABLE).delete().eq("id", id).select("id"));
        if (removed?.length) await recordEvent(id, "draft_discarded", user.email, { reason }).catch(() => {});
        return json({ ok: true, discarded: true });
      }
      if (row.cancelled_at != null) fail("invoice_cancelled", 409);
      const stamp = now();
      const updated = rows(await db.from(TABLE).update({
        status: "cancelled",
        cancelled_at: stamp,
        cancel_reason: reason,
        updated_by: user.email,
        updated_at: stamp,
      }).eq("id", id).eq("cancelled_at", null).select(COLUMNS));
      if (!updated?.length) fail("invoice_cancelled", 409);
      await recordEvent(id, "cancelled", user.email, { reason });
      const profile = await loadProfile(row.profile_key);
      return json({ invoice: serializeManual(updated[0], profile, { includeToken: true }) });
    });
  }

  async function adminCorrect(ctx, id) {
    const { user } = await requireAdmin(ctx);
    const body = await input(requestOf(ctx));
    const reason = textField(body?.reason, 3, 300);
    return withLock(id, async () => {
      const row = await findManual(id);
      if (!row) fail("not_found", 404);
      if (row.finalized_at == null) fail("invoice_not_finalized", 409);
      if (row.cancelled_at != null) fail("invoice_cancelled", 409);
      const profile = await loadProfile(row.profile_key);
      const computed = computeInvoice({
        items: Array.isArray(row.items) && row.items.every((item) => item?.description)
          ? row.items
          : normalizeLegacyItems(row.items),
        shipping: minorToText(asMinor(row.shipping_minor) ?? legacyTextToMinor(row.shipping)),
        discount: minorToText(asMinor(row.discount_minor) ?? legacyTextToMinor(row.discount)),
        taxSettings: row.tax_settings,
      });
      const stamp = now();
      const copy = await distinctNumber(profile, (number) => ({
        invoice_number: number,
        profile_key: row.profile_key,
        currency: row.currency ?? profile.currency,
        tax_settings: taxSnapshot(computed.taxSettings, computed.taxBreakdown),
        customer_name: row.customer_name,
        email: row.email,
        phone: row.phone,
        address: row.address,
        items: computed.items,
        subtotal: minorToText(computed.amounts.subtotalMinor),
        shipping: minorToText(computed.amounts.shippingMinor),
        discount: minorToText(computed.amounts.discountMinor),
        total: minorToText(computed.amounts.totalMinor),
        subtotal_minor: computed.amounts.subtotalMinor,
        discount_minor: computed.amounts.discountMinor,
        shipping_minor: computed.amounts.shippingMinor,
        tax_minor: computed.amounts.taxMinor,
        total_minor: computed.amounts.totalMinor,
        amount_paid_minor: 0,
        status: "draft",
        notes: row.notes,
        due_at: row.due_at,
        paid_at: null,
        issued_at: stamp,
        finalized_at: null,
        cancelled_at: null,
        cancel_reason: null,
        corrects_invoice_id: id,
        verification_token: null,
        verification_token_hash: null,
        created_by: user.email,
        updated_by: user.email,
        updated_at: stamp,
      }));
      const cancelReason = `Corrected by ${copy.invoice_number}: ${reason}`.slice(0, 300);
      rows(await db.from(TABLE).update({
        status: "cancelled",
        cancelled_at: stamp,
        cancel_reason: cancelReason,
        updated_by: user.email,
        updated_at: stamp,
      }).eq("id", id).select("id"));
      await recordEvent(id, "corrected", user.email, { reason, replacement: copy.invoice_number });
      await recordEvent(copy.id, "created_as_correction", user.email, { corrected: row.invoice_number });
      return json({ invoice: serializeManual(copy, profile, { includeToken: true }) }, 201);
    });
  }

  async function adminVerificationLink(ctx, id) {
    const { user } = await requireAdmin(ctx);
    return withLock(id, async () => {
      const row = await findManual(id);
      if (!row) fail("not_found", 404);
      if (row.finalized_at == null) fail("invoice_not_finalized", 409);
      if (row.cancelled_at != null) fail("invoice_cancelled", 409);
      if (row.verification_token) {
        const profile = await loadProfile(row.profile_key);
        return json({ invoice: serializeManual(row, profile, { includeToken: true }) });
      }
      const token = newVerificationToken();
      const tokenHash = await sha256Hex(token);
      const updated = rows(await db.from(TABLE).update({
        verification_token: token,
        verification_token_hash: tokenHash,
        updated_by: user.email,
        updated_at: now(),
      }).eq("id", id).select(COLUMNS));
      if (!updated?.length) fail("not_found", 404);
      await recordEvent(id, "verification_link_issued", user.email, null);
      const profile = await loadProfile(row.profile_key);
      return json({ invoice: serializeManual(updated[0], profile, { includeToken: true }) });
    });
  }

  function publicInvoice(row, profile) {
    const invoice = serializeManual(row, profile);
    return {
      invoiceNumber: invoice.invoiceNumber,
      profileKey: invoice.profileKey,
      currency: invoice.currency,
      status: invoice.status,
      finalized: invoice.finalized,
      cancelled: invoice.cancelled,
      issuedAt: invoice.issuedAt,
      dueAt: invoice.dueAt,
      paidAt: invoice.paidAt,
      finalizedAt: invoice.finalizedAt,
      items: invoice.items.map((item) => ({
        description: item.description,
        detail: item.detail,
        quantity: item.quantity,
        totalMinor: item.totalMinor,
      })),
      amounts: invoice.amounts,
      taxSettings: {
        inclusive: invoice.taxSettings.inclusive === true,
        exempt: invoice.taxSettings.exempt === true,
        label: invoice.taxSettings.label ?? "VAT",
      },
      taxBreakdown: invoice.taxBreakdown,
      issuer: invoice.issuer,
    };
  }

  async function publicVerify(ctx, token) {
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) fail("not_found", 404);
    const tokenHash = await sha256Hex(token);
    if (consume) {
      const limit = await consume("invoice_verify", tokenHash, { windowMs: 10 * 60 * 1000, max: 30 });
      if (!limit.allowed) {
        const retryAfter = Math.max(1, Math.ceil((limit.retryAfterMs || 60_000) / 1000));
        return json({ ok: false, error: "rate_limited" }, 429, { "retry-after": String(retryAfter) });
      }
    }
    const found = rows(await db.from(TABLE)
      .select(COLUMNS).eq("verification_token_hash", tokenHash).limit(1));
    if (!found?.length) fail("not_found", 404);
    const row = found[0];
    if (row.finalized_at == null) fail("not_found", 404);
    const profile = await loadProfile(row.profile_key);
    return json({ ok: true, invoice: publicInvoice(row, profile) });
  }

  async function publicByNumber(ctx, number) {
    if (consume) {
      const limit = await consume("invoice_number", number, { windowMs: 10 * 60 * 1000, max: 60 });
      if (!limit.allowed) {
        const retryAfter = Math.max(1, Math.ceil((limit.retryAfterMs || 60_000) / 1000));
        return json({ ok: false, error: "rate_limited" }, 429, { "retry-after": String(retryAfter) });
      }
    }
    let found = rows(await db.from(TABLE).select(COLUMNS).eq("invoice_number", number).limit(1));
    if (found?.length) {
      const row = found[0];
      if (row.finalized_at == null) fail("not_found", 404);
      const profile = await loadProfile(row.profile_key);
      return json({ ok: true, invoice: publicInvoice(row, profile), deprecated: !row.verification_token });
    }
    const order = rows(await db.from(ORDER_TABLE)
      .select("invoice_number,customer_name,email,phone,address,items,subtotal,shipping,discount,total,status,notes,due_at,paid_at,issued_at")
      .eq("invoice_number", number).limit(1));
    if (order?.length) {
      const view = serializeOrder(order[0]);
      return json({
        ok: true,
        deprecated: true,
        invoice: {
          invoiceNumber: view.invoiceNumber,
          currency: view.currency,
          status: view.status,
          issuedAt: view.issuedAt,
          dueAt: view.dueAt,
          items: view.items.map((item) => ({
            description: item.description,
            detail: item.detail,
            quantity: item.quantity,
            totalMinor: item.totalMinor,
          })),
          amounts: view.amounts,
          taxSettings: { inclusive: false, exempt: true, label: "VAT" },
          taxBreakdown: [],
          issuer: publicIssuer(await loadProfile("photographer")),
        },
      });
    }
    fail("not_found", 404);
  }

  async function readRaw(request, limit = 65536) {
    const reader = request.body?.getReader();
    if (!reader) fail("invalid_input", 400);
    let size = 0;
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        fail("payload_too_large", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), bytes };
  }

  async function webhook(ctx) {
    if (!webhookSecret) fail("webhook_unconfigured", 503);
    const { text } = await readRaw(ctx.request);
    const header = ctx.request.headers.get("x-invoice-signature") || "";
    const provided = header.replace(/^sha256=/, "").trim().toLowerCase();
    const expected = await hmacHex(webhookSecret, text);
    if (!constantTimeEqual(provided, expected)) fail("webhook_signature_invalid", 401);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      fail("invalid_input", 400);
    }
    const eventId = textField(body?.eventId ?? body?.id, 1, 200);
    const invoiceNumber = textField(body?.invoiceNumber, 4, 32);
    if (body?.type && body.type !== "payment.succeeded" && body.type !== "invoice.paid") {
      return json({ ok: true, ignored: true });
    }
    const amountMinor = asMinor(body?.amountMinor, 1_000_000_000);
    if (amountMinor === null || amountMinor <= 0) fail("payment_invalid", 400);
    const currency = String(body?.currency ?? "").toUpperCase();
    if (!isCurrency(currency)) fail("payment_invalid", 400);
    const method = ["bank", "cash", "card", "mobile", "other"].includes(body?.method) ? body.method : "other";
    const reference = optionalField(body?.reference, 120);
    const provider = optionalField(body?.provider, 40);

    const found = rows(await db.from(TABLE).select(COLUMNS).eq("invoice_number", invoiceNumber).limit(1));
    if (!found?.length) fail("not_found", 404);
    const row = found[0];
    if ((row.currency ?? "USD") !== currency) fail("payment_invalid", 400);
    if (row.finalized_at == null) fail("invoice_not_finalized", 409);
    if (row.cancelled_at != null) fail("invoice_cancelled", 409);

    const result = await recordPayment({
      invoiceId: row.id,
      amountMinorRaw: amountMinor,
      method,
      reference,
      note: null,
      idempotencyKey: `provider:${eventId}`.slice(0, 200),
      source: "webhook",
      actor: null,
      provider,
      providerEventId: eventId,
    });
    const payload = await result.json();
    return json({
      ok: true,
      invoiceNumber: row.invoice_number,
      status: payload?.invoice?.status ?? null,
      balanceDueMinor: payload?.invoice?.amounts?.balanceDueMinor ?? null,
      replayed: payload?.replayed === true,
    });
  }

  function requestOf(ctx) {
    return ctx.request;
  }

  const handle = async (ctx, path) => {
    const method = ctx.request.method;

    if (path === "/api/admin/invoices/profiles" && method === "GET") return adminProfiles(ctx);
    const profileMatch = path.match(/^\/api\/admin\/invoices\/profiles\/([a-z_]+)$/);
    if (profileMatch && method === "PUT") return adminSaveProfile(ctx, profileMatch[1]);

    if (path === "/api/admin/invoices" && method === "GET") return adminList(ctx);
    if (path === "/api/admin/invoices" && method === "POST") return adminCreate(ctx);

    const detailMatch = path.match(/^\/api\/admin\/invoices\/([0-9a-f-]{36})$/);
    if (detailMatch) {
      if (method === "GET") return adminDetail(ctx, detailMatch[1]);
      if (method === "PATCH") return adminPatch(ctx, detailMatch[1]);
    }
    const actionMatch = path.match(/^\/api\/admin\/invoices\/([0-9a-f-]{36})\/(finalize|payments|cancel|correct|verification-link)$/);
    if (actionMatch && method === "POST") {
      const [, id, action] = actionMatch;
      if (action === "finalize") return adminFinalize(ctx, id);
      if (action === "payments") return adminPayment(ctx, id);
      if (action === "cancel") return adminCancel(ctx, id);
      if (action === "correct") return adminCorrect(ctx, id);
      if (action === "verification-link") return adminVerificationLink(ctx, id);
    }

    const verifyMatch = path.match(/^\/api\/invoices\/verify\/([A-Za-z0-9_-]{32,64})$/);
    if (verifyMatch && method === "GET") return publicVerify(ctx, verifyMatch[1]);

    const numberMatch = path.match(/^\/api\/invoices\/(INV-[A-Z0-9-]{4,24})$/);
    if (numberMatch && method === "GET") return publicByNumber(ctx, numberMatch[1]);

    if (path === "/api/webhooks/invoice-payments" && method === "POST") return webhook(ctx);

    return null;
  };

  return async (ctx, path) => {
    try {
      return await handle(ctx, path);
    } catch (error) {
      if (error instanceof InvoiceInputError) fail(error.code, 400);
      throw error;
    }
  };
}
