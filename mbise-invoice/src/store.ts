import { createContext, useContext } from "react";

export type AccentKey = "forest" | "ink" | "oxblood" | "graphite";

export const ACCENTS: Record<
  AccentKey,
  { label: string; hint: string; doc: string; docSoft: string; ui: string }
> = {
  forest: {
    label: "Forest",
    hint: "Deep evergreen",
    doc: "#1e4a3a",
    docSoft: "#e6ede7",
    ui: "#8fc0a3",
  },
  ink: {
    label: "Ink",
    hint: "Midnight navy",
    doc: "#1d2c3e",
    docSoft: "#e8ecf0",
    ui: "#96aec8",
  },
  oxblood: {
    label: "Oxblood",
    hint: "Burgundy lacquer",
    doc: "#5b2326",
    docSoft: "#f1e7e5",
    ui: "#c9908d",
  },
  graphite: {
    label: "Graphite",
    hint: "Soft black",
    doc: "#2c302d",
    docSoft: "#ececea",
    ui: "#adb5ad",
  },
};

export type InvoiceStatus = "draft" | "sent" | "paid" | "void";

export interface LineItem {
  id: string;
  description: string;
  detail: string;
  quantity: number;
  rate: number;
  taxable: boolean;
}

export interface ClientSnapshot {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
}

export interface Invoice {
  id: string;
  number: string;
  reference: string;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string;
  clientId: string | null;
  client: ClientSnapshot;
  items: LineItem[];
  discountType: "none" | "percent" | "fixed";
  discountValue: number;
  taxRate: number;
  notes: string;
  terms: string;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

export interface Client extends ClientSnapshot {
  id: string;
  createdAt: string;
}

export interface Settings {
  businessName: string;
  legalName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address1: string;
  address2: string;
  city: string;
  country: string;
  taxId: string;
  taxLabel: string;
  logo: string | null;
  currency: string;
  accent: AccentKey;
  invoicePrefix: string;
  nextNumber: number;
  documentLabel: string;
  defaultTermsDays: number;
  defaultTaxRate: number;
  defaultNotes: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankSwift: string;
  paymentInstructions: string;
  footerNote: string;
  signatory: string;
  onboarded: boolean;
}

export interface Workspace {
  settings: Settings;
  clients: Client[];
  invoices: Invoice[];
}

export const STORAGE_KEY = "mbise-invoice:workspace:v1";

export const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CHF",
  "AED",
  "AUD",
  "CAD",
  "INR",
  "JPY",
  "KES",
  "TZS",
  "UGX",
  "ZAR",
];

export const DEFAULT_SETTINGS: Settings = {
  businessName: "Your Company",
  legalName: "",
  tagline: "",
  email: "",
  phone: "",
  website: "",
  address1: "",
  address2: "",
  city: "",
  country: "",
  taxId: "",
  taxLabel: "Tax",
  logo: null,
  currency: "USD",
  accent: "forest",
  invoicePrefix: "INV",
  nextNumber: 4,
  documentLabel: "Invoice",
  defaultTermsDays: 14,
  defaultTaxRate: 0,
  defaultNotes: "",
  bankName: "",
  bankAccountName: "",
  bankAccountNumber: "",
  bankSwift: "",
  paymentInstructions: "Bank transfer. Please reference the invoice number with your payment.",
  footerNote: "Issued electronically. Thank you for your business.",
  signatory: "",
  onboarded: false,
};

export function uid(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}

export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, days: number): string {
  const base = new Date(`${iso || todayISO()}T12:00:00`);
  base.setDate(base.getDate() + days);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(
    base.getDate(),
  ).padStart(2, "0")}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function money(value: number, currency: string): string {
  const amount = Number.isFinite(value) ? value : 0;
  const zeroDecimal = currency === "JPY";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: zeroDecimal ? 0 : 2,
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function compactNumber(value: number, currency: string): string {
  const amount = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(amount);
  } catch {
    return money(amount, currency);
  }
}

export function lineAmount(item: LineItem): number {
  const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
  const rate = Number.isFinite(item.rate) ? item.rate : 0;
  return qty * rate;
}

export interface Totals {
  subtotal: number;
  discount: number;
  taxableBase: number;
  tax: number;
  total: number;
}

export function computeTotals(invoice: Invoice): Totals {
  const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  const subtotal = round(invoice.items.reduce((sum, item) => sum + lineAmount(item), 0));
  const rawDiscount =
    invoice.discountType === "percent"
      ? (subtotal * (Number(invoice.discountValue) || 0)) / 100
      : invoice.discountType === "fixed"
        ? Number(invoice.discountValue) || 0
        : 0;
  const discount = round(Math.min(Math.max(rawDiscount, 0), subtotal));
  const taxableSubtotal = invoice.items
    .filter((item) => item.taxable)
    .reduce((sum, item) => sum + lineAmount(item), 0);
  const taxableShare = subtotal > 0 ? taxableSubtotal / subtotal : 0;
  const taxableBase = round(Math.max(taxableSubtotal - discount * taxableShare, 0));
  const tax = round((taxableBase * (Number(invoice.taxRate) || 0)) / 100);
  const total = round(Math.max(subtotal - discount, 0) + tax);
  return { subtotal, discount, taxableBase, tax, total };
}

export function isOverdue(invoice: Invoice): boolean {
  return invoice.status === "sent" && !!invoice.dueAt && invoice.dueAt < todayISO();
}

export function effectiveStatus(invoice: Invoice): InvoiceStatus | "overdue" {
  return isOverdue(invoice) ? "overdue" : invoice.status;
}

export const STATUS_LABEL: Record<InvoiceStatus | "overdue", string> = {
  draft: "Draft",
  sent: "Sent",
  paid: "Paid",
  void: "Void",
  overdue: "Overdue",
};

