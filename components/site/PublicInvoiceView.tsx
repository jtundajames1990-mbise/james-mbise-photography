import { ShieldCheck } from "lucide-react";
import {
  formatDate,
  formatMinor,
  STATUS_LABELS,
  type PublicInvoice,
} from "@/lib/invoice";

const STATUS_TONE: Record<string, string> = {
  paid: "border-[#3f7d5f] text-[#3f7d5f]",
  pending: "border-[#7a5b2c] text-[#7a5b2c]",
  partially_paid: "border-[#7a5b2c] text-[#7a5b2c]",
  overdue: "border-[#8c3b2f] text-[#8c3b2f]",
  cancelled: "border-[#8c3b2f]/60 text-[#8c3b2f]",
  draft: "border-[#686a62]/50 text-[#686a62]",
};

// The shared read-only receipt surface for /invoice/<number> and
// /invoice/verify/<token>. The API has already stripped customer details, so
// nothing private can leak through here even if the markup changes.
export function PublicInvoiceView({
  invoice,
  notice,
}: {
  invoice: PublicInvoice;
  notice?: string;
}) {
  const currency = invoice.currency;
  const money = (minor: number) => formatMinor(minor, currency);
  const status = invoice.status;
  const buckets = invoice.taxBreakdown ?? [];
  const tone = STATUS_TONE[status] ?? "border-[#686a62]/50 text-[#686a62]";

  return (
    <article
      className="mx-auto w-full max-w-[820px] border border-forest/25 bg-ivory text-forest shadow-sm"
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as React.CSSProperties}
    >
      <header className="flex flex-wrap items-start justify-between gap-5 bg-forest px-5 py-6 text-ivory sm:px-9 sm:py-8">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.32em]">James Mbise</p>
          <p className="mt-1 text-[8px] uppercase tracking-[0.28em] text-ivory/70">
            Verified invoice
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-sm font-semibold">{invoice.issuer.businessName}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-ivory/75">
            {[invoice.issuer.address, invoice.issuer.email].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      <div className="h-1 w-full bg-champagne" />

      <div className="px-5 py-6 sm:px-9">
        {notice && (
          <p className="mb-5 border border-[#7a5b2c]/40 bg-[#c5a36a]/10 px-3 py-2 text-xs leading-relaxed text-[#5c4522]">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-forest/25 pb-5">
          <div>
            <p className="text-[9px] uppercase tracking-[0.22em] text-[#686a62]">Invoice</p>
            <p className="mt-1 font-display text-xl tracking-wide">{invoice.invoiceNumber}</p>
            <p className="mt-2 text-xs text-[#686a62]">
              Issued {formatDate(invoice.issuedAt)}
              {invoice.dueAt ? ` · Due ${formatDate(invoice.dueAt)}` : ""}
            </p>
          </div>
          <div className="sm:text-right">
            <span className={`inline-flex border px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] ${tone}`}>
              {STATUS_LABELS[status] ?? status}
            </span>
            {invoice.cancelled && invoice.finalizedAt && (
              <p className="mt-2 text-[11px] text-[#8c3b2f]">This invoice stands as cancelled.</p>
            )}
          </div>
        </div>

        <table className="mt-5 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-forest text-left">
              <th className="py-2 text-[9px] font-semibold uppercase tracking-[0.16em]">Item</th>
              <th className="py-2 text-right text-[9px] font-semibold uppercase tracking-[0.16em]">Qty</th>
              <th className="py-2 text-right text-[9px] font-semibold uppercase tracking-[0.16em]">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={`${item.description}-${index}`} className="border-b border-forest/15 align-top">
                <td className="py-3 pr-3">
                  <p className="text-[13px] font-semibold leading-snug">{item.description}</p>
                  {item.detail && <p className="mt-0.5 text-[11px] text-[#686a62]">{item.detail}</p>}
                </td>
                <td className="py-3 text-right tabular-nums">{item.quantity}</td>
                <td className="py-3 text-right tabular-nums">{money(item.totalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:justify-between">
          <div className="max-w-[60%] text-[11px] leading-relaxed text-[#3f4440]">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#3f7d5f]">
              <ShieldCheck className="size-3.5" /> Authentic studio record
            </p>
            <p className="mt-2">
              This page is read-only. It shows the issued invoice exactly as finalised by the studio;
              opening it can never change the payment status.
            </p>
            {invoice.issuer.paymentInstructions && (
              <p className="mt-3 text-[#686a62]">{invoice.issuer.paymentInstructions}</p>
            )}
          </div>
          <dl className="w-full max-w-[280px] space-y-1.5 text-sm sm:self-start">
            <div className="flex justify-between">
              <dt className="text-[#686a62]">Subtotal</dt>
              <dd className="tabular-nums">{money(invoice.amounts.subtotalMinor)}</dd>
            </div>
            {invoice.amounts.discountMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">Discount</dt>
                <dd className="tabular-nums">−{money(invoice.amounts.discountMinor)}</dd>
              </div>
            )}
            {invoice.amounts.shippingMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">Shipping</dt>
                <dd className="tabular-nums">{money(invoice.amounts.shippingMinor)}</dd>
              </div>
            )}
            {buckets.length > 1 ? (
              buckets.map((bucket) => (
                <div key={bucket.rateBp} className="flex justify-between">
                  <dt className="text-[#686a62]">
                    {invoice.taxSettings.label} {bucket.rateBp / 100}%{invoice.taxSettings.inclusive ? " (included)" : ""}
                  </dt>
                  <dd className="tabular-nums">{money(bucket.taxMinor)}</dd>
                </div>
              ))
            ) : (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">
                  {invoice.taxSettings.exempt ? "Tax" : invoice.taxSettings.label}
                  {!invoice.taxSettings.exempt && invoice.taxSettings.inclusive ? " (included)" : ""}
                </dt>
                <dd className="tabular-nums">
                  {invoice.taxSettings.exempt ? "Exempt" : money(invoice.amounts.taxMinor)}
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-forest pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(invoice.amounts.totalMinor)}</dd>
            </div>
            {invoice.amounts.amountPaidMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">Paid</dt>
                <dd className="tabular-nums">−{money(invoice.amounts.amountPaidMinor)}</dd>
              </div>
            )}
            <div className="flex justify-between text-sm font-semibold text-forest">
              <dt>Balance due</dt>
              <dd className="tabular-nums">{money(invoice.amounts.balanceDueMinor)}</dd>
            </div>
          </dl>
        </div>

        <footer className="mt-7 border-t border-forest/25 pt-4 text-[10px] leading-relaxed text-[#686a62]">
          <p>{invoice.issuer.footerNote}</p>
          <p className="mt-1">
            {[invoice.issuer.website, invoice.issuer.phone].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-2">
            Only the studio desk or a signed payment-provider event can record a payment. If anything here
            looks wrong, contact {invoice.issuer.email} before paying.
          </p>
        </footer>
      </div>
    </article>
  );
}
