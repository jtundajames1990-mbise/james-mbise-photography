import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { money } from "@/data/works";
import { btnPrimary, btnOutline, shell } from "@/lib/styles";
import { BrandMark } from "@/components/site/BrandMark";

type InvoiceItem = {
  title: string;
  sizeLabel: string;
  sizeDimensions: string;
  frameLabel: string;
  qty: number;
  unitPrice: number;
};

type Invoice = {
  invoice_number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  address: string;
  items: InvoiceItem[];
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  notes: string | null;
  issued_at: string;
};

export function InvoicePage({ number }: { number: string }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setMissing(false);
    setError("");
    const load = async () => {
      try {
        const data = await requestJson(`/api/invoices/${encodeURIComponent(number)}`);
        setInvoice((data.invoice as Invoice) || null);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status === 404) setMissing(true);
        else setError(apiError.message || "This invoice could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [number]);

  if (loading) {
    return (
      <main className={`${shell} py-24`}>
        <p className="label-caps text-muted-foreground">Preparing the invoice…</p>
      </main>
    );
  }

  if (missing || !invoice) {
    return (
      <main className={`${shell} max-w-xl py-24`}>
        <p className="label-caps text-muted-foreground">Invoice</p>
        <h1 className="font-display mt-3 text-4xl">This invoice is not available.</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {error || "Check the invoice link, or contact the studio and James will resend it."}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/" className={btnOutline}>Return to the site</Link>
          <Link to="/contact" className={btnPrimary}>Contact the studio</Link>
        </div>
      </main>
    );
  }

  const issued = new Date(invoice.issued_at);
  const issuedLabel = Number.isNaN(issued.getTime())
    ? invoice.issued_at
    : issued.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className={`${shell} py-10 lg:py-16`}>
      <div className="mx-auto max-w-[900px]">
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> James Mbise
          </Link>
          <button type="button" onClick={() => window.print()} className={btnOutline}>
            <Printer className="size-4" /> Print or save PDF
          </button>
        </div>

        <article className="border border-border bg-[#FFFDF7] px-6 py-8 text-[#173D2B] shadow-[0_18px_45px_rgba(27,34,29,0.08)] sm:px-10 lg:px-14 lg:py-14">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-[#39413B]/25 pb-7">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark className="size-10 shrink-0" />
                <p className="font-display text-2xl tracking-[0.16em]">JAMES MBISE</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#39413B]">
                Wildlife photography · Arusha, Tanzania
                <br />
                hello@jamesmbise.photo · +255 747 534 320
              </p>
            </div>
            <div className="sm:text-right">
              <p className="label-caps text-[#39413B]">Invoice</p>
              <p className="font-display mt-1 text-xl tracking-wide">{invoice.invoice_number}</p>
              <p className="mt-2 text-xs text-[#39413B]">Issued {issuedLabel}</p>
              <p className="mt-1 inline-block border border-[#173D2B] px-2 py-0.5 text-[11px] uppercase tracking-[0.18em]">
                {invoice.status}
              </p>
            </div>
          </header>

          <div className="grid gap-8 border-b border-[#39413B]/25 py-7 sm:grid-cols-2">
            <div>
              <p className="label-caps text-[#39413B]">Billed to</p>
              <p className="mt-2 text-sm leading-relaxed">
                {invoice.customer_name}
                <br />
                {invoice.address}
                <br />
                {invoice.email}
                {invoice.phone && (
                  <>
                    <br />
                    {invoice.phone}
                  </>
                )}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="label-caps text-[#39413B]">Payment</p>
              <p className="mt-2 text-sm leading-relaxed text-[#39413B]">
                {invoice.status === "paid"
                  ? "Paid in full. Thank you."
                  : "Payment is arranged directly with the studio. No card was charged by the demo checkout."}
              </p>
            </div>
          </div>

          <table className="mt-7 w-full text-sm">
            <thead>
              <tr className="border-b border-[#173D2B] text-left">
                <th className="py-2 font-medium">Print</th>
                <th className="py-2 text-center font-medium">Qty</th>
                <th className="py-2 text-right font-medium">Unit</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, index) => (
                <tr key={index} className="border-b border-[#39413B]/20 align-top">
                  <td className="py-3">
                    <p className="font-display text-lg leading-tight">{item.title}</p>
                    <p className="mt-1 text-xs text-[#39413B]">
                      {item.sizeLabel} · {item.sizeDimensions} · {item.frameLabel}
                    </p>
                  </td>
                  <td className="py-3 text-center tabular-nums">{item.qty}</td>
                  <td className="py-3 text-right tabular-nums">{money(item.unitPrice)}</td>
                  <td className="py-3 text-right tabular-nums">{money(item.unitPrice * item.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 flex justify-end">
            <dl className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#39413B]">Subtotal</dt>
                <dd className="tabular-nums">{money(invoice.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#39413B]">Shipping</dt>
                <dd className="tabular-nums">
                  {invoice.shipping === 0 ? "Complimentary" : money(invoice.shipping)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#173D2B] pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(invoice.total)}</dd>
              </div>
            </dl>
          </div>

          <footer className="mt-10 border-t border-[#39413B]/25 pt-5 text-xs leading-relaxed text-[#39413B]">
            <p>
              Thank you for collecting James Mbise's work. Archival pigment
              prints are made to order in Arusha and signed before dispatch.
              The studio will confirm production and delivery after payment.
            </p>
            <p className="mt-3">
              This invoice was generated from an order placed through
              jamesmbise.photo. Demo checkout payments are simulated.
            </p>
          </footer>
        </article>
      </div>
    </main>
  );
}