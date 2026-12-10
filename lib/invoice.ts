// Invoice API types and display helpers. The arithmetic lives in
// lib/invoice-calc.ts so it can be compared with the server engine in Node.

import { siteOrigin } from "./site-url";
import type { InvoiceAmounts, InvoiceLine, InvoiceTaxSettings, TaxBucket } from "./invoice-calc";

export type { DraftLine, InvoiceAmounts, InvoiceLine, InvoicePreview, InvoiceTaxSettings, PreviewLine, TaxBucket } from "./invoice-calc";
export { bpToPercent, computePreview, moneyToMinor, percentToBp } from "./invoice-calc";

export type InvoiceStatus = "draft" | "pending" | "partially_paid" | "paid" | "overdue" | "cancelled";

export type InvoiceIssuer = {
  businessName: string;
  logoUrl: string | null;
  email: string;
  phone: string | null;
  website: string | null;
  address: string | null;
  footerNote: string | null;
  paymentInstructions: string | null;
  taxLabel: string;
};

export type Invoice = {
  id: string;
  source: "manual" | "order";
  invoiceNumber: string;
  profileKey: string;
  currency: string;
  status: InvoiceStatus;
  finalized: boolean;
  cancelled: boolean;
  customer: { name: string; email: string; phone: string | null; address: string };
  items: InvoiceLine[];
  amounts: InvoiceAmounts;
  taxSettings: InvoiceTaxSettings;
  taxBreakdown: TaxBucket[];
  issuer: InvoiceIssuer;
  notes: string | null;
  dueAt: string | null;
  paidAt: string | null;
  issuedAt: string;
  finalizedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  correctsInvoiceId: string | null;
  hasVerification: boolean;
  verificationToken?: string | null;
};

export type InvoicePayment = {
  id: string;
  amountMinor: number;
  currency: string;
  method: string;
  reference: string | null;
  note: string | null;
  source: "manual" | "webhook";
  provider: string | null;
  recordedBy: string | null;
  createdAt: string;
};

export type InvoiceEvent = {
  id: string;
  event: string;
  actor: string | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
};

export type InvoiceProfile = {
  profileKey: "photographer" | "safari_store";
  businessName: string;
  logoUrl: string | null;
  email: string;
  phone: string | null;
  website: string | null;
  address: string | null;
  footerNote: string | null;
  paymentInstructions: string | null;
  currency: string;
  invoicePrefix: string;
  defaultDueDays: number;
  taxLabel: string;
  defaultTaxRateBp: number;
  taxInclusive: boolean;
  shippingTaxable: boolean;
  defaultNotes: string | null;
  updatedAt?: string | null;
};

// What the public verification route returns: no customer details, no tokens
// beyond the one used to reach the page.
export type PublicInvoice = {
  invoiceNumber: string;
  profileKey: string;
  currency: string;
  status: InvoiceStatus;
  finalized?: boolean;
  cancelled?: boolean;
  issuedAt: string | null;
  dueAt: string | null;
  paidAt: string | null;
  finalizedAt?: string | null;
  items: Array<{
    description: string;
    detail: string | null;
    quantity: number;
    totalMinor: number;
  }>;
  amounts: InvoiceAmounts;
  taxSettings: { inclusive: boolean; exempt: boolean; label: string };
  taxBreakdown: TaxBucket[];
  issuer: InvoiceIssuer;
};

export const PAYMENT_METHODS = ["bank", "cash", "card", "mobile", "other"] as const;

export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  pending: "Pending",
  partially_paid: "Part paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
};

export function formatMinor(minor: number, currency: string, digits = 2): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format((Number(minor) || 0) / 100);
}

export function minorInput(minor: number): string {
  return ((Number(minor) || 0) / 100).toFixed(2);
}

export function invoiceVerifyUrl(token: string): string {
  // The edge only falls back to the SPA shell for directory-style paths, so
  // this slash is what keeps a scanned code from 404ing in production.
  return `${siteOrigin()}/invoice/verify/${token}/`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
