// Pure itinerary maths shared by the Function and mirrored in lib/operator-engine.ts.
// Keeping it free of I/O lets the pricing, date and workflow rules be tested
// directly, and lets the browser render an identical quote while an operator types.

export const ITINERARY_STATUSES = [
  'draft',
  'ready',
  'issued',
  'changes_requested',
  'accepted',
  'declined',
  'booking_pending',
  'confirmed',
  'completed',
  'cancelled',
];

export const TRAVEL_STYLES = [
  'luxury',
  'mid-range',
  'budget',
  'camping',
  'private',
  'group',
  'family',
  'honeymoon',
  'photography',
  'adventure',
  'cultural',
  'custom',
];

export const COST_CATEGORIES = [
  'accommodation',
  'park_fees',
  'vehicle',
  'guide',
  'meals',
  'activities',
  'transfers',
  'flights',
  'supplier',
  'insurance',
  'taxes',
  'other',
];

export const COST_UNITS = [
  'per_person',
  'per_adult',
  'per_child',
  'per_room_night',
  'per_single_room_night',
  'per_vehicle_day',
  'per_activity',
  'per_group',
  'per_trip',
  'custom',
];

export const LIBRARY_KINDS = [
  'destination',
  'activity',
  'accommodation',
  'transport',
  'vehicle',
  'guide',
  'experience',
];

export const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
export const PAYMENT_STATUSES = ['unpaid', 'deposit_due', 'part_paid', 'paid', 'refunded'];
export const PROPOSAL_EVENT_TYPES = [
  'viewed',
  'change_requested',
  'comment',
  'accepted',
  'declined',
  'travelers',
];

export const ROLES = ['owner', 'manager', 'agent', 'viewer'];
export const ROLE_RANK = { viewer: 0, agent: 1, manager: 2, owner: 3 };

export function rolePermissions(role) {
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

export const DEFAULT_QUOTE_SETTINGS = {
  mode: 'markup',
  markupBp: 2500,
  marginBp: 2000,
  childFactorBp: 10000,
  taxMode: 'exclusive',
  taxes: [],
  discount: { kind: 'none', valueBp: 0, amount: 0, label: '' },
  deposit: { kind: 'percent', valueBp: 2000, amount: 0 },
  rounding: 'none',
  override: null,
  conversion: null,
};

const roundTo = (value, step) => (step > 0 ? Math.round(value / step) * step : value);

export function round2(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

export function clampNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

export function deriveDuration(startDate, endDate) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return { days: 0, nights: 0, valid: false };
  }
  const days = Math.round((end - start) / 86400000) + 1;
  return { days, nights: Math.max(0, days - 1), valid: true };
}

export function dayDate(startDate, index) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  if (!Number.isFinite(start)) return '';
  const date = new Date(start + Math.max(0, Number(index) || 0) * 86400000);
  return date.toISOString().slice(0, 10);
}

export function shiftDate(date, days) {
  const start = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(start)) return '';
  return new Date(start + Number(days) * 86400000).toISOString().slice(0, 10);
}

export function addDaysToDate(date, days) {
  return shiftDate(date, days);
}

export function nightsBetween(startDate, endDate) {
  return deriveDuration(startDate, endDate).nights;
}

function referenceAlphabet() {
  return 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
}

export function makeReference(prefix = 'TRL', randomBytes = null) {
  const bytes = randomBytes || crypto.getRandomValues(new Uint8Array(6));
  let body = '';
  for (let index = 0; index < 6; index += 1) {
    body += referenceAlphabet()[bytes[index] % referenceAlphabet().length];
  }
  return `${String(prefix || 'TRL').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'TRL'}-${body}`;
}

function numberOr(value, fallback) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : fallback;
}

