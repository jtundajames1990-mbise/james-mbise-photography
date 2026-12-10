// Invoice arithmetic, validation and token helpers.
//
// Every amount is an integer number of minor units (hundredths). Floats only
// appear while computing a single rounded value; they never accumulate.
// The same rules are mirrored in lib/invoice.ts for the admin preview, and
// dev/invoice-tax-test.mjs compares both implementations.

export const INVOICE_STATUSES = ["draft", "pending", "partially_paid", "paid", "overdue", "cancelled"];
export const PAYMENT_METHODS = ["bank", "cash", "card", "mobile", "other"];
export const LEGACY_STATUS = { issued: "pending", sent: "pending", paid: "paid", void: "cancelled", draft: "draft" };

export const LIMITS = {
  items: 25,
  qty: 999,
  unitPriceMinor: 100_000_000, // 1,000,000.00
  shippingMinor: 1_000_000_000,
  discountMinor: 1_000_000_000,
  amountMinor: 1_000_000_000,
  rateBp: 10_000,
};

export const DEFAULT_PROFILES = {
  photographer: {
    profileKey: "photographer",
    businessName: "James Mbise Photographer",
    logoUrl: null,
    email: "hello@jamesmbise.photo",
    phone: "+255 747 534 320",
    website: "https://james-photography-8twh6hazued.qoder.website",
    address: "Arusha, Tanzania",
    footerNote: "Fine-art wildlife photography, printed and signed in Arusha.",
    paymentInstructions:
      "Bank transfer in USD. Contact the studio at hello@jamesmbise.photo for current account details.",
    currency: "USD",
    invoicePrefix: "INV",
    defaultDueDays: 14,
    taxLabel: "VAT",
    defaultTaxRateBp: 0,
    taxInclusive: false,
    shippingTaxable: false,
    defaultNotes: null,
  },
  safari_store: {
    profileKey: "safari_store",
    businessName: "Safari Store",
    logoUrl: null,
    email: "hello@jamesmbise.photo",
    phone: "+255 747 534 320",
    website: "https://james-photography-8twh6hazued.qoder.website",
    address: "Arusha, Tanzania",
    footerNote: "Take the Wild With You.",
    paymentInstructions:
      "Bank transfer or mobile money in TZS. Contact the store for current payment details.",
    currency: "TZS",
    invoicePrefix: "INV-SS",
    defaultDueDays: 7,
    taxLabel: "VAT",
    defaultTaxRateBp: 1800,
    taxInclusive: true,
    shippingTaxable: false,
    defaultNotes: null,
  },
};

export const PROFILE_KEYS = Object.keys(DEFAULT_PROFILES);
const CURRENCY_RE = /^[A-Z]{3}$/;
const MONEY_RE = /^\d{1,9}(\.\d{1,2})?$/;

export class InvoiceInputError extends Error {
  constructor(code = "invalid_input") {
    super(code);
    this.name = "InvoiceInputError";
    this.code = code;
  }
}

const roundHalfUp = (value) => Math.floor(value + 0.5);
const isSafeMinor = (value) => Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

export function isCurrency(value) {
  return typeof value === "string" && CURRENCY_RE.test(value);
}

// Accepts "120", "120.5", 120.5 or "1,200" is rejected on purpose: typed input
// must be unambiguous. Returns integer minor units or null.
export function moneyToMinor(value, max = LIMITS.amountMinor) {
  let number = null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    number = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    if (MONEY_RE.test(trimmed)) {
      number = trimmed.includes(".") ? Number(trimmed) : Number(trimmed);
    } else {
      return null;
    }
  } else {
    return null;
  }
  if (!Number.isFinite(number) || number < 0) return null;
  if (typeof value === "number" && Math.abs(number * 100 - Math.round(number * 100)) > 1e-6) return null;
  const minor = roundHalfUp(number * 100);
  if (!isSafeMinor(minor) || minor > max) return null;
  return minor;
}

export function minorToText(minor) {
  return (minor / 100).toFixed(2);
}

export function textField(value, min, max, code = "invalid_input") {
  if (typeof value !== "string") throw new InvoiceInputError(code);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw new InvoiceInputError(code);
  return trimmed;
}

export function optionalField(value, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvoiceInputError("invalid_input");
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (trimmed.length > max) throw new InvoiceInputError("invalid_input");
  return trimmed;
}