export function suggestNumber(settings: Settings, invoices: Invoice[]): string {
  const prefix = settings.invoicePrefix.trim() || "INV";
  const highest = invoices.reduce((max, invoice) => {
    const digits = invoice.number.replace(/\D+/g, "");
    const value = digits ? Number(digits) : 0;
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);
  const next = Math.max(settings.nextNumber || 1, highest + 1);
  return `${prefix}-${String(next).padStart(4, "0")}`;
}

export function emptyClient(): ClientSnapshot {
  return { name: "", company: "", email: "", phone: "", address: "", taxId: "" };
}

export function newInvoice(settings: Settings, invoices: Invoice[]): Invoice {
  const now = new Date().toISOString();
  const issued = todayISO();
  return {
    id: uid("inv"),
    number: suggestNumber(settings, invoices),
    reference: "",
    status: "draft",
    issuedAt: issued,
    dueAt: addDaysISO(issued, settings.defaultTermsDays || 14),
    clientId: null,
    client: emptyClient(),
    items: [
      { id: uid("item"), description: "", detail: "", quantity: 1, rate: 0, taxable: true },
    ],
    discountType: "none",
    discountValue: 0,
    taxRate: settings.defaultTaxRate || 0,
    notes: settings.defaultNotes,
    terms: `Payment due within ${settings.defaultTermsDays || 14} days of the invoice date.`,
    createdAt: now,
    updatedAt: now,
    paidAt: null,
  };
}

function sampleWorkspace(): Workspace {
  const clients: Client[] = [
    {
      id: "cli_aurora",
      name: "Amara Ndlovu",
      company: "Aurora & Co.",
      email: "amara@aurora.co",
      phone: "+27 82 555 0148",
      address: "18 Kloof Street\nCape Town 8001\nSouth Africa",
      taxId: "VAT 4820117",
      createdAt: "2026-09-21T09:00:00.000Z",
    },
    {
      id: "cli_mara",
      name: "Daniel Kimaro",
      company: "Mara Collective",
      email: "studio@maracollective.com",
      phone: "+255 754 220 881",
      address: "Njiro Road 22\nArusha, Tanzania",
      taxId: "",
      createdAt: "2026-10-04T09:00:00.000Z",
    },
    {
      id: "cli_northline",
      name: "Sofia Lindqvist",
      company: "Northline Gallery",
      email: "sofia@northline.gallery",
      phone: "+46 70 442 1180",
      address: "Strandvägen 7\n114 56 Stockholm\nSweden",
      taxId: "",
      createdAt: "2026-11-01T09:00:00.000Z",
    },
  ];

  const invoices: Invoice[] = [
    {
      id: "inv_0001",
      number: "INV-0001",
      reference: "PO-2214",
      status: "paid",
      issuedAt: "2026-10-06",
      dueAt: "2026-10-20",
      clientId: "cli_aurora",
      client: {
        name: clients[0].name,
        company: clients[0].company,
        email: clients[0].email,
        phone: clients[0].phone,
        address: clients[0].address,
        taxId: clients[0].taxId,
      },
      items: [
        {
          id: "item_1a",
          description: "Brand identity system",
          detail: "Wordmark, palette and typographic system",
          quantity: 1,
          rate: 2400,
          taxable: true,
        },
        {
          id: "item_1b",
          description: "Launch collateral",
          detail: "Business cards, letterhead and packaging",
          quantity: 3,
          rate: 180,
          taxable: true,
        },
      ],
      discountType: "none",
      discountValue: 0,
      taxRate: 0,
      notes: "",
      terms: "Payment due within 14 days of the invoice date.",
      createdAt: "2026-10-06T08:30:00.000Z",
      updatedAt: "2026-10-18T14:20:00.000Z",
      paidAt: "2026-10-18",
    },
    {
      id: "inv_0002",
      number: "INV-0002",
      reference: "PO-8871",
      status: "sent",
      issuedAt: "2026-11-12",
      dueAt: "2026-11-26",
      clientId: "cli_mara",
      client: {
        name: clients[1].name,
        company: clients[1].company,
        email: clients[1].email,
        phone: clients[1].phone,
        address: clients[1].address,
        taxId: clients[1].taxId,
      },
      items: [
        {
          id: "item_2a",
          description: "Monthly retainer — November",
          detail: "Strategy, design direction and production",
          quantity: 1,
          rate: 1600,
          taxable: true,
        },
        {
          id: "item_2b",
          description: "On-location photography",
          detail: "Two-day field session with edited selects",
          quantity: 2,
          rate: 320,
          taxable: true,
        },
      ],
      discountType: "percent",
      discountValue: 5,
      taxRate: 15,
      notes: "Kindly include the invoice number in your transfer reference.",
      terms: "Payment due within 14 days of the invoice date.",
      createdAt: "2026-11-12T10:00:00.000Z",
      updatedAt: "2026-11-14T11:10:00.000Z",
      paidAt: null,
    },
    {
      id: "inv_0003",
      number: "INV-0003",
      reference: "",
      status: "draft",
      issuedAt: "2026-12-05",
      dueAt: "2026-12-19",
      clientId: "cli_northline",
      client: {
        name: clients[2].name,
        company: clients[2].company,
        email: clients[2].email,
        phone: clients[2].phone,
        address: clients[2].address,
        taxId: clients[2].taxId,
      },
      items: [
        {
          id: "item_3a",
          description: "Collection catalogue design",
          detail: "72-page catalogue, print-ready artwork",
          quantity: 1,
          rate: 1850,
          taxable: true,
        },
        {
          id: "item_3b",
          description: "Exhibition signage",
          detail: "Wall titles and wayfinding panels",
          quantity: 4,
          rate: 145,
          taxable: true,
        },
      ],
      discountType: "none",
      discountValue: 0,
      taxRate: 0,
      notes: "",
      terms: "Payment due within 14 days of the invoice date.",
      createdAt: "2026-12-05T09:15:00.000Z",
      updatedAt: "2026-12-05T09:15:00.000Z",
      paidAt: null,
    },
  ];

  return { settings: DEFAULT_SETTINGS, clients, invoices };
}

export function normalizeInvoice(invoice: Invoice): Invoice {
  return {
    ...invoice,
    reference: invoice.reference ?? "",
    client: { ...emptyClient(), ...(invoice.client ?? {}) },
    items: Array.isArray(invoice.items) ? invoice.items : [],
  };
}

export function loadWorkspace(): Workspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Workspace>;
      return {
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices.map(normalizeInvoice) : [],
      };
    }
  } catch {
    // Corrupt storage — fall back to a fresh sample workspace.
  }
  return sampleWorkspace();
}

export function persistWorkspace(workspace: Workspace): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  } catch {
    // Storage may be unavailable (private mode) — the app still runs in memory.
  }
}

export function resetWorkspace(): Workspace {
  return sampleWorkspace();
}

export interface WorkspaceApi {
  workspace: Workspace;
  settings: Settings;
  invoices: Invoice[];
  clients: Client[];
  notify: (message: string) => void;
  saveSettings: (patch: Partial<Settings>) => void;
  saveInvoice: (invoice: Invoice) => void;
  removeInvoice: (id: string) => void;
  duplicateInvoice: (id: string) => Invoice | null;
  saveClient: (client: Client) => void;
  removeClient: (id: string) => void;
  replaceWorkspace: (next: Workspace) => void;
  resetWorkspace: () => void;
}

export const WorkspaceContext = createContext<WorkspaceApi | null>(null);

export function useWorkspace(): WorkspaceApi {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside the workspace provider");
  return context;
}

export function navigate(path: string): void {
  window.location.hash = path;
}
