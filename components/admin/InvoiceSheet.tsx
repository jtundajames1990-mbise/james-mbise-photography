import { useEffect, useState } from "react";
import { buildQrSymbol, type QrSymbol } from "@/lib/qr";
import { QrMark } from "@/components/site/QrMark";
import {
  formatDate,
  formatMinor,
  invoiceVerifyUrl,
  STATUS_LABELS,
  type Invoice,
} from "@/lib/invoice";

function useQrSymbol(value: string | null) {
  const [symbol, setSymbol] = useState<QrSymbol | null>(null);
  useEffect(() => {
    let alive = true;
    setSymbol(null);
    if (!value) return () => { alive = false; };
    void buildQrSymbol(value).then((next) => {
      if (alive) setSymbol(next);
    }).catch(() => {});
    return () => { alive = false; };
  }, [value]);
  return symbol;
}

function StatusPill({ invoice }: { invoice: Invoice }) {
  const tone = invoice.cancelled
    ? "border-[#8c3b2f]/50 text-[#8c3b2f]"
    : invoice.status === "paid"
      ? "border-forest/60 text-forest"
      : invoice.status === "overdue"
        ? "border-[#8c3b2f] text-[#8c3b2f]"
        : "border-[#7a5b2c]/60 text-[#7a5b2c]";
  return (
    <span className={`inline-flex border px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] ${tone}`}>
      {STATUS_LABELS[invoice.status] ?? invoice.status}
    </span>
  );
}