export function normalizeQuoteSettings(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const mode = source.mode === 'margin' ? 'margin' : 'markup';
  const taxMode = source.taxMode === 'inclusive' ? 'inclusive' : 'exclusive';
  const taxes = Array.isArray(source.taxes)
    ? source.taxes.slice(0, 12).map((tax, index) => ({
        id: typeof tax?.id === 'string' ? tax.id : `tax-${index + 1}`,
        label: typeof tax?.label === 'string' ? tax.label : 'Tax',
        kind: ['percent', 'fixed', 'per_person'].includes(tax?.kind) ? tax.kind : 'percent',
        rateBp: Math.round(clampNumber(tax?.rateBp, 0, 10000)),
        amount: round2(clampNumber(tax?.amount, 0, 1000000000)),
      }))
    : [];
  const discountInput = source.discount && typeof source.discount === 'object' ? source.discount : {};
  const discountKind = ['none', 'percent', 'fixed'].includes(discountInput.kind) ? discountInput.kind : 'none';
  const depositInput = source.deposit && typeof source.deposit === 'object' ? source.deposit : {};
  const depositKind = depositInput.kind === 'fixed' ? 'fixed' : 'percent';
  const rounding = ['none', 'nearest', 'nearest_5', 'nearest_10', 'up'].includes(source.rounding)
    ? source.rounding
    : 'none';
  const overrideInput = source.override && typeof source.override === 'object' ? source.override : null;
  const override = overrideInput && numberOr(overrideInput.total, 0) > 0
    ? {
        total: round2(clampNumber(overrideInput.total, 0, 1000000000000)),
        reason: typeof overrideInput.reason === 'string' ? overrideInput.reason.slice(0, 500) : '',
        by: typeof overrideInput.by === 'string' ? overrideInput.by : null,
        at: typeof overrideInput.at === 'string' ? overrideInput.at : null,
      }
    : null;
  const conversionInput = source.conversion && typeof source.conversion === 'object' ? source.conversion : null;
  const conversion = conversionInput
    && typeof conversionInput.to === 'string'
    && numberOr(conversionInput.rate, 0) > 0
    ? {
        from: typeof conversionInput.from === 'string' ? conversionInput.from : '',
        to: conversionInput.to.toUpperCase().slice(0, 3),
        rate: round2(numberOr(conversionInput.rate, 1)),
        asOf: typeof conversionInput.asOf === 'string' ? conversionInput.asOf : null,
      }
    : null;

  return {
    mode,
    markupBp: Math.round(clampNumber(source.markupBp, 0, 100000)),
    marginBp: Math.round(clampNumber(source.marginBp, 0, 9999)),
    childFactorBp: Math.round(clampNumber(numberOr(source.childFactorBp, 10000), 0, 10000)),
    taxMode,
    taxes,
    discount: {
      kind: discountKind,
      valueBp: Math.round(clampNumber(discountInput.valueBp, 0, 10000)),
      amount: round2(clampNumber(discountInput.amount, 0, 1000000000000)),
      label: typeof discountInput.label === 'string' ? discountInput.label.slice(0, 120) : '',
    },
    deposit: {
      kind: depositKind,
      valueBp: Math.round(clampNumber(depositInput.valueBp, 0, 10000)),
      amount: round2(clampNumber(depositInput.amount, 0, 1000000000000)),
    },
    rounding,
    override,
    conversion,
  };
}

function costMultiplier(unit, context) {
  switch (unit) {
    case 'per_person':
      return context.travelerUnits;
    case 'per_adult':
      return context.adults;
    case 'per_child':
      return context.children;
    case 'per_room_night':
      return context.rooms * context.nights;
    case 'per_single_room_night':
      return context.singleRooms * context.nights;
    case 'per_vehicle_day':
      return context.vehicles * context.days;
    default:
      return 1;
  }
}

function applyRounding(value, mode) {
  if (mode === 'nearest') return Math.round(value);
  if (mode === 'nearest_5') return roundTo(value, 5);
  if (mode === 'nearest_10') return roundTo(value, 10);
  if (mode === 'up') return Math.ceil(value);
  return round2(value);
}

export function computeQuote(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const currency = typeof source.currency === 'string' && source.currency.trim()
    ? source.currency.trim().toUpperCase().slice(0, 3)
    : 'USD';
  const adults = Math.round(clampNumber(source.adults, 0, 60));
  const children = Math.round(clampNumber(source.children, 0, 30));
  const totalTravelers = Math.max(1, adults + children);
  const settings = normalizeQuoteSettings(source.pricing);
  const childFactor = settings.childFactorBp / 10000;
  const days = Math.max(1, Math.round(clampNumber(numberOr(source.days, 1), 1, 90)));
  const nights = Math.max(0, Math.round(clampNumber(numberOr(source.nights, days - 1), 0, 89)));
  const rooms = Math.max(1, Math.round(clampNumber(numberOr(source.rooms, 0), 0, 60)) || Math.max(1, Math.ceil(totalTravelers / 2)));
  const singleRooms = Math.max(0, Math.round(clampNumber(numberOr(source.singleRooms, 0), 0, 60)));
  const vehicles = Math.max(0, Math.round(clampNumber(numberOr(source.vehicles, 1), 0, 30)));
  const travelerUnits = adults + children * childFactor;
  const context = { adults, children, travelerUnits, rooms, singleRooms, nights, days, vehicles };
  const rawCosts = Array.isArray(source.costs) ? source.costs.slice(0, 240) : [];
  const warnings = [];

  if (adults + children === 0) warnings.push({ code: 'travelers', message: 'Add at least one traveller.' });
  if (!rawCosts.length) warnings.push({ code: 'costs', message: 'No cost items have been added yet.' });

  const lines = rawCosts.map((cost, index) => {
    const unit = COST_UNITS.includes(cost?.unit) ? cost.unit : 'per_trip';
    const category = COST_CATEGORIES.includes(cost?.category) ? cost.category : 'other';
    const qty = round2(clampNumber(cost?.qty ?? 1, 0, 100000));
    const unitPrice = round2(clampNumber(cost?.unitPrice, 0, 1000000000000));
    const multiplier = costMultiplier(unit, context);
    const total = round2(qty * unitPrice * multiplier);
    return {
      id: typeof cost?.id === 'string' ? cost.id : `cost-${index + 1}`,
      category,
      label: typeof cost?.label === 'string' ? cost.label.slice(0, 160) : 'Cost item',
      unit,
      qty,
      unitPrice,
      multiplier,
      total,
      optional: cost?.optional === true,
      supplier: typeof cost?.supplier === 'string' ? cost.supplier.slice(0, 120) : '',
      notes: typeof cost?.notes === 'string' ? cost.notes.slice(0, 500) : '',
      taxable: cost?.taxable !== false,
      dayId: typeof cost?.dayId === 'string' ? cost.dayId : null,
    };
  });

  const baseLines = lines.filter((line) => !line.optional);
  const optionalLines = lines.filter((line) => line.optional);
  const costSubtotal = round2(baseLines.reduce((sum, line) => sum + line.total, 0));
  const optionalCostSubtotal = round2(optionalLines.reduce((sum, line) => sum + line.total, 0));

  let priceFactor;
  if (settings.mode === 'margin') {
    priceFactor = 1 / (1 - settings.marginBp / 10000);
    if (settings.marginBp >= 10000) {
      priceFactor = 1;
      warnings.push({ code: 'margin', message: 'A 100% margin cannot be priced. The quote uses the cost price.' });
    }
  } else {
    priceFactor = 1 + settings.markupBp / 10000;
  }
  const sellingBeforeDiscount = round2(costSubtotal * priceFactor);

  let discountAmount = 0;
  if (settings.discount.kind === 'percent' && settings.discount.valueBp > 0) {
    discountAmount = round2((sellingBeforeDiscount * Math.min(10000, settings.discount.valueBp)) / 10000);
  } else if (settings.discount.kind === 'fixed' && settings.discount.amount > 0) {
    discountAmount = round2(Math.min(settings.discount.amount, sellingBeforeDiscount));
  }
  if (discountAmount > 0 && settings.discount.kind === 'fixed' && settings.discount.amount > sellingBeforeDiscount) {
    warnings.push({ code: 'discount', message: 'The discount is larger than the selling price and was capped.' });
  }
  const sellingAfterDiscount = round2(Math.max(0, sellingBeforeDiscount - discountAmount));

  const taxes = settings.taxes.map((tax) => {
    let amount = 0;
    if (tax.kind === 'percent') amount = round2((sellingAfterDiscount * Math.min(10000, tax.rateBp)) / 10000);
    else if (tax.kind === 'per_person') amount = round2(tax.amount * totalTravelers);
    else amount = round2(tax.amount);
    return { id: tax.id, label: tax.label, kind: tax.kind, rateBp: tax.rateBp, amount };
  });
  const taxesTotal = round2(taxes.reduce((sum, tax) => sum + tax.amount, 0));

  let clientTotal = settings.taxMode === 'inclusive'
    ? sellingAfterDiscount
    : round2(sellingAfterDiscount + taxesTotal);
  let revenueBeforeTax = 0;
  if (settings.taxMode === 'inclusive' && taxesTotal > sellingAfterDiscount) {
    warnings.push({ code: 'tax_inclusive', message: 'Included taxes are larger than the selling price.' });
  }

  let roundedTotal = applyRounding(clientTotal, settings.rounding);
  if (settings.override) {
    roundedTotal = round2(settings.override.total);
  }
  clientTotal = roundedTotal;
  revenueBeforeTax = round2(Math.max(0, clientTotal - taxesTotal));
  if (settings.override) {
    if (clientTotal < costSubtotal) {
      warnings.push({ code: 'override_loss', message: 'The overridden client price is below the trip cost.' });
    }
    if (!settings.override.reason) {
      warnings.push({ code: 'override_reason', message: 'Record a reason for the price override.' });
    }
  }

  const grossProfit = round2(revenueBeforeTax - costSubtotal);
  if (costSubtotal > 0 && grossProfit < 0) {
    warnings.push({ code: 'loss', message: 'The selling price is below the trip cost.' });
  }
  const marginBp = revenueBeforeTax > 0 ? Math.round((grossProfit / revenueBeforeTax) * 10000) : 0;
  const markupBpActual = costSubtotal > 0 ? Math.round((grossProfit / costSubtotal) * 10000) : 0;

  let depositAmount = 0;
  if (settings.deposit.kind === 'fixed') {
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
    includedTax: settings.taxMode === 'inclusive' ? taxesTotal : 0,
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

export function paymentStatusFor(total, deposit, paid) {
  const amount = round2(Math.max(0, Number(total) || 0));
  const paidAmount = round2(Math.max(0, Number(paid) || 0));
  if (amount <= 0) return 'paid';
  if (paidAmount >= amount - 0.005) return 'paid';
  if (paidAmount > 0) return 'part_paid';
  if (Number(deposit) > 0) return 'deposit_due';
  return 'unpaid';
}

export function bookingTransitionAllowed(from, to) {
  const map = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  };
  return (map[from] || []).includes(to);
}

export function publicDayProjection(day, index) {
  const activities = Array.isArray(day?.activities) ? day.activities : [];
  const optional = Array.isArray(day?.optionalActivities) ? day.optionalActivities : [];
  return {
    number: index + 1,
    date: day?.date || '',
    title: day?.title || '',
    destination: day?.destination || '',
    route: day?.route || '',
    description: day?.description || '',
    startTime: day?.startTime || '',
    endTime: day?.endTime || '',
    accommodation: {
      name: day?.accommodation?.name || '',
      type: day?.accommodation?.type || '',
      roomType: day?.accommodation?.roomType || '',
      mealPlan: day?.accommodation?.mealPlan || '',
    },
    meals: {
      breakfast: day?.meals?.breakfast === true,
      lunch: day?.meals?.lunch === true,
      dinner: day?.meals?.dinner === true,
      packedLunch: day?.meals?.packedLunch === true,
    },
    transport: {
      vehicle: day?.transport?.vehicle || '',
      guide: day?.transport?.guide || '',
      distanceKm: Number(day?.transport?.distanceKm) || 0,
      durationMin: Number(day?.transport?.durationMin) || 0,
    },
    activities: activities.slice(0, 30).map((activity) => ({
      title: activity?.title || '',
      description: activity?.description || '',
      startTime: activity?.startTime || '',
      durationMin: Number(activity?.durationMin) || 0,
    })),
    optionalActivities: optional.slice(0, 30).map((activity) => ({
      title: activity?.title || '',
      description: activity?.description || '',
    })),
    parkVisits: Array.isArray(day?.parkVisits) ? day.parkVisits.slice(0, 12).map(String) : [],
    included: Array.isArray(day?.included) ? day.included.slice(0, 20).map(String) : [],
    excluded: Array.isArray(day?.excluded) ? day.excluded.slice(0, 20).map(String) : [],
    images: Array.isArray(day?.images) ? day.images.slice(0, 8).map(String) : [],
    travelerNotes: day?.travelerNotes || '',
  };
}

export function buildPublicSnapshot({ itinerary, quote, version, operator, expiresAt, requiresTravelerInfo = false, paymentSettings = {}, issuedAt = null }) {
  const stamp = typeof issuedAt === 'string' && issuedAt ? issuedAt : new Date().toISOString();
  const startDate = itinerary?.startDate || '';
  const daysInRange = Math.max(0, Math.round(Number(itinerary?.daysCount) || 0));
  const days = (Array.isArray(itinerary?.days) ? itinerary.days : []).slice(0, 90);
  const projectedDays = [];
  for (let index = 0; index < Math.max(days.length, daysInRange); index += 1) {
    projectedDays.push(publicDayProjection(days[index] || { date: dayDate(startDate, index) }, index));
  }

  const depositDays = Math.round(clampNumber(paymentSettings.depositDueDays, 0, 90));
  const balanceDaysBefore = Math.round(clampNumber(paymentSettings.balanceDueDaysBeforeStart, 0, 120));
  const schedule = [];
  if (quote.depositAmount > 0) {
    schedule.push({
      label: 'Deposit',
      amount: quote.depositAmount,
      dueDate: addDaysToDate(stamp.slice(0, 10), depositDays),
    });
  }
  if (quote.balanceDue > 0) {
    schedule.push({
      label: quote.depositAmount > 0 ? 'Balance' : 'Full payment',
      amount: quote.balanceDue,
      dueDate: startDate ? addDaysToDate(startDate, -balanceDaysBefore) : '',
    });
  }

  return {
    version: Number(version) || 1,
    reference: itinerary?.reference || '',
    title: itinerary?.title || '',
    introduction: itinerary?.introduction || '',
    highlights: Array.isArray(itinerary?.highlights) ? itinerary.highlights.slice(0, 12).map(String) : [],
    travelStyle: itinerary?.travelStyle || '',
    language: itinerary?.language || '',
    country: itinerary?.country || '',
    regions: Array.isArray(itinerary?.regions) ? itinerary.regions.slice(0, 20).map(String) : [],
    heroImage: itinerary?.heroImage || '',
    client: { name: itinerary?.clientName || '' },
    adults: quote.adults,
    children: quote.children,
    childrenAges: Array.isArray(itinerary?.childrenAges) ? itinerary.childrenAges.slice(0, 30).map(Number) : [],
    startDate,
    endDate: itinerary?.endDate || '',
    daysCount: quote.days,
    nightsCount: quote.nights,
    days: projectedDays,
    optionalActivities: (Array.isArray(itinerary?.optionalActivities) ? itinerary.optionalActivities : [])
      .slice(0, 30)
      .map((item) => ({
        title: item?.title || '',
        description: item?.description || '',
        price: Number(item?.price) || 0,
      })),
    inclusions: {
      included: Array.isArray(itinerary?.inclusions?.included) ? itinerary.inclusions.included.slice(0, 60).map(String) : [],
      excluded: Array.isArray(itinerary?.inclusions?.excluded) ? itinerary.inclusions.excluded.slice(0, 60).map(String) : [],
      accommodation: itinerary?.inclusions?.accommodation || '',
      transport: itinerary?.inclusions?.transport || '',
      parkFees: itinerary?.inclusions?.parkFees || '',
      activities: itinerary?.inclusions?.activities || '',
    },
    policies: itinerary?.policies || {},
    pricing: {
      currency: quote.currency,
      total: quote.clientTotal,
      perPerson: quote.sellingPerTraveler,
      deposit: quote.depositAmount,
      balance: quote.balanceDue,
      taxes: quote.taxes,
      taxMode: quote.taxMode,
      optionalServices: quote.optionalServices,
      schedule,
      conversion: quote.conversion,
    },
    operator: {
      companyName: operator?.companyName || '',
      email: operator?.email || '',
      phone: operator?.phone || '',
      website: operator?.website || '',
      address: operator?.address || '',
      logoUrl: operator?.logoUrl || '',
      brandColor: operator?.brandColor || '#173d32',
      footerNote: operator?.footerNote || '',
    },
    issuedAt: stamp,
    expiresAt,
    requiresTravelerInfo: requiresTravelerInfo === true,
    paymentSettings: {
      depositDueDays: depositDays,
      balanceDueDaysBeforeStart: balanceDaysBefore,
    },
  };
}
