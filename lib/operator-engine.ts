// Browser mirror of functions/operator-engine.mjs. Both copies are exercised by
// dev/operator-engine-test.mjs, which fails if their arithmetic ever diverges.

export const ITINERARY_STATUSES = [
  "draft",
  "ready",
  "issued",
  "changes_requested",
  "accepted",
  "declined",
  "booking_pending",
  "confirmed",
  "completed",
  "cancelled",
] as const;

export const TRAVEL_STYLES = [
  "luxury",
  "mid-range",
  "budget",
  "camping",
  "private",
  "group",
  "family",
  "honeymoon",
  "photography",
  "adventure",
  "cultural",
  "custom",
] as const;

export const COST_CATEGORIES = [
  "accommodation",
  "park_fees",
  "vehicle",
  "guide",
  "meals",
  "activities",
  "transfers",
  "flights",
  "supplier",
  "insurance",
  "taxes",
  "other",
] as const;

export const COST_UNITS = [
  "per_person",
  "per_adult",
  "per_child",
  "per_room_night",
  "per_single_room_night",
  "per_vehicle_day",
  "per_activity",
  "per_group",
  "per_trip",
  "custom",
] as const;

export const LIBRARY_KINDS = [
  "destination",
  "activity",
  "accommodation",
  "transport",
  "vehicle",
  "guide",
  "experience",
] as const;

export const BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled"] as const;

export type CostCategory = (typeof COST_CATEGORIES)[number];
export type CostUnit = (typeof COST_UNITS)[number];
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export type ItineraryStatus = (typeof ITINERARY_STATUSES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type TravelStyle = (typeof TRAVEL_STYLES)[number];

export type TaxItem = {
  id: string;
  label: string;
  kind: "percent" | "fixed" | "per_person";
  rateBp: number;
  amount: number;
};

export type QuoteSettings = {
  mode: "markup" | "margin";
  markupBp: number;
  marginBp: number;
  childFactorBp: number;
  taxMode: "exclusive" | "inclusive";
  taxes: TaxItem[];
  discount: { kind: "none" | "percent" | "fixed"; valueBp: number; amount: number; label: string };
  deposit: { kind: "percent" | "fixed"; valueBp: number; amount: number };
  rounding: "none" | "nearest" | "nearest_5" | "nearest_10" | "up";
  override: { total: number; reason: string; by: string | null; at: string | null } | null;
  conversion: { from: string; to: string; rate: number; asOf: string | null } | null;
};

export type CostInput = {
  id?: string;
  category?: string;
  label?: string;
  unit?: string;
  qty?: number;
  unitPrice?: number;
  optional?: boolean;
  supplier?: string;
  notes?: string;
  taxable?: boolean;
  dayId?: string | null;
};

export type QuoteInput = {
  currency?: string;
  adults?: number;
  children?: number;
  days?: number;
  nights?: number;
  rooms?: number;
  singleRooms?: number;
  vehicles?: number;
  costs?: CostInput[];
  pricing?: Partial<QuoteSettings> & {
    taxes?: Partial<TaxItem>[];
    discount?: Partial<QuoteSettings["discount"]>;
    deposit?: Partial<QuoteSettings["deposit"]>;
    override?: Partial<NonNullable<QuoteSettings["override"]>> | null;
    conversion?: Partial<NonNullable<QuoteSettings["conversion"]>> | null;
  };
};

export type QuoteLine = {
  id: string;
  category: string;
  label: string;
  unit: string;
  qty: number;
  unitPrice: number;
  multiplier: number;
  total: number;
  optional: boolean;
  supplier: string;
  notes: string;
  taxable: boolean;
  dayId: string | null;
};

export type QuoteWarning = { code: string; message: string };

export type QuoteResult = {
  currency: string;
  adults: number;
  children: number;
  totalTravelers: number;
  childFactorBp: number;
  rooms: number;
  singleRooms: number;
  vehicles: number;
  days: number;
  nights: number;
  costs: QuoteLine[];
  costSubtotal: number;
  optionalCostSubtotal: number;
  sellingBeforeDiscount: number;
  discountAmount: number;
  sellingAfterDiscount: number;
  taxMode: "exclusive" | "inclusive";
  taxes: TaxItem[];
  taxesTotal: number;
  includedTax: number;
  revenueBeforeTax: number;
  clientTotal: number;
  costPerTraveler: number;
  sellingPerTraveler: number;
  grossProfit: number;
  marginBp: number;
  markupBpActual: number;
  target: { mode: "markup" | "margin"; markupBp: number; marginBp: number; priceFactor: number };
  depositAmount: number;
  balanceDue: number;
  optionalServices: {
    id: string;
    label: string;
    category: string;
    unit: string;
    price: number;
    perPerson: number;
  }[];
  override: QuoteSettings["override"];
  conversion: { from: string; to: string; rate: number; asOf: string | null; total: number } | null;
  rounding: QuoteSettings["rounding"];
  settings: QuoteSettings;
  warnings: QuoteWarning[];
};

export const DEFAULT_QUOTE_SETTINGS: QuoteSettings = {
  mode: "markup",
  markupBp: 2500,
  marginBp: 2000,
  childFactorBp: 10000,
  taxMode: "exclusive",
  taxes: [],
  discount: { kind: "none", valueBp: 0, amount: 0, label: "" },
  deposit: { kind: "percent", valueBp: 2000, amount: 0 },
  rounding: "none",
  override: null,
  conversion: null,
};

export type Role = "owner" | "manager" | "agent" | "viewer";

export const ROLE_RANK: Record<Role, number> = { viewer: 0, agent: 1, manager: 2, owner: 3 };

export function rolePermissions(role: Role) {
  const rank = ROLE_RANK[role] ?? 0;
  return {
    role,
    view: rank >= 0,
    write: rank >= 1,
    issue: rank >= 1,
    manageMoney: rank >= 2,
    manageLibrary: rank >= 1,
    manageSettings: rank >= 3,
    manageTeam: rank >= 3,
    delete: rank >= 2,
  };
}

const roundTo = (value: number, step: number) => (step > 0 ? Math.round(value / step) * step : value);

export function round2(value: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

export function clampNumber(value: number, min: number, max: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

export function deriveDuration(startDate: string, endDate: string) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return { days: 0, nights: 0, valid: false };
  }
  const days = Math.round((end - start) / 86400000) + 1;
  return { days, nights: Math.max(0, days - 1), valid: true };
}

export function dayDate(startDate: string, index: number) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  if (!Number.isFinite(start)) return "";
  const date = new Date(start + Math.max(0, Number(index) || 0) * 86400000);
  return date.toISOString().slice(0, 10);
}

export function shiftDate(date: string, days: number) {
  const start = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(start)) return "";
  return new Date(start + Number(days) * 86400000).toISOString().slice(0, 10);
}

export const addDaysToDate = shiftDate;

export function nightsBetween(startDate: string, endDate: string) {
  return deriveDuration(startDate, endDate).nights;
}

export function makeReference(prefix = "TRL") {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let index = 0; index < 6; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  let body = "";
  for (let index = 0; index < 6; index += 1) body += alphabet[bytes[index] % alphabet.length];
  return `${String(prefix || "TRL").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "TRL"}-${body}`;
}

function numberOr(value: unknown, fallback: number) {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : fallback;
}

export function normalizeQuoteSettings(input: unknown): QuoteSettings {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const mode = source.mode === "margin" ? "margin" : "markup";
  const taxMode = source.taxMode === "inclusive" ? "inclusive" : "exclusive";
  const taxInput = Array.isArray(source.taxes) ? source.taxes.slice(0, 12) : [];
  const taxes: TaxItem[] = taxInput.map((tax, index) => {
    const item = (tax && typeof tax === "object" ? tax : {}) as Record<string, unknown>;
    return {
      id: typeof item.id === "string" ? item.id : `tax-${index + 1}`,
      label: typeof item.label === "string" ? item.label : "Tax",
      kind: ["percent", "fixed", "per_person"].includes(String(item.kind))
        ? (item.kind as TaxItem["kind"])
        : "percent",
      rateBp: Math.round(clampNumber(numberOr(item.rateBp, 0), 0, 10000)),
      amount: round2(clampNumber(numberOr(item.amount, 0), 0, 1000000000)),
    };
  });
  const discountInput = (source.discount && typeof source.discount === "object" ? source.discount : {}) as Record<string, unknown>;
  const discountKind = ["none", "percent", "fixed"].includes(String(discountInput.kind))
    ? (discountInput.kind as QuoteSettings["discount"]["kind"])
    : "none";
  const depositInput = (source.deposit && typeof source.deposit === "object" ? source.deposit : {}) as Record<string, unknown>;
  const depositKind = depositInput.kind === "fixed" ? "fixed" : "percent";
  const rounding = (["none", "nearest", "nearest_5", "nearest_10", "up"] as const).includes(
    source.rounding as QuoteSettings["rounding"],
  )
    ? (source.rounding as QuoteSettings["rounding"])
    : "none";
  const overrideInput = (source.override && typeof source.override === "object" ? source.override : null) as Record<string, unknown> | null;
  const override = overrideInput && numberOr(overrideInput.total, 0) > 0
    ? {
        total: round2(clampNumber(numberOr(overrideInput.total, 0), 0, 1000000000000)),
        reason: typeof overrideInput.reason === "string" ? overrideInput.reason.slice(0, 500) : "",
        by: typeof overrideInput.by === "string" ? overrideInput.by : null,
        at: typeof overrideInput.at === "string" ? overrideInput.at : null,
      }
    : null;
  const conversionInput = (source.conversion && typeof source.conversion === "object" ? source.conversion : null) as Record<string, unknown> | null;
  const conversion = conversionInput && typeof conversionInput.to === "string" && numberOr(conversionInput.rate, 0) > 0
    ? {
        from: typeof conversionInput.from === "string" ? conversionInput.from : "",
        to: conversionInput.to.toUpperCase().slice(0, 3),
        rate: round2(numberOr(conversionInput.rate, 1)),
        asOf: typeof conversionInput.asOf === "string" ? conversionInput.asOf : null,
      }
    : null;

  return {
    mode,
    markupBp: Math.round(clampNumber(numberOr(source.markupBp, 0), 0, 100000)),
    marginBp: Math.round(clampNumber(numberOr(source.marginBp, 0), 0, 9999)),
    childFactorBp: Math.round(clampNumber(numberOr(source.childFactorBp, 10000), 0, 10000)),
    taxMode,
    taxes,
    discount: {
      kind: discountKind,
      valueBp: Math.round(clampNumber(numberOr(discountInput.valueBp, 0), 0, 10000)),
      amount: round2(clampNumber(numberOr(discountInput.amount, 0), 0, 1000000000000)),
      label: typeof discountInput.label === "string" ? discountInput.label.slice(0, 120) : "",
    },
    deposit: {
      kind: depositKind,
      valueBp: Math.round(clampNumber(numberOr(depositInput.valueBp, 0), 0, 10000)),
      amount: round2(clampNumber(numberOr(depositInput.amount, 0), 0, 1000000000000)),
    },
    rounding,
    override,
    conversion,
  };
}

type CostContext = {
  adults: number;
  children: number;
  travelerUnits: number;
  rooms: number;
  singleRooms: number;
  nights: number;
  days: number;
  vehicles: number;
};

function costMultiplier(unit: string, context: CostContext) {
  switch (unit) {
    case "per_person":
      return context.travelerUnits;
    case "per_adult":
      return context.adults;
    case "per_child":
      return context.children;
    case "per_room_night":
      return context.rooms * context.nights;
    case "per_single_room_night":
      return context.singleRooms * context.nights;
    case "per_vehicle_day":
      return context.vehicles * context.days;
    default:
      return 1;
  }
}

function applyRounding(value: number, mode: QuoteSettings["rounding"]) {
  if (mode === "nearest") return Math.round(value);
  if (mode === "nearest_5") return roundTo(value, 5);
  if (mode === "nearest_10") return roundTo(value, 10);
  if (mode === "up") return Math.ceil(value);
  return round2(value);
}

export function computeQuote(input: QuoteInput = {}): QuoteResult {
  const source = (input && typeof input === "object" ? input : {}) as QuoteInput;
  const currency = typeof source.currency === "string" && source.currency.trim()
    ? source.currency.trim().toUpperCase().slice(0, 3)
    : "USD";
  const adults = Math.round(clampNumber(source.adults ?? 0, 0, 60));
  const children = Math.round(clampNumber(source.children ?? 0, 0, 30));
  const totalTravelers = Math.max(1, adults + children);
  const settings = normalizeQuoteSettings(source.pricing);
  const childFactor = settings.childFactorBp / 10000;
  const days = Math.max(1, Math.round(clampNumber(numberOr(source.days, 1), 1, 90)));
  const nights = Math.max(0, Math.round(clampNumber(numberOr(source.nights, days - 1), 0, 89)));
  const rooms = Math.max(1, Math.round(clampNumber(numberOr(source.rooms, 0), 0, 60)) || Math.max(1, Math.ceil(totalTravelers / 2)));
  const singleRooms = Math.max(0, Math.round(clampNumber(numberOr(source.singleRooms, 0), 0, 60)));
  const vehicles = Math.max(0, Math.round(clampNumber(numberOr(source.vehicles, 1), 0, 30)));
  const travelerUnits = adults + children * childFactor;
  const context: CostContext = { adults, children, travelerUnits, rooms, singleRooms, nights, days, vehicles };
  const rawCosts = Array.isArray(source.costs) ? source.costs.slice(0, 240) : [];
  const warnings: QuoteWarning[] = [];

  if (adults + children === 0) warnings.push({ code: "travelers", message: "Add at least one traveller." });
  if (!rawCosts.length) warnings.push({ code: "costs", message: "No cost items have been added yet." });

  const lines: QuoteLine[] = rawCosts.map((cost, index) => {
    const unit = (COST_UNITS as readonly string[]).includes(String(cost?.unit)) ? String(cost.unit) : "per_trip";
    const category = (COST_CATEGORIES as readonly string[]).includes(String(cost?.category)) ? String(cost.category) : "other";
    const qty = round2(clampNumber(cost?.qty ?? 1, 0, 100000));
    const unitPrice = round2(clampNumber(cost?.unitPrice ?? 0, 0, 1000000000000));
    const multiplier = costMultiplier(unit, context);
    const total = round2(qty * unitPrice * multiplier);
    return {
      id: typeof cost?.id === "string" ? cost.id : `cost-${index + 1}`,
      category,
      label: typeof cost?.label === "string" ? cost.label.slice(0, 160) : "Cost item",
      unit,
      qty,
      unitPrice,
      multiplier,
      total,
      optional: cost?.optional === true,
      supplier: typeof cost?.supplier === "string" ? cost.supplier.slice(0, 120) : "",
      notes: typeof cost?.notes === "string" ? cost.notes.slice(0, 500) : "",
      taxable: cost?.taxable !== false,
      dayId: typeof cost?.dayId === "string" ? cost.dayId : null,
    };
  });

  const baseLines = lines.filter((line) => !line.optional);
  const optionalLines = lines.filter((line) => line.optional);
  const costSubtotal = round2(baseLines.reduce((sum, line) => sum + line.total, 0));
  const optionalCostSubtotal = round2(optionalLines.reduce((sum, line) => sum + line.total, 0));

  let priceFactor: number;
  if (settings.mode === "margin") {
    priceFactor = 1 / (1 - settings.marginBp / 10000);
    if (settings.marginBp >= 10000) {
      priceFactor = 1;
      warnings.push({ code: "margin", message: "A 100% margin cannot be priced. The quote uses the cost price." });
    }
  } else {
    priceFactor = 1 + settings.markupBp / 10000;
  }
  const sellingBeforeDiscount = round2(costSubtotal * priceFactor);

  let discountAmount = 0;
  if (settings.discount.kind === "percent" && settings.discount.valueBp > 0) {
    discountAmount = round2((sellingBeforeDiscount * Math.min(10000, settings.discount.valueBp)) / 10000);
  } else if (settings.discount.kind === "fixed" && settings.discount.amount > 0) {
    discountAmount = round2(Math.min(settings.discount.amount, sellingBeforeDiscount));
  }
  if (discountAmount > 0 && settings.discount.kind === "fixed" && settings.discount.amount > sellingBeforeDiscount) {
    warnings.push({ code: "discount", message: "The discount is larger than the selling price and was capped." });
  }
  const sellingAfterDiscount = round2(Math.max(0, sellingBeforeDiscount - discountAmount));

  const taxes: TaxItem[] = settings.taxes.map((tax) => {
    let amount = 0;
    if (tax.kind === "percent") amount = round2((sellingAfterDiscount * Math.min(10000, tax.rateBp)) / 10000);
    else if (tax.kind === "per_person") amount = round2(tax.amount * totalTravelers);
    else amount = round2(tax.amount);
    return { id: tax.id, label: tax.label, kind: tax.kind, rateBp: tax.rateBp, amount };
  });
  const taxesTotal = round2(taxes.reduce((sum, tax) => sum + tax.amount, 0));

  let clientTotal = settings.taxMode === "inclusive"
    ? sellingAfterDiscount
    : round2(sellingAfterDiscount + taxesTotal);
  let revenueBeforeTax = 0;
  if (settings.taxMode === "inclusive" && taxesTotal > sellingAfterDiscount) {
    warnings.push({ code: "tax_inclusive", message: "Included taxes are larger than the selling price." });
  }

  let roundedTotal = applyRounding(clientTotal, settings.rounding);
  if (settings.override) {
    roundedTotal = round2(settings.override.total);
  }
  clientTotal = roundedTotal;
  revenueBeforeTax = round2(Math.max(0, clientTotal - taxesTotal));
  if (settings.override) {
    if (clientTotal < costSubtotal) {
      warnings.push({ code: "override_loss", message: "The overridden client price is below the trip cost." });
    }
    if (!settings.override.reason) {
      warnings.push({ code: "override_reason", message: "Record a reason for the price override." });
    }
  }

  const grossProfit = round2(revenueBeforeTax - costSubtotal);
  if (costSubtotal > 0 && grossProfit < 0) {
    warnings.push({ code: "loss", message: "The selling price is below the trip cost." });
  }
  const marginBp = revenueBeforeTax > 0 ? Math.round((grossProfit / revenueBeforeTax) * 10000) : 0;
  const markupBpActual = costSubtotal > 0 ? Math.round((grossProfit / costSubtotal) * 10000) : 0;

  let depositAmount = 0;
  if (settings.deposit.kind === "fixed") {
    depositAmount = round2(Math.min(settings.deposit.amount, clientTotal));
  } else {
    depositAmount = round2((clientTotal * Math.min(10000, settings.deposit.valueBp)) / 10000);
  }
  const balanceDue = round2(Math.max(0, clientTotal - depositAmount));

  const optionalServices = optionalLines.map((line) => {
    const price = round2(line.total * priceFactor);
    return {
      id: line.id,
      label: line.label,
      category: line.category,
      unit: line.unit,
      price,
      perPerson: round2(price / totalTravelers),
    };
  });

  const conversion = settings.conversion
    ? { ...settings.conversion, total: round2(clientTotal * settings.conversion.rate) }
    : null;

  return {
    currency,
    adults,
    children,
    totalTravelers,
    childFactorBp: settings.childFactorBp,
    rooms,
    singleRooms,
    vehicles,
    days,
    nights,
    costs: lines,
    costSubtotal,
    optionalCostSubtotal,
    sellingBeforeDiscount,
    discountAmount,
    sellingAfterDiscount,
    taxMode: settings.taxMode,
    taxes,
    taxesTotal,
    includedTax: settings.taxMode === "inclusive" ? taxesTotal : 0,
    revenueBeforeTax,
    clientTotal,
    costPerTraveler: round2(costSubtotal / totalTravelers),
    sellingPerTraveler: round2(clientTotal / totalTravelers),
    grossProfit,
    marginBp,
    markupBpActual,
    target: {
      mode: settings.mode,
      markupBp: settings.markupBp,
      marginBp: settings.marginBp,
      priceFactor: round2(priceFactor * 10000),
    },
    depositAmount,
    balanceDue,
    optionalServices,
    override: settings.override,
    conversion,
    rounding: settings.rounding,
    settings,
    warnings,
  };
}

export function paymentStatusFor(total: number, deposit: number, paid: number) {
  const amount = round2(Math.max(0, Number(total) || 0));
  const paidAmount = round2(Math.max(0, Number(paid) || 0));
  if (amount <= 0) return "paid";
  if (paidAmount >= amount - 0.005) return "paid";
  if (paidAmount > 0) return "part_paid";
  if (Number(deposit) > 0) return "deposit_due";
  return "unpaid";
}

export function bookingTransitionAllowed(from: string, to: string) {
  const map: Record<string, string[]> = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
  };
  return (map[from] || []).includes(to);
}

export function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === "TZS" ? "en-TZ" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: Math.abs(Number(value) || 0) % 1 === 0 ? 0 : 2,
    }).format(Number(value) || 0);
  } catch {
    return `${currency} ${round2(Number(value) || 0).toLocaleString()}`;
  }
}

export function labelOf(value: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