// A4 print surface: forest masthead, champagne rules, itemised table, tax
// breakdown and the verification QR. Used in the desk and inside the print
// portal; measurements are in millimetres so the PDF and paper agree.
export function InvoiceSheet({ invoice, className = "" }: { invoice: Invoice; className?: string }) {
  const { currency, amounts, issuer, taxSettings } = invoice;
  const token = invoice.verificationToken ?? null;
  const verifyUrl = token ? invoiceVerifyUrl(token) : null;
  const symbol = useQrSymbol(verifyUrl);
  const money = (minor: number) => formatMinor(minor, currency);
  const buckets = invoice.taxBreakdown ?? [];

  return (
    <article
      className={`invoice-sheet relative mx-auto w-full max-w-[210mm] bg-ivory text-[#252724] ${className}`}
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as React.CSSProperties}
    >
      <header className="flex flex-wrap items-start justify-between gap-6 bg-forest px-8 py-8 text-ivory sm:px-10">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.34em]">James Mbise</p>
          <p className="mt-1.5 text-[8px] uppercase tracking-[0.3em] text-ivory/70">
            Wildlife photography
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-sm font-semibold tracking-wide">{issuer.businessName}</p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-ivory/75">
            {[issuer.address, issuer.email, issuer.phone].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      <div className="h-1 w-full bg-champagne" />

      <div className="px-8 py-7 sm:px-10">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-[#173d32]/25 pb-6">
          <div className="min-w-[240px]">
            <p className="text-[9px] uppercase tracking-[0.22em] text-[#686a62]">Billed to</p>
            <p className="mt-2 text-sm font-semibold">{invoice.customer.name}</p>
            {invoice.customer.address && (
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#3f4440]">
                {invoice.customer.address}
              </p>
            )}
            <p className="mt-1 text-xs text-[#686a62]">{invoice.customer.email}</p>
            {invoice.customer.phone && <p className="text-xs text-[#686a62]">{invoice.customer.phone}</p>}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[9px] uppercase tracking-[0.22em] text-[#686a62]">Invoice</p>
            <p className="mt-1 font-display text-lg tracking-wide">{invoice.invoiceNumber}</p>
            <dl className="mt-3 space-y-1 text-[11px] text-[#3f4440]">
              <div className="flex gap-2 sm:justify-end">
                <dt className="text-[#686a62]">Issued</dt>
                <dd>{formatDate(invoice.issuedAt)}</dd>
              </div>
              <div className="flex gap-2 sm:justify-end">
                <dt className="text-[#686a62]">Due</dt>
                <dd>{formatDate(invoice.dueAt)}</dd>
              </div>
            </dl>
            <div className="mt-3 flex sm:justify-end">
              <StatusPill invoice={invoice} />
            </div>
          </div>
        </div>

        <table className="mt-6 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#173d32] text-left">
              <th className="py-2 text-[9px] font-semibold uppercase tracking-[0.16em]">Description</th>
              <th className="py-2 text-right text-[9px] font-semibold uppercase tracking-[0.16em]">Qty</th>
              <th className="py-2 text-right text-[9px] font-semibold uppercase tracking-[0.16em]">Unit</th>
              <th className="py-2 text-right text-[9px] font-semibold uppercase tracking-[0.16em]">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={`${item.description}-${index}`} className="border-b border-[#173d32]/15 align-top">
                <td className="py-3 pr-4">
                  <p className="text-[12px] font-semibold leading-snug">{item.description}</p>
                  {item.detail && <p className="mt-0.5 text-[10px] text-[#686a62]">{item.detail}</p>}
                  {item.taxRateBp > 0 && (
                    <p className="mt-0.5 text-[9px] uppercase tracking-[0.12em] text-[#7a5b2c]">
                      {taxSettings.label} {item.taxRateBp / 100}%
                    </p>
                  )}
                </td>
                <td className="py-3 text-right tabular-nums">{item.quantity}</td>
                <td className="py-3 text-right tabular-nums">{money(item.unitPriceMinor)}</td>
                <td className="py-3 text-right tabular-nums">{money(item.subtotalMinor - item.discountMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:justify-between">
          <div className="max-w-[62%] text-[10px] leading-relaxed text-[#3f4440]">
            {invoice.cancelled && (
              <p className="mb-3 inline-flex border border-[#8c3b2f] px-2 py-1 text-[9px] uppercase tracking-[0.2em] text-[#8c3b2f]">
                Cancelled{invoice.cancelReason ? ` · ${invoice.cancelReason}` : ""}
              </p>
            )}
            {invoice.notes && (
              <>
                <p className="text-[9px] uppercase tracking-[0.18em] text-[#686a62]">Note</p>
                <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
              </>
            )}
            <p className="mt-3 text-[9px] uppercase tracking-[0.18em] text-[#686a62]">Payment</p>
            <p className="mt-1 whitespace-pre-line">
              {issuer.paymentInstructions || "Contact the studio for current payment details."}
            </p>
          </div>
          <dl className="w-full max-w-[280px] space-y-1.5 self-start text-xs">
            <div className="flex justify-between">
              <dt className="text-[#686a62]">Subtotal</dt>
              <dd className="tabular-nums">{money(amounts.subtotalMinor)}</dd>
            </div>
            {amounts.discountMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">Discount</dt>
                <dd className="tabular-nums">−{money(amounts.discountMinor)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#686a62]">Shipping</dt>
              <dd className="tabular-nums">{money(amounts.shippingMinor)}</dd>
            </div>
            {buckets.length > 1 ? (
              buckets.map((bucket) => (
                <div key={bucket.rateBp} className="flex justify-between">
                  <dt className="text-[#686a62]">
                    {taxSettings.label} {bucket.rateBp / 100}%{taxSettings.inclusive ? " (included)" : ""}
                  </dt>
                  <dd className="tabular-nums">{money(bucket.taxMinor)}</dd>
                </div>
              ))
            ) : (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">
                  {taxSettings.exempt ? "Tax" : taxSettings.label}{" "}
                  {!taxSettings.exempt && taxSettings.inclusive ? "(included)" : ""}
                </dt>
                <dd className="tabular-nums">
                  {taxSettings.exempt ? "Exempt" : money(amounts.taxMinor)}
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-[#173d32] pt-2 text-sm font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(amounts.totalMinor)}</dd>
            </div>
            {amounts.amountPaidMinor > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#686a62]">Paid</dt>
                <dd className="tabular-nums">−{money(amounts.amountPaidMinor)}</dd>
              </div>
            )}
            <div className="flex justify-between text-sm font-semibold text-forest">
              <dt>Balance due</dt>
              <dd className="tabular-nums">{money(amounts.balanceDueMinor)}</dd>
            </div>
          </dl>
        </div>

        <footer className="mt-8 flex items-end justify-between gap-6 border-t border-[#173d32]/25 pt-4">
          <div className="text-[9px] leading-relaxed text-[#686a62]">
            <p>{issuer.footerNote || "James Mbise · Arusha, Tanzania"}</p>
            <p className="mt-1">{issuer.website}</p>
            <p className="mt-1">
              {invoice.invoiceNumber} · {formatDate(invoice.issuedAt)}
            </p>
          </div>
          {verifyUrl && (
            <div className="shrink-0 text-right">
              <div className="ml-auto size-[84px] bg-white p-1.5 shadow-sm">
                {symbol ? (
                  <QrMark symbol={symbol} label={`Verify ${invoice.invoiceNumber}`} />
                ) : (
                  <div className="h-full w-full bg-white" />
                )}
              </div>
              <p className="mt-1.5 text-[8px] uppercase tracking-[0.16em] text-[#686a62]">
                Scan to verify
              </p>
            </div>
          )}
        </footer>
      </div>
    </article>
  );
}
