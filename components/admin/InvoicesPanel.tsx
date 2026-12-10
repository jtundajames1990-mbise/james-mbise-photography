import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft, Ban, Check, ChevronRight, Copy, Download, FilePlus2, Files,
  Pencil, Printer, RefreshCw, Send, Settings2, ShieldCheck, Plus, X,
} from "lucide-react";
import { ApiError, requestJson } from "@/lib/api";
import { btnPrimary } from "@/lib/styles";
import {
  bpToPercent,
  computePreview,
  formatDate,
  formatMinor,
  invoiceVerifyUrl,
  minorInput,
  moneyToMinor,
  PAYMENT_METHODS,
  percentToBp,
  STATUS_LABELS,
  type DraftLine,
  type Invoice,
  type InvoiceEvent,
  type InvoicePayment,
  type InvoiceProfile,
  type InvoiceStatus,
} from "@/lib/invoice";
import { buildInvoicePdf, invoiceQrValue, pdfObjectUrl } from "@/lib/invoice-pdf";
import { InvoiceSheet } from "@/components/admin/InvoiceSheet";

export type InvoiceRow = {
  invoice_number: string;
  status: string;
  [key: string]: unknown;
};

type Detail = { invoice: Invoice; payments: InvoicePayment[]; events: InvoiceEvent[] };

type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  sku: string | null;
  status: string;
};

type Editor = {
  id: string | null;
  profileKey: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  dueDate: string;
  notes: string;
  items: DraftLine[];
  shipping: string;
  discount: string;
  taxLabel: string;
  taxRate: string;
  taxInclusive: boolean;
  taxShipping: boolean;
  taxExempt: boolean;
};

const inputCls =
  "w-full border border-line bg-deep px-3 py-2.5 text-sm text-ivory placeholder:text-mist/50 focus:border-champagne focus:outline-none";
const labelCls = "label-caps mb-1.5 block text-[11px] text-muted-foreground";

const METHOD_LABELS: Record<string, string> = {
  bank: "Bank transfer",
  cash: "Cash",
  card: "Card",
  mobile: "Mobile money",
  other: "Other",
};

const EVENT_LABELS: Record<string, string> = {
  created: "Draft created",
  draft_updated: "Draft updated",
  finalized: "Finalized",
  payment_recorded: "Payment recorded",
  cancelled: "Cancelled",
  corrected: "Corrected",
  created_as_correction: "Opened as correction",
  verification_link_issued: "Verification link issued",
  draft_discarded: "Draft discarded",
};

const STATUSES: InvoiceStatus[] = ["draft", "pending", "partially_paid", "paid", "overdue", "cancelled"];

function blankLine(): DraftLine {
  return {
    id: crypto.randomUUID(),
    description: "",
    detail: "",
    quantity: "1",
    unitPrice: "",
    taxable: true,
    taxRateBp: null,
    catalogProductId: null,
  };
}

function addDaysISO(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function emptyEditor(profile: InvoiceProfile | undefined): Editor {
  return {
    id: null,
    profileKey: profile?.profileKey ?? "photographer",
    customerName: "",
    email: "",
    phone: "",
    address: "",
    dueDate: addDaysISO(profile?.defaultDueDays ?? 14),
    notes: "",
    items: [blankLine()],
    shipping: "0",
    discount: "0",
    taxLabel: profile?.taxLabel ?? "VAT",
    taxRate: bpToPercent(profile?.defaultTaxRateBp ?? 0),
    taxInclusive: profile?.taxInclusive ?? false,
    taxShipping: profile?.shippingTaxable ?? false,
    taxExempt: false,
  };
}

function editorFromInvoice(invoice: Invoice): Editor {
  return {
    id: invoice.id,
    profileKey: invoice.profileKey,
    customerName: invoice.customer.name,
    email: invoice.customer.email,
    phone: invoice.customer.phone ?? "",
    address: invoice.customer.address,
    dueDate: invoice.dueAt ?? "",
    notes: invoice.notes ?? "",
    items: invoice.items.map((item) => ({
      id: crypto.randomUUID(),
      description: item.description,
      detail: item.detail ?? "",
      quantity: String(item.quantity),
      unitPrice: minorInput(item.unitPriceMinor),
      taxable: item.taxable,
      taxRateBp: item.taxRateBp,
      catalogProductId: item.catalogProductId,
    })),
    shipping: minorInput(invoice.amounts.shippingMinor),
    discount: minorInput(invoice.amounts.discountMinor),
    taxLabel: invoice.taxSettings.label,
    taxRate: bpToPercent(invoice.taxSettings.defaultRateBp),
    taxInclusive: invoice.taxSettings.inclusive,
    taxShipping: invoice.taxSettings.shippingTaxable,
    taxExempt: invoice.taxSettings.exempt,
  };
}

function statusTone(status: InvoiceStatus, cancelled: boolean) {
  if (cancelled || status === "cancelled") return "border-line/50 text-muted-foreground line-through";
  switch (status) {
    case "paid":
      return "border-[#7fae95]/60 text-[#a9cbb9]";
    case "overdue":
      return "border-destructive/60 text-destructive";
    case "partially_paid":
    case "pending":
      return "border-champagne/60 text-champagne";
    default:
      return "border-line/50 text-muted-foreground";
  }
}

function moneyByCurrency(entries: Array<{ minor: number; currency: string }>) {
  const totals = new Map<string, number>();
  for (const entry of entries) totals.set(entry.currency, (totals.get(entry.currency) ?? 0) + entry.minor);
  if (!totals.size) return "—";
  return [...totals.entries()].map(([currency, minor]) => formatMinor(minor, currency)).join(" · ");
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-border px-4 py-4">
      <p className="font-display text-xl leading-tight tabular-nums">{value}</p>
      <p className="label-caps mt-2 text-[11px] text-muted-foreground">{label}</p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function InvoicesPanel({ readOnly = false }: { readOnly?: boolean }) {
  const canWrite = !readOnly;
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [profiles, setProfiles] = useState<InvoiceProfile[]>([]);
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [view, setView] = useState<"list" | "editor" | "detail" | "profiles">("list");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [printTarget, setPrintTarget] = useState<Invoice | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "bank", reference: "" });
  const [reason, setReason] = useState("");
  const [profileDraft, setProfileDraft] = useState<Record<string, InvoiceProfile> | null>(null);
  // Raw text keeps a half-typed rate ("1.") from snapping back through the basis-point value.
  const [rateText, setRateText] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [invoiceData, profileData] = await Promise.all([
        requestJson("/api/admin/invoices"),
        requestJson("/api/admin/invoices/profiles"),
      ]);
      setInvoices(Array.isArray(invoiceData.invoices) ? (invoiceData.invoices as Invoice[]) : []);
      const list = Array.isArray(profileData.profiles) ? (profileData.profiles as InvoiceProfile[]) : [];
      setProfiles(list);
      setProfileDraft(Object.fromEntries(list.map((profile) => [profile.profileKey, { ...profile }])));
      setRateText({});
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    requestJson("/api/admin/store/products")
      .then((data) => {
        if (!alive) return;
        const products = Array.isArray(data.products) ? (data.products as CatalogProduct[]) : [];
        setCatalog(products.filter((product) => product.status === "active"));
      })
      .catch(() => {
        if (alive) setCatalog([]);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!printTarget) return;
    document.body.classList.add("printing-invoice");
    const timer = window.setTimeout(() => window.print(), 150);
    const cleanup = () => document.body.classList.remove("printing-invoice");
    window.addEventListener("afterprint", cleanup);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", cleanup);
      cleanup();
    };
  }, [printTarget]);

  const profileOf = (key: string) =>
    profiles.find((profile) => profile.profileKey === key) ?? profiles[0] ?? null;

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy("");
    }
  };

  const openDetail = async (id: string) => {
    setView("detail");
    setDetail(null);
    setReason("");
    setError("");
    try {
      const data = await requestJson(`/api/admin/invoices/${id}`);
      const full = data as unknown as Detail;
      setDetail(full);
      // An empty amount forces a deliberate entry; one stray click must not pay an invoice.
      setPaymentForm({ amount: "", method: "bank", reference: "" });
    } catch (err) {
      setError((err as ApiError).message);
    }
  };

  const refreshDetail = async (id: string) => {
    try {
      const full = (await requestJson(`/api/admin/invoices/${id}`)) as unknown as Detail;
      setDetail(full);
      setPaymentForm((current) => ({ ...current, amount: "" }));
    } catch {
      // Keep the previous detail on a refresh failure.
    }
  };

  const startCreate = () => {
    setEditor(emptyEditor(profileOf("photographer") ?? undefined));
    setView("editor");
    setNotice("");
    setError("");
  };

  const startEdit = (invoice: Invoice) => {
    setEditor(editorFromInvoice(invoice));
    setView("editor");
    setNotice("");
    setError("");
  };

  const duplicate = (invoice: Invoice) => {
    setEditor({
      ...editorFromInvoice(invoice),
      id: null,
      dueDate: addDaysISO(profileOf(invoice.profileKey)?.defaultDueDays ?? 14),
    });
    setView("editor");
    setNotice(`Copied ${invoice.invoiceNumber} into a new draft. Review it before finalizing.`);
    setError("");
  };

  const patchEditor = (patch: Partial<Editor>) =>
    setEditor((current) => (current ? { ...current, ...patch } : current));

  const patchLine = (id: string, patch: Partial<DraftLine>) =>
    setEditor((current) =>
      current
        ? { ...current, items: current.items.map((line) => (line.id === id ? { ...line, ...patch } : line)) }
        : current,
    );

  const rateBp = editor ? percentToBp(editor.taxRate || "0") : 0;
  const preview = useMemo(() => {
    if (!editor) return null;
    if (rateBp === null) return null;
    return computePreview(editor.items, {
      shipping: editor.shipping,
      discount: editor.discount,
      taxSettings: {
        inclusive: editor.taxInclusive,
        exempt: editor.taxExempt,
        shippingTaxable: editor.taxShipping,
        label: editor.taxLabel || "VAT",
        defaultRateBp: rateBp,
      },
    });
  }, [editor, rateBp]);
  const previewCurrency = editor ? profileOf(editor.profileKey)?.currency ?? "USD" : "USD";

  const saveEditor = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    if (!editor.customerName.trim() || !editor.email.trim()) {
      setError("Add the client's name and email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editor.email.trim())) {
      setError("Enter a valid client email address.");
      return;
    }
    if (!preview || preview.error) {
      setError(preview?.error ?? "The tax rate must be between 0 and 100, with up to two decimals.");
      return;
    }
    const payload = {
      profileKey: editor.profileKey,
      customerName: editor.customerName.trim(),
      email: editor.email.trim(),
      phone: editor.phone.trim() || null,
      address: editor.address.trim(),
      dueDate: editor.dueDate || null,
      notes: editor.notes.trim() || null,
      items: editor.items.map((line) => ({
        description: line.description.trim(),
        detail: line.detail.trim() || null,
        quantity: Number(line.quantity),
        unitPrice: line.unitPrice,
        taxable: line.taxable,
        taxRateBp: line.taxRateBp,
        catalogProductId: line.catalogProductId,
      })),
      shipping: editor.shipping || "0",
      discount: editor.discount || "0",
      taxSettings: {
        label: editor.taxLabel || "VAT",
        rateBp: rateBp ?? 0,
        inclusive: editor.taxInclusive,
        shippingTaxable: editor.taxShipping,
        exempt: editor.taxExempt,
      },
    };
    await run("save", async () => {
      const data = editor.id
        ? await requestJson(`/api/admin/invoices/${editor.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "x-studio-request": "1" },
            body: JSON.stringify(payload),
          })
        : await requestJson("/api/admin/invoices", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-studio-request": "1" },
            body: JSON.stringify(payload),
          });
      const saved = data.invoice as Invoice;
      setNotice(editor.id ? `${saved.invoiceNumber} updated.` : `Draft ${saved.invoiceNumber} created.`);
      setEditor(null);
      setView("list");
      await load();
    });
  };

  const finalize = async (invoice: Invoice) => {
    await run(`finalize-${invoice.id}`, async () => {
      const data = await requestJson(`/api/admin/invoices/${invoice.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: "{}",
      });
      const saved = data.invoice as Invoice;
      setNotice(`${saved.invoiceNumber} finalized. The verification QR is live.`);
      await load();
      if (view === "detail") await refreshDetail(invoice.id);
      else await openDetail(invoice.id);
    });
  };

  const recordPayment = async () => {
    if (!detail) return;
    const amountMinor = moneyToMinor(paymentForm.amount || "0");
    if (amountMinor === null || amountMinor <= 0) {
      setError("Enter the amount received, with at most two decimals.");
      return;
    }
    await run("payment", async () => {
      const data = (await requestJson(`/api/admin/invoices/${detail.invoice.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: JSON.stringify({
          amountMinor,
          method: paymentForm.method,
          reference: paymentForm.reference.trim() || null,
        }),
      })) as unknown as Detail & { replayed?: boolean };
      setDetail({ invoice: data.invoice, payments: data.payments, events: data.events });
      setPaymentForm({
        amount: "",
        method: paymentForm.method,
        reference: "",
      });
      setNotice(
        data.invoice.status === "paid"
          ? `${data.invoice.invoiceNumber} is now paid in full.`
          : `Payment recorded against ${data.invoice.invoiceNumber}.`,
      );
      await load();
    });
  };

  const cancelInvoice = async () => {
    if (!detail) return;
    if (!reason.trim()) {
      setError("Give a short reason for cancelling.");
      return;
    }
    if (!detail.invoice.finalized && !window.confirm(`Discard draft ${detail.invoice.invoiceNumber}?`)) return;
    await run("cancel", async () => {
      await requestJson(`/api/admin/invoices/${detail.invoice.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setNotice(
        detail.invoice.finalized
          ? `${detail.invoice.invoiceNumber} cancelled. The record and payments remain for audit.`
          : "Draft discarded.",
      );
      setReason("");
      setDetail(null);
      setView("list");
      await load();
    });
  };

  const correctInvoice = async () => {
    if (!detail) return;
    if (!reason.trim()) {
      setError("Give a short reason for the correction.");
      return;
    }
    await run("correct", async () => {
      const data = await requestJson(`/api/admin/invoices/${detail.invoice.id}/correct`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const copy = data.invoice as Invoice;
      setNotice(
        `${detail.invoice.invoiceNumber} cancelled and ${copy.invoiceNumber} opened as a linked correction.`,
      );
      setReason("");
      await load();
      await openDetail(copy.id);
    });
  };

  const issueVerification = async (invoice: Invoice) => {
    await run("verification", async () => {
      const data = await requestJson(`/api/admin/invoices/${invoice.id}/verification-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: "{}",
      });
      const updated = data.invoice as Invoice;
      setDetail((current) => (current ? { ...current, invoice: updated } : current));
      setNotice(`Verification link issued for ${updated.invoiceNumber}.`);
      await load();
    });
  };

  const copyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(message);
      setError("");
    } catch {
      setError("The link could not be copied. Open the document and copy the address instead.");
    }
  };

  const verificationLink = (invoice: Invoice) =>
    invoice.verificationToken ? invoiceVerifyUrl(invoice.verificationToken) : null;

  const copyLink = async (invoice: Invoice) => {
    if (invoice.source === "manual" && invoice.finalized && !invoice.verificationToken) {
      setError("This finalized invoice predates QR verification. Open it and issue a verification link first.");
      return;
    }
    const link = verificationLink(invoice)
      ?? `${invoiceQrValue(invoice).replace(/\/invoice\/verify\/?$/, "")}/invoice/${invoice.invoiceNumber}`;
    await copyText(link, `Public link for ${invoice.invoiceNumber} copied.`);
  };

  const fullInvoice = async (invoice: Invoice) => {
    if (invoice.source !== "manual") return invoice;
    const data = (await requestJson(`/api/admin/invoices/${invoice.id}`)) as unknown as Detail;
    return data.invoice;
  };

  const downloadPdf = (invoice: Invoice) =>
    run(`pdf-${invoice.id}`, async () => {
      const full = await fullInvoice(invoice);
      const bytes = await buildInvoicePdf(full);
      const url = pdfObjectUrl(bytes);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${full.invoiceNumber}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(`${full.invoiceNumber}.pdf downloaded.`);
    });

  const printInvoice = (invoice: Invoice) =>
    run(`print-${invoice.id}`, async () => {
      const full = await fullInvoice(invoice);
      setPrintTarget(full);
    });

  const saveProfile = (key: string) =>
    run(`profile-${key}`, async () => {
      const draft = profileDraft?.[key];
      if (!draft) return;
      const data = await requestJson(`/api/admin/invoices/profiles/${key}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-studio-request": "1" },
        body: JSON.stringify({
          businessName: draft.businessName,
          logoUrl: draft.logoUrl,
          email: draft.email,
          phone: draft.phone,
          website: draft.website,
          address: draft.address,
          footerNote: draft.footerNote,
          paymentInstructions: draft.paymentInstructions,
          currency: draft.currency,
          invoicePrefix: draft.invoicePrefix,
          defaultDueDays: Number(draft.defaultDueDays),
          taxLabel: draft.taxLabel,
          defaultTaxRateBp: draft.defaultTaxRateBp,
          taxInclusive: draft.taxInclusive,
          shippingTaxable: draft.shippingTaxable,
          defaultNotes: draft.defaultNotes,
        }),
      });
      const saved = data.profile as InvoiceProfile;
      setProfiles((current) => current.map((profile) => (profile.profileKey === key ? saved : profile)));
      setProfileDraft((current) => (current ? { ...current, [key]: { ...saved } } : current));
      setNotice(`${saved.businessName} profile saved. New invoices use these defaults; finalized invoices keep their snapshot.`);
    });

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return invoices.filter((invoice) => {
      if (filter !== "all" && invoice.status !== filter) return false;
      if (!needle) return true;
      return `${invoice.invoiceNumber} ${invoice.customer.name} ${invoice.customer.email}`
        .toLowerCase()
        .includes(needle);
    });
  }, [invoices, filter, query]);

  const summary = useMemo(() => {
    const open: Array<{ minor: number; currency: string }> = [];
    const collected: Array<{ minor: number; currency: string }> = [];
    let overdue = 0;
    let drafts = 0;
    for (const invoice of invoices) {
      if (invoice.cancelled || invoice.status === "cancelled") continue;
      if (invoice.status === "draft") drafts += 1;
      if (invoice.status === "overdue") overdue += 1;
      if (invoice.finalized) {
        open.push({ minor: invoice.amounts.balanceDueMinor, currency: invoice.currency });
        if (invoice.amounts.amountPaidMinor > 0) {
          collected.push({ minor: invoice.amounts.amountPaidMinor, currency: invoice.currency });
        }
      }
    }
    return { open, collected, overdue, drafts };
  }, [invoices]);

  const selectedProfile = editor ? profileOf(editor.profileKey) : null;
  const balanceMinor = detail?.invoice.amounts.balanceDueMinor ?? 0;
  const canRecordPayment = !!detail && detail.invoice.finalized && !detail.invoice.cancelled && balanceMinor > 0 && detail.invoice.source === "manual";

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Invoices</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Two businesses, per-invoice tax, verified payments and QR-verifiable PDFs. Order receipts stay immutable.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view !== "list" && (
            <button
              type="button"
              onClick={() => { setView("list"); setDetail(null); setEditor(null); }}
              className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary"
            >
              <ArrowLeft className="size-3.5" strokeWidth={1.5} /> All invoices
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setView("profiles")}
            className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary"
          >
            <Settings2 className="size-3.5" strokeWidth={1.5} /> Profiles
          </button>
          <button type="button" onClick={startCreate} disabled={!canWrite} className={`${btnPrimary} h-10 px-5`}>
            <Plus className="size-4" strokeWidth={1.5} /> New invoice
          </button>
        </div>
      </div>

      {readOnly && (
        <p className="mt-4 border border-champagne/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Demo mode is read-only. The workflow is visible, but creating, finalizing and recording payments is disabled.
        </p>
      )}
      {notice && <p role="status" className="mt-4 border border-champagne/40 px-4 py-3 text-sm text-champagne">{notice}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}

      {view === "list" && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Open balance" value={moneyByCurrency(summary.open)} hint="Finalized, not cancelled" />
            <Metric label="Collected" value={moneyByCurrency(summary.collected)} hint="Verified ledger totals" />
            <Metric label="Overdue" value={String(summary.overdue)} hint="Past due and unpaid" />
            <Metric label="Drafts" value={String(summary.drafts)} hint="Editable until finalized" />
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <div>
                <label className="sr-only" htmlFor="invoice-search">Search invoices</label>
                <input
                  id="invoice-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search number, client or email"
                  className={`${inputCls} w-64`}
                />
              </div>
              <div>
                <label className="sr-only" htmlFor="invoice-filter">Filter by status</label>
                <select
                  id="invoice-filter"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  className={inputCls}
                >
                  <option value="all">All statuses</option>
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{filtered.length} of {invoices.length} invoices</p>
          </div>

          {loading && invoices.length === 0 && (
            <p className="label-caps mt-5 text-muted-foreground">Loading invoices…</p>
          )}
          {!loading && invoices.length === 0 && !error && (
            <p className="mt-5 border border-border px-4 py-8 text-sm text-muted-foreground">
              No invoices yet. Orders issue receipts automatically; draft a studio invoice or Safari Store sale here.
            </p>
          )}
          {invoices.length > 0 && filtered.length === 0 && (
            <p className="mt-5 border border-border px-4 py-8 text-sm text-muted-foreground">
              No invoices match that search and filter.
            </p>
          )}

          {filtered.length > 0 && (
            <div className="mt-4 overflow-x-auto border border-border">
              <table className="w-full min-w-[1080px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="label-caps px-4 py-3 text-[11px] text-muted-foreground">Invoice</th>
                    <th className="label-caps px-4 py-3 text-[11px] text-muted-foreground">Client</th>
                    <th className="label-caps px-4 py-3 text-[11px] text-muted-foreground">Issued</th>
                    <th className="label-caps px-4 py-3 text-[11px] text-muted-foreground">Due</th>
                    <th className="label-caps px-4 py-3 text-right text-[11px] text-muted-foreground">Total</th>
                    <th className="label-caps px-4 py-3 text-right text-[11px] text-muted-foreground">Balance</th>
                    <th className="label-caps px-4 py-3 text-[11px] text-muted-foreground">Status</th>
                    <th className="label-caps px-4 py-3 text-right text-[11px] text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((invoice) => {
                    const shareable = invoice.finalized && !invoice.cancelled;
                    return (
                      <tr key={`${invoice.source}-${invoice.id}`} className="border-b border-border align-top last:border-b-0">
                        <td className="px-4 py-3">
                          <p className="font-medium tracking-wide">{invoice.invoiceNumber}</p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {invoice.source === "order"
                              ? "Order receipt"
                              : profileOf(invoice.profileKey)?.businessName ?? invoice.profileKey}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p>{invoice.customer.name || "—"}</p>
                          <p className="text-xs text-muted-foreground">{invoice.customer.email || "—"}</p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{formatDate(invoice.issuedAt)}</td>
                        <td className="px-4 py-3">
                          <span className={invoice.status === "overdue" ? "text-destructive" : "text-muted-foreground"}>
                            {formatDate(invoice.dueAt)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMinor(invoice.amounts.totalMinor, invoice.currency)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMinor(invoice.amounts.balanceDueMinor, invoice.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex w-fit border px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] ${statusTone(invoice.status, invoice.cancelled)}`}>
                            {STATUS_LABELS[invoice.status] ?? invoice.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openDetail(invoice.id)}
                              className="inline-flex items-center gap-1 border border-border px-2.5 py-1.5 text-[11px] hover:bg-secondary"
                              title={`Open ${invoice.invoiceNumber}`}
                            >
                              <ChevronRight className="size-3" /> View
                            </button>
                            {invoice.source === "manual" && !invoice.finalized && canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEdit(invoice)}
                                  className="inline-flex items-center gap-1 border border-border px-2.5 py-1.5 text-[11px] hover:bg-secondary"
                                  title={`Edit ${invoice.invoiceNumber}`}
                                >
                                  <Pencil className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void finalize(invoice)}
                                  disabled={busy === `finalize-${invoice.id}`}
                                  className="inline-flex items-center gap-1 border border-champagne/60 px-2.5 py-1.5 text-[11px] text-champagne hover:bg-champagne/10 disabled:opacity-40"
                                  title={`Finalize ${invoice.invoiceNumber}`}
                                >
                                  <ShieldCheck className="size-3" />
                                </button>
                              </>
                            )}
                            {invoice.source === "manual" && invoice.finalized && (
                              <button
                                type="button"
                                onClick={() => duplicate(invoice)}
                                disabled={!canWrite}
                                className="inline-flex items-center gap-1 border border-border px-2 py-1.5 text-[11px] hover:bg-secondary disabled:opacity-40"
                                title={`Duplicate ${invoice.invoiceNumber}`}
                              >
                                <Files className="size-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void downloadPdf(invoice)}
                              disabled={busy === `pdf-${invoice.id}`}
                              className="inline-flex items-center gap-1 border border-border px-2 py-1.5 text-[11px] hover:bg-secondary disabled:opacity-40"
                              title={`Download ${invoice.invoiceNumber}.pdf`}
                            >
                              <Download className="size-3" />
                            </button>
                            {shareable && (
                              <button
                                type="button"
                                onClick={() => void copyLink(invoice)}
                                className="inline-flex items-center gap-1 border border-border px-2 py-1.5 text-[11px] hover:bg-secondary"
                                title={`Copy public link for ${invoice.invoiceNumber}`}
                              >
                                <Copy className="size-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {view === "profiles" && profileDraft && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          {profiles.map((profile) => {
            const draft = profileDraft[profile.profileKey] ?? profile;
            const patch = (next: Partial<InvoiceProfile>) =>
              setProfileDraft((current) => current ? { ...current, [profile.profileKey]: { ...draft, ...next } } : current);
            return (
              <form
                key={profile.profileKey}
                onSubmit={(event) => { event.preventDefault(); void saveProfile(profile.profileKey); }}
                className="border border-border p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="label-caps text-[11px] text-champagne">{profile.profileKey.replace("_", " ")}</p>
                    <h3 className="font-display mt-1 text-xl">{draft.businessName}</h3>
                  </div>
                  <FilePlus2 className="size-5 text-muted-foreground" strokeWidth={1.5} />
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor={`p-name-${profile.profileKey}`}>Business name</label>
                    <input id={`p-name-${profile.profileKey}`} value={draft.businessName} onChange={(event) => patch({ businessName: event.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-email-${profile.profileKey}`}>Email</label>
                    <input id={`p-email-${profile.profileKey}`} type="email" value={draft.email} onChange={(event) => patch({ email: event.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-phone-${profile.profileKey}`}>Phone</label>
                    <input id={`p-phone-${profile.profileKey}`} value={draft.phone ?? ""} onChange={(event) => patch({ phone: event.target.value })} className={inputCls} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor={`p-address-${profile.profileKey}`}>Address</label>
                    <input id={`p-address-${profile.profileKey}`} value={draft.address ?? ""} onChange={(event) => patch({ address: event.target.value })} className={inputCls} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor={`p-web-${profile.profileKey}`}>Website</label>
                    <input id={`p-web-${profile.profileKey}`} value={draft.website ?? ""} onChange={(event) => patch({ website: event.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-currency-${profile.profileKey}`}>Currency</label>
                    <input id={`p-currency-${profile.profileKey}`} value={draft.currency} maxLength={3} onChange={(event) => patch({ currency: event.target.value.toUpperCase() })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-prefix-${profile.profileKey}`}>Invoice prefix</label>
                    <input id={`p-prefix-${profile.profileKey}`} value={draft.invoicePrefix} onChange={(event) => patch({ invoicePrefix: event.target.value.toUpperCase() })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-due-${profile.profileKey}`}>Due days</label>
                    <input id={`p-due-${profile.profileKey}`} type="number" min={0} max={90} value={draft.defaultDueDays} onChange={(event) => patch({ defaultDueDays: Number(event.target.value) })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-tax-${profile.profileKey}`}>Default tax rate %</label>
                    <input
                      id={`p-tax-${profile.profileKey}`}
                      inputMode="decimal"
                      value={rateText[profile.profileKey] ?? bpToPercent(draft.defaultTaxRateBp)}
                      onChange={(event) => {
                        const raw = event.target.value;
                        setRateText((current) => ({ ...current, [profile.profileKey]: raw }));
                        const bp = percentToBp(raw);
                        if (bp !== null) patch({ defaultTaxRateBp: bp });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor={`p-label-${profile.profileKey}`}>Tax label</label>
                    <input id={`p-label-${profile.profileKey}`} value={draft.taxLabel} onChange={(event) => patch({ taxLabel: event.target.value })} className={inputCls} />
                  </div>
                  <div className="flex flex-col justify-end gap-2 text-xs">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={draft.taxInclusive} onChange={(event) => patch({ taxInclusive: event.target.checked })} />
                      Prices include tax
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={draft.shippingTaxable} onChange={(event) => patch({ shippingTaxable: event.target.checked })} />
                      Shipping is taxable
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor={`p-foot-${profile.profileKey}`}>Footer note</label>
                    <input id={`p-foot-${profile.profileKey}`} value={draft.footerNote ?? ""} onChange={(event) => patch({ footerNote: event.target.value })} className={inputCls} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls} htmlFor={`p-pay-${profile.profileKey}`}>Payment instructions</label>
                    <textarea id={`p-pay-${profile.profileKey}`} rows={3} value={draft.paymentInstructions ?? ""} onChange={(event) => patch({ paymentInstructions: event.target.value })} className={`${inputCls} resize-y`} />
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <button type="submit" disabled={!canWrite || busy === `profile-${profile.profileKey}`} className={`${btnPrimary} h-10 px-5`}>
                    <Check className="size-4" /> {busy === `profile-${profile.profileKey}` ? "Saving…" : "Save profile"}
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      )}

      {view === "editor" && editor && (
        <form onSubmit={saveEditor} className="mt-6 border border-champagne/40 bg-secondary/20">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
            <div>
              <p className="label-caps text-[11px] text-champagne">{editor.id ? "Edit draft" : "New invoice"}</p>
              <h3 className="font-display mt-1 text-xl">
                {editor.id ? editor.customerName || "Draft invoice" : "A new invoice"}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setView("list"); setEditor(null); }} className="label-caps border border-border px-4 py-2.5 hover:bg-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy === "save"} className={`${btnPrimary} h-10 px-5`}>
                {busy === "save" ? "Saving…" : editor.id ? "Save draft" : "Create draft"}
              </button>
            </div>
          </div>

          <div className="grid gap-7 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="inv-profile">Business</label>
                  <select
                    id="inv-profile"
                    value={editor.profileKey}
                    onChange={(event) => {
                      const next = profileOf(event.target.value);
                      patchEditor({
                        profileKey: event.target.value,
                        taxLabel: next?.taxLabel ?? editor.taxLabel,
                        taxRate: bpToPercent(next?.defaultTaxRateBp ?? 0),
                        taxInclusive: next?.taxInclusive ?? false,
                        taxShipping: next?.shippingTaxable ?? false,
                        dueDate: editor.id ? editor.dueDate : addDaysISO(next?.defaultDueDays ?? 14),
                      });
                    }}
                    className={inputCls}
                  >
                    {profiles.map((profile) => (
                      <option key={profile.profileKey} value={profile.profileKey}>
                        {profile.businessName} · {profile.currency}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="inv-name">Client name</label>
                  <input id="inv-name" required value={editor.customerName} onChange={(event) => patchEditor({ customerName: event.target.value })} className={inputCls} placeholder="Collector or client" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="inv-email">Email</label>
                  <input id="inv-email" type="email" required value={editor.email} onChange={(event) => patchEditor({ email: event.target.value })} className={inputCls} placeholder="client@example.com" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="inv-phone">Phone (optional)</label>
                  <input id="inv-phone" value={editor.phone} onChange={(event) => patchEditor({ phone: event.target.value })} className={inputCls} placeholder="+255 …" />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls} htmlFor="inv-address">Billing address (optional)</label>
                  <textarea id="inv-address" rows={3} value={editor.address} onChange={(event) => patchEditor({ address: event.target.value })} className={`${inputCls} resize-y`} placeholder={"Street\nCity\nCountry"} />
                </div>
              </div>

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="label-caps text-[11px] text-champagne">Lines</p>
                  <div className="flex flex-wrap gap-2">
                    {catalog.length > 0 && (
                      <select
                        aria-label="Add a Safari Store product"
                        value=""
                        onChange={(event) => {
                          const product = catalog.find((entry) => entry.id === event.target.value);
                          if (!product) return;
                          patchEditor({
                            items: [...editor.items, {
                              ...blankLine(),
                              description: product.name,
                              detail: `${product.category}${product.sku ? ` · ${product.sku}` : ""}`,
                              unitPrice: String(product.price),
                              catalogProductId: product.id,
                            }],
                          });
                        }}
                        className={`${inputCls} w-52 py-2 text-xs`}
                      >
                        <option value="">Add Safari Store product…</option>
                        {catalog.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} · TZS {product.price.toLocaleString("en-GB")}
                          </option>
                        ))}
                      </select>
                    )}
                    <button type="button" onClick={() => patchEditor({ items: [...editor.items, blankLine()] })} className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 text-[11px] hover:bg-secondary">
                      <Plus className="size-3" /> Custom line
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  {editor.items.map((line, index) => (
                    <div key={line.id} className="border border-border p-3">
                      <div className="grid gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <label className={labelCls} htmlFor={`line-desc-${line.id}`}>Line {index + 1}</label>
                          <input id={`line-desc-${line.id}`} required value={line.description} onChange={(event) => patchLine(line.id, { description: event.target.value })} className={inputCls} placeholder="Archive print" />
                        </div>
                        <div className="sm:col-span-6">
                          <label className={labelCls} htmlFor={`line-detail-${line.id}`}>Detail (optional)</label>
                          <input id={`line-detail-${line.id}`} value={line.detail} onChange={(event) => patchLine(line.id, { detail: event.target.value })} className={inputCls} placeholder="70 × 100 cm · oak frame" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={labelCls} htmlFor={`line-qty-${line.id}`}>Qty</label>
                          <input id={`line-qty-${line.id}`} type="number" min={1} max={999} step={1} required value={line.quantity} onChange={(event) => patchLine(line.id, { quantity: event.target.value })} className={inputCls} />
                        </div>
                        <div className="sm:col-span-3">
                          <label className={labelCls} htmlFor={`line-price-${line.id}`}>Unit price ({previewCurrency})</label>
                          <input id={`line-price-${line.id}`} inputMode="decimal" required value={line.unitPrice} onChange={(event) => patchLine(line.id, { unitPrice: event.target.value })} className={inputCls} placeholder="330.00" />
                        </div>
                        <div className="sm:col-span-2">
                          <label className={labelCls} htmlFor={`line-rate-${line.id}`}>Rate %</label>
                          <input
                            id={`line-rate-${line.id}`}
                            inputMode="decimal"
                            value={line.taxRateBp === null ? "" : bpToPercent(line.taxRateBp)}
                            onChange={(event) => {
                              const raw = event.target.value.trim();
                              patchLine(line.id, { taxRateBp: raw ? percentToBp(raw) : null });
                            }}
                            className={inputCls}
                            placeholder={bpToPercent(rateBp ?? 0)}
                          />
                        </div>
                        <div className="flex items-end gap-3 sm:col-span-3">
                          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                            <input type="checkbox" checked={line.taxable} onChange={(event) => patchLine(line.id, { taxable: event.target.checked })} />
                            Taxable
                          </label>
                        </div>
                        <div className="flex items-end justify-between gap-2 sm:col-span-6">
                          <p className="text-xs text-muted-foreground">
                            Line
                            <span className="ml-2 text-sm tabular-nums text-foreground">
                              {formatMinor((Number(line.quantity) || 0) * (moneyToMinor(line.unitPrice) ?? 0), previewCurrency)}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => patchEditor({ items: editor.items.filter((row) => row.id !== line.id) })}
                            disabled={editor.items.length === 1}
                            className="inline-flex items-center gap-1 border border-border px-2.5 py-2 text-xs text-muted-foreground hover:bg-secondary disabled:opacity-40"
                            aria-label={`Remove line ${index + 1}`}
                          >
                            <X className="size-3.5" /> Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelCls} htmlFor="inv-notes">Note (optional)</label>
                <textarea id="inv-notes" rows={3} value={editor.notes} onChange={(event) => patchEditor({ notes: event.target.value })} className={`${inputCls} resize-y`} placeholder="Production, delivery or certificate details." />
              </div>
            </div>

            <aside className="space-y-4 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div>
                <p className="label-caps mb-3 text-[11px] text-champagne">Tax for this invoice</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <div>
                    <label className={labelCls} htmlFor="inv-tax-label">Label</label>
                    <input id="inv-tax-label" value={editor.taxLabel} onChange={(event) => patchEditor({ taxLabel: event.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="inv-tax-rate">Default rate %</label>
                    <input id="inv-tax-rate" inputMode="decimal" value={editor.taxRate} onChange={(event) => patchEditor({ taxRate: event.target.value })} className={inputCls} />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={editor.taxInclusive} onChange={(event) => patchEditor({ taxInclusive: event.target.checked })} />
                    Prices include tax
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={editor.taxShipping} onChange={(event) => patchEditor({ taxShipping: event.target.checked })} />
                    Tax shipping
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={editor.taxExempt} onChange={(event) => patchEditor({ taxExempt: event.target.checked })} />
                    Tax exempt
                  </label>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div>
                  <label className={labelCls} htmlFor="inv-shipping">Shipping ({previewCurrency})</label>
                  <input id="inv-shipping" inputMode="decimal" value={editor.shipping} onChange={(event) => patchEditor({ shipping: event.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="inv-discount">Discount ({previewCurrency})</label>
                  <input id="inv-discount" inputMode="decimal" value={editor.discount} onChange={(event) => patchEditor({ discount: event.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="inv-due">Due date</label>
                  <input id="inv-due" type="date" value={editor.dueDate} onChange={(event) => patchEditor({ dueDate: event.target.value })} className={inputCls} />
                </div>
              </div>

              <dl className="space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="tabular-nums">{formatMinor(preview?.amounts.subtotalMinor ?? 0, previewCurrency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Discount</dt>
                  <dd className="tabular-nums">{(preview?.amounts.discountMinor ?? 0) > 0 ? `−${formatMinor(preview?.amounts.discountMinor ?? 0, previewCurrency)}` : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd className="tabular-nums">{formatMinor(preview?.amounts.shippingMinor ?? 0, previewCurrency)}</dd>
                </div>
                {preview && preview.taxBreakdown.length > 0 ? (
                  preview.taxBreakdown.map((bucket) => (
                    <div key={bucket.rateBp} className="flex justify-between">
                      <dt className="text-muted-foreground">
                        {editor.taxLabel || "VAT"} {bucket.rateBp / 100}%{editor.taxInclusive ? " (included)" : ""}
                      </dt>
                      <dd className="tabular-nums">{formatMinor(bucket.taxMinor, previewCurrency)}</dd>
                    </div>
                  ))
                ) : (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{editor.taxExempt ? "Tax" : editor.taxLabel || "VAT"}</dt>
                    <dd className="tabular-nums">{editor.taxExempt ? "Exempt" : formatMinor(0, previewCurrency)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-2 text-base">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{formatMinor(preview?.amounts.totalMinor ?? 0, previewCurrency)}</dd>
                </div>
              </dl>
              {preview?.error && <p className="text-xs text-destructive">{preview.error}</p>}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Figures mirror the server engine exactly. Finalizing freezes items, tax and totals and issues the QR.
              </p>
            </aside>
          </div>
        </form>
      )}

      {view === "detail" && (
        <div className="mt-6">
          {!detail ? (
            <p className="label-caps text-muted-foreground">{busy ? "Working…" : "Loading invoice…"}</p>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="label-caps text-[11px] text-champagne">
                    {detail.invoice.source === "order" ? "Order receipt" : "Studio invoice"}
                  </p>
                  <h3 className="font-display mt-1 text-2xl">{detail.invoice.invoiceNumber}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {detail.invoice.customer.name || "—"} · {detail.invoice.customer.email || "—"}
                    {detail.invoice.correctsInvoiceId ? " · Correction of an earlier invoice" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void downloadPdf(detail.invoice)} disabled={busy === `pdf-${detail.invoice.id}`} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary disabled:opacity-50">
                    <Download className="size-3.5" /> PDF
                  </button>
                  <button type="button" onClick={() => void printInvoice(detail.invoice)} disabled={busy === `print-${detail.invoice.id}`} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary disabled:opacity-50">
                    <Printer className="size-3.5" /> Print
                  </button>
                  {detail.invoice.source === "manual" && !detail.invoice.finalized && canWrite && (
                    <>
                      <button type="button" onClick={() => startEdit(detail.invoice)} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary">
                        <Pencil className="size-3.5" /> Edit draft
                      </button>
                      <button type="button" onClick={() => void finalize(detail.invoice)} disabled={busy === `finalize-${detail.invoice.id}`} className={`${btnPrimary} h-10 px-5`}>
                        <ShieldCheck className="size-4" /> Finalize
                      </button>
                    </>
                  )}
                  {detail.invoice.source === "manual" && detail.invoice.finalized && !detail.invoice.cancelled && detail.invoice.hasVerification && (
                    <button
                      type="button"
                      onClick={() => {
                        const link = verificationLink(detail.invoice);
                        if (link) void copyText(link, `Verification link for ${detail.invoice.invoiceNumber} copied.`);
                      }}
                      className="label-caps inline-flex items-center gap-2 border border-champagne/60 px-4 py-2.5 text-champagne hover:bg-champagne/10"
                    >
                      <Copy className="size-3.5" /> Verify link
                    </button>
                  )}
                  {detail.invoice.source === "manual" && detail.invoice.finalized && !detail.invoice.cancelled && !detail.invoice.hasVerification && canWrite && (
                    <button type="button" onClick={() => void issueVerification(detail.invoice)} disabled={busy === "verification"} className="label-caps inline-flex items-center gap-2 border border-champagne/60 px-4 py-2.5 text-champagne hover:bg-champagne/10 disabled:opacity-50">
                      <ShieldCheck className="size-3.5" /> Issue verification
                    </button>
                  )}
                </div>
              </div>

              <InvoiceSheet invoice={detail.invoice} className="border border-border shadow-sm" />

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="border border-border p-4">
                  <div className="flex items-center justify-between">
                    <p className="label-caps text-[11px] text-champagne">Payments</p>
                    <p className="text-xs text-muted-foreground">
                      Paid {formatMinor(detail.invoice.amounts.amountPaidMinor, detail.invoice.currency)} of{" "}
                      {formatMinor(detail.invoice.amounts.totalMinor, detail.invoice.currency)}
                    </p>
                  </div>
                  {detail.payments.length === 0 ? (
                    <p className="mt-3 text-xs text-muted-foreground">No payments recorded yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-border text-xs">
                      {detail.payments.map((payment) => (
                        <li key={payment.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                          <div>
                            <p className="text-foreground">{METHOD_LABELS[payment.method] ?? payment.method}</p>
                            <p className="text-muted-foreground">
                              {formatDate(payment.createdAt)} · {payment.source === "webhook" ? `Verified${payment.provider ? ` · ${payment.provider}` : ""}` : `Recorded by ${payment.recordedBy ?? "studio"}`}
                              {payment.reference ? ` · ${payment.reference}` : ""}
                            </p>
                          </div>
                          <p className="tabular-nums">{formatMinor(payment.amountMinor, payment.currency)}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {canWrite && canRecordPayment && (
                    <div className="mt-4 space-y-2 border-t border-border pt-4">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <label className={labelCls} htmlFor="pay-amount">Amount ({detail.invoice.currency})</label>
                            {detail.invoice.amounts.balanceDueMinor > 0 && (
                              <button
                                type="button"
                                onClick={() => setPaymentForm((current) => ({ ...current, amount: minorInput(detail.invoice.amounts.balanceDueMinor) }))}
                                className="text-[11px] text-champagne hover:underline"
                              >
                                Full balance
                              </button>
                            )}
                          </div>
                          <input
                            id="pay-amount"
                            inputMode="decimal"
                            value={paymentForm.amount}
                            onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))}
                            placeholder={minorInput(detail.invoice.amounts.balanceDueMinor)}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls} htmlFor="pay-method">Method</label>
                          <select id="pay-method" value={paymentForm.method} onChange={(event) => setPaymentForm((current) => ({ ...current, method: event.target.value }))} className={inputCls}>
                            {PAYMENT_METHODS.map((method) => (
                              <option key={method} value={method}>{METHOD_LABELS[method]}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className={labelCls} htmlFor="pay-ref">Reference (optional)</label>
                          <input id="pay-ref" value={paymentForm.reference} onChange={(event) => setPaymentForm((current) => ({ ...current, reference: event.target.value }))} className={inputCls} placeholder="Bank or mobile money reference" />
                        </div>
                      </div>
                      <button type="button" onClick={() => void recordPayment()} disabled={busy === "payment"} className={`${btnPrimary} h-10 w-full px-5`}>
                        <Send className="size-4" /> Record payment
                      </button>
                    </div>
                  )}
                  {detail.invoice.cancelled && (
                    <p className="mt-3 border border-line/50 px-3 py-2 text-xs text-muted-foreground">
                      Cancelled{detail.invoice.cancelReason ? ` · ${detail.invoice.cancelReason}` : ""}. The ledger stays for audit.
                    </p>
                  )}
                </div>

                <div className="border border-border p-4">
                  <p className="label-caps text-[11px] text-champagne">History</p>
                  {detail.events.length === 0 ? (
                    <p className="mt-3 text-xs text-muted-foreground">No events recorded yet.</p>
                  ) : (
                    <ul className="mt-3 space-y-2 text-xs">
                      {detail.events.map((event) => (
                        <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2 last:border-b-0 last:pb-0">
                          <span>{EVENT_LABELS[event.event] ?? event.event}</span>
                          <span className="text-muted-foreground">{formatDate(event.createdAt)}{event.actor ? ` · ${event.actor}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {canWrite && detail.invoice.source === "manual" && !detail.invoice.cancelled && (
                    <div className="mt-4 space-y-2 border-t border-border pt-4">
                      <label className={labelCls} htmlFor="inv-reason">Reason (cancel or correction)</label>
                      <input id="inv-reason" value={reason} onChange={(event) => setReason(event.target.value)} className={inputCls} placeholder="Short, auditable reason" />
                      <div className="flex flex-wrap gap-2">
                        {detail.invoice.source === "manual" && (
                          <button type="button" onClick={() => void cancelInvoice()} disabled={busy === "cancel"} className="inline-flex items-center gap-1.5 border border-destructive/60 px-3 py-2 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-40">
                            <Ban className="size-3.5" /> {detail.invoice.finalized ? "Cancel invoice" : "Discard draft"}
                          </button>
                        )}
                        {detail.invoice.finalized && (
                          <button type="button" onClick={() => void correctInvoice()} disabled={busy === "correct"} className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-xs hover:bg-secondary disabled:opacity-40">
                            <Files className="size-3.5" /> Correct with a linked draft
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {printTarget && createPortal(
        <div className="invoice-print-portal">
          <InvoiceSheet invoice={printTarget} />
        </div>,
        document.body,
      )}
    </section>
  );
}