export function emailField(value) {
  const email = textField(value, 3, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvoiceInputError("invalid_input");
  return email.toLowerCase();
}

export function phoneField(value) {
  if (value === undefined || value === null || value === "") return null;
  const phone = textField(value, 5, 40);
  if (!/^[+0-9][0-9 ()-]{4,38}$/.test(phone)) throw new InvoiceInputError("invalid_input");
  return phone;
}

// Rates arrive as basis points (0..10000). The admin UI converts 18%, 18.5% etc.
export function rateBpField(value) {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(number) || number < 0 || number > LIMITS.rateBp) {
    throw new InvoiceInputError("invalid_input");
  }
  return number;
}

export function normalizeTaxSettings(raw, profile = DEFAULT_PROFILES.photographer) {
  const source = raw && typeof raw === "object" ? raw : {};
  const pick = (key, fallback) => (source[key] === undefined ? fallback : source[key]);
  const inclusive = pick("inclusive", profile.taxInclusive === true) === true;
  const exempt = pick("exempt", false) === true;
  const shippingTaxable = pick("shippingTaxable", profile.shippingTaxable === true) === true;
  const label = optionalField(pick("label", profile.taxLabel), 20) || "VAT";
  // `defaultRateBp` is what normalizeTaxSettings returns, so accepting it as an
  // alias keeps stored settings round-trip stable when they are re-normalized.
  const rateRaw = source.rateBp !== undefined ? source.rateBp
    : source.defaultRateBp !== undefined ? source.defaultRateBp
    : (profile.defaultTaxRateBp ?? 0);
  const defaultRateBp = exempt ? 0 : rateBpField(rateRaw);
  return { inclusive, exempt, shippingTaxable, label, defaultRateBp };
}

export function normalizeItems(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > LIMITS.items) {
    throw new InvoiceInputError("invalid_input");
  }
  return raw.map((item) => {
    if (!item || typeof item !== "object") throw new InvoiceInputError("invalid_input");
    const description = textField(item.description ?? item.title, 1, 160);
    const detail = optionalField(item.detail, 160);
    const quantity = typeof item.quantity === "string" && item.quantity.trim() !== ""
      ? Number(item.quantity) : (item.quantity ?? item.qty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > LIMITS.qty) {
      throw new InvoiceInputError("invalid_input");
    }
    // Stored lines carry integer minor units; freshly typed lines carry a
    // decimal amount. Never scale an already-minor value twice.
    let unitPriceMinor;
    if (item.unitPriceMinor !== undefined && item.unitPriceMinor !== null) {
      const raw = typeof item.unitPriceMinor === "string" ? Number(item.unitPriceMinor) : item.unitPriceMinor;
      if (!Number.isInteger(raw) || raw < 0 || raw > LIMITS.unitPriceMinor) {
        throw new InvoiceInputError("invalid_input");
      }
      unitPriceMinor = raw;
    } else {
      unitPriceMinor = moneyToMinor(item.unitPrice, LIMITS.unitPriceMinor);
    }
    if (unitPriceMinor === null || unitPriceMinor === undefined) throw new InvoiceInputError("invalid_input");
    const taxable = item.taxable === undefined ? true : item.taxable === true;
    let taxRateBp = null;
    if (item.taxRateBp !== undefined && item.taxRateBp !== null && item.taxRateBp !== "") {
      taxRateBp = rateBpField(item.taxRateBp);
    }
    const catalogProductId = optionalField(item.catalogProductId, 120);
    return { description, detail, quantity, unitPriceMinor, taxable, taxRateBp, catalogProductId };
  });
}

