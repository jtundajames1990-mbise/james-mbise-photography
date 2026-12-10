// Pure invoice arithmetic shared by the admin preview and the Node test suite.
// No imports: the server engine (functions/invoice-engine.mjs) mirrors this and
// dev/invoice-tax-test.mjs compares both.

export type TaxBucket = { rateBp: number; taxableMinor: number; taxMinor: number };

export type InvoiceTaxSettings = {
  inclusive: boolean;
  exempt: boolean;
  shippingTaxable: boolean;
  label: string;
  defaultRateBp: number;
  breakdown?: TaxBucket[];
};

export type InvoiceLine = {
  description: string;
  detail: string | null;
  quantity: number;
  unitPriceMinor: number;
  taxable: boolean;
  taxRateBp: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  catalogProductId: string | null;
};

export type InvoiceAmounts = {
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  amountPaidMinor: number;
  balanceDueMinor: number;
};

export type DraftLine = {
  id: string;
  description: string;
  detail: string;
  quantity: string;
  unitPrice: string;
  taxable: boolean;
  taxRateBp: number | null;
  catalogProductId: string | null;
};

export type PreviewLine = InvoiceLine & { id: string };

export type InvoicePreview = {
  lines: PreviewLine[];
  amounts: InvoiceAmounts;
  taxBreakdown: TaxBucket[];
  error: string | null;
};

export function moneyToMinor(value: string | number): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) return null;
    return Math.round(value * 100);
  }
  const trimmed = String(value).trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * 100);
}

export function percentToBp(value: string | number): number | null {
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (!Number.isFinite(number) || number < 0 || number > 100) return null;
  const bp = Math.round(number * 100);
  if (Math.abs(number * 100 - bp) > 1e-6) return null;
  return bp;
}

export function bpToPercent(rateBp: number): string {
  return (Number(rateBp || 0) / 100).toFixed(2).replace(/\.?0+$/, "");
}

const roundHalfUp = (value: number) => Math.floor(value + 0.5);

function allocateDiscount(discountMinor: number, weights: number[]): number[] {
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

export function computePreview(
  lines: DraftLine[],
  { shipping, discount, taxSettings }: { shipping: string; discount: string; taxSettings: InvoiceTaxSettings },
): InvoicePreview {
  const empty: InvoiceAmounts = {
    subtotalMinor: 0, discountMinor: 0, shippingMinor: 0, taxMinor: 0,
    totalMinor: 0, amountPaidMinor: 0, balanceDueMinor: 0,
  };
  if (!lines.length) {
    return { lines: [], amounts: empty, taxBreakdown: [], error: "Add at least one line." };
  }
  const parsed = lines.map((line) => {
    const quantity = Number(line.quantity);
    return {
      line,
      quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 0,
      unitPriceMinor: moneyToMinor(line.unitPrice),
    };
  });
  if (parsed.some((entry) => entry.unitPriceMinor === null)) {
    return { lines: [], amounts: empty, taxBreakdown: [], error: "Enter each price with at most two decimals." };
  }
  if (parsed.some((entry) => entry.quantity < 1)) {
    return { lines: [], amounts: empty, taxBreakdown: [], error: "Quantities are whole numbers of at least 1." };
  }
  const shippingMinor = moneyToMinor(shipping || "0") ?? 0;
  const discountMinor = moneyToMinor(discount || "0") ?? 0;
  const gross = parsed.map((entry) => (entry.unitPriceMinor as number) * entry.quantity);
  const subtotalMinor = gross.reduce((total, value) => total + value, 0);
  if (discountMinor > subtotalMinor) {
    return { lines: [], amounts: { ...empty, subtotalMinor }, taxBreakdown: [], error: "The discount cannot exceed the subtotal." };
  }
  const shares = allocateDiscount(discountMinor, gross);
  const buckets = new Map<number, TaxBucket>();
  const computed: PreviewLine[] = parsed.map((entry, index) => {
    const rateBp = taxSettings.exempt || !entry.line.taxable
      ? 0
      : (entry.line.taxRateBp === null ? taxSettings.defaultRateBp : entry.line.taxRateBp);
    const base = gross[index] - shares[index];
    let taxMinor = 0;
    let netMinor = base;
    if (rateBp > 0) {
      if (taxSettings.inclusive) {
        taxMinor = roundHalfUp((base * rateBp) / (10_000 + rateBp));
        netMinor = base - taxMinor;
      } else {
        taxMinor = roundHalfUp((base * rateBp) / 10_000);
      }
      const bucket = buckets.get(rateBp) ?? { rateBp, taxableMinor: 0, taxMinor: 0 };
      bucket.taxableMinor += netMinor;
      bucket.taxMinor += taxMinor;
      buckets.set(rateBp, bucket);
    }
    return {
      id: entry.line.id,
      description: entry.line.description,
      detail: entry.line.detail || null,
      quantity: entry.quantity,
      unitPriceMinor: entry.unitPriceMinor as number,
      taxable: entry.line.taxable,
      taxRateBp: rateBp,
      subtotalMinor: gross[index],
      discountMinor: shares[index],
      taxMinor,
      totalMinor: taxSettings.inclusive ? base : base + taxMinor,
      catalogProductId: entry.line.catalogProductId,
    };
  });

  let shippingTaxMinor = 0;
  if (shippingMinor > 0 && taxSettings.shippingTaxable && !taxSettings.exempt && taxSettings.defaultRateBp > 0) {
    const rateBp = taxSettings.defaultRateBp;
    const bucket = buckets.get(rateBp) ?? { rateBp, taxableMinor: 0, taxMinor: 0 };
    if (taxSettings.inclusive) {
      shippingTaxMinor = roundHalfUp((shippingMinor * rateBp) / (10_000 + rateBp));
      bucket.taxableMinor += shippingMinor - shippingTaxMinor;
    } else {
      shippingTaxMinor = roundHalfUp((shippingMinor * rateBp) / 10_000);
      bucket.taxableMinor += shippingMinor;
    }
    bucket.taxMinor += shippingTaxMinor;
    buckets.set(rateBp, bucket);
  }

  const taxMinor = computed.reduce((total, line) => total + line.taxMinor, 0) + shippingTaxMinor;
  const totalMinor = taxSettings.inclusive
    ? subtotalMinor - discountMinor + shippingMinor
    : subtotalMinor - discountMinor + shippingMinor + taxMinor;
  return {
    lines: computed,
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
    error: null,
  };
}