// Largest-remainder allocation keeps the sum exact and independent of order.
function allocateDiscount(discountMinor, weights) {
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (discountMinor <= 0 || sum <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (discountMinor * weight) / sum);
  const shares = exact.map((value) => Math.floor(value));
  let left = discountMinor - shares.reduce((total, value) => total + value, 0);
  const order = exact
    .map((value, index) => ({ fraction: value - Math.floor(value), index }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let slot = 0; left > 0 && slot < order.length; slot += 1) {
    shares[order[slot].index] += 1;
    left -= 1;
  }
  return shares;
}

export function computeInvoice({ items: rawItems, shipping, discount, taxSettings }) {
  const items = normalizeItems(rawItems);
  const shippingMinor = moneyToMinor(shipping === undefined ? "0" : shipping, LIMITS.shippingMinor);
  const discountMinor = moneyToMinor(discount === undefined ? "0" : discount, LIMITS.discountMinor);
  if (shippingMinor === null || discountMinor === null) throw new InvoiceInputError("invalid_input");

  const settings = normalizeTaxSettings(taxSettings);
  const gross = items.map((item) => item.unitPriceMinor * item.quantity);
  const subtotalMinor = gross.reduce((total, value) => total + value, 0);
  if (!isSafeMinor(subtotalMinor)) throw new InvoiceInputError("invalid_input");
  if (discountMinor > subtotalMinor) throw new InvoiceInputError("invalid_input");

  const discountShares = allocateDiscount(discountMinor, gross);
  const buckets = new Map();
  const lines = items.map((item, index) => {
    const rateBp = settings.exempt || !item.taxable
      ? 0
      : (item.taxRateBp === null ? settings.defaultRateBp : item.taxRateBp);
    const base = gross[index] - discountShares[index];
    let taxMinor = 0;
    let netMinor = base;
    if (rateBp > 0) {
      if (settings.inclusive) {
        taxMinor = roundHalfUp((base * rateBp) / (10_000 + rateBp));
        netMinor = base - taxMinor;
      } else {
        taxMinor = roundHalfUp((base * rateBp) / 10_000);
        netMinor = base;
      }
      const bucket = buckets.get(rateBp) || { rateBp, taxableMinor: 0, taxMinor: 0 };
      bucket.taxableMinor += netMinor;
      bucket.taxMinor += taxMinor;
      buckets.set(rateBp, bucket);
    }
    return {
      description: item.description,
      detail: item.detail,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      taxable: item.taxable,
      taxRateBp: rateBp,
      catalogProductId: item.catalogProductId,
      subtotalMinor: gross[index],
      discountMinor: discountShares[index],
      taxMinor,
      totalMinor: settings.inclusive ? base : base + taxMinor,
    };
  });

  let shippingTaxMinor = 0;
  if (shippingMinor > 0 && settings.shippingTaxable && !settings.exempt && settings.defaultRateBp > 0) {
    const rateBp = settings.defaultRateBp;
    const bucket = buckets.get(rateBp) || { rateBp, taxableMinor: 0, taxMinor: 0 };
    if (settings.inclusive) {
      shippingTaxMinor = roundHalfUp((shippingMinor * rateBp) / (10_000 + rateBp));
      bucket.taxableMinor += shippingMinor - shippingTaxMinor;
    } else {
      shippingTaxMinor = roundHalfUp((shippingMinor * rateBp) / 10_000);
      bucket.taxableMinor += shippingMinor;
    }
    bucket.taxMinor += shippingTaxMinor;
    buckets.set(rateBp, bucket);
  }

  const taxMinor = lines.reduce((total, line) => total + line.taxMinor, 0) + shippingTaxMinor;
  const totalMinor = settings.inclusive
    ? subtotalMinor - discountMinor + shippingMinor
    : subtotalMinor - discountMinor + shippingMinor + taxMinor;
  if (!isSafeMinor(totalMinor)) throw new InvoiceInputError("invalid_input");

  return {
    items: lines,
    taxSettings: settings,
    amounts: {
      subtotalMinor,
      discountMinor,
      shippingMinor,
      taxMinor,
      totalMinor,
      amountPaidMinor: 0,
      balanceDueMinor: totalMinor,
    },
    taxBreakdown: [...buckets.values()].sort((a, b) => a.rateBp - b.rateBp),
  };
}

export function todayISO(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateField(value, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new InvoiceInputError("invalid_input");
    return null;
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InvoiceInputError("invalid_input");
  }
  const parsed = Date.parse(`${value}T12:00:00Z`);
  if (!Number.isFinite(parsed)) throw new InvoiceInputError("invalid_input");
  return value;
}

export function addDaysISO(days, from = new Date()) {
  const date = new Date(from.getTime());
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

// `row` is a manual_invoices record; `paidMinor` is the effective paid total.
export function deriveStatus({ finalized, cancelled, dueAt, totalMinor, paidMinor }, today = todayISO()) {
  if (cancelled) return "cancelled";
  if (!finalized) return "draft";
  if (paidMinor >= totalMinor) return "paid";
  if (paidMinor > 0) return "partially_paid";
  if (dueAt && dueAt < today) return "overdue";
  return "pending";
}

const NUMBER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => NUMBER_ALPHABET[byte % NUMBER_ALPHABET.length]).join("");
}

export function makeInvoiceNumber(prefix = "INV") {
  return `${prefix}-${randomCode(8)}`;
}

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function newVerificationToken() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(secret, payload) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}
