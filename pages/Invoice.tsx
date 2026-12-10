import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { btnPrimary, btnOutline, shell } from "@/lib/styles";
import { PublicInvoiceView } from "@/components/site/PublicInvoiceView";
import type { PublicInvoice } from "@/lib/invoice";

type Response = { invoice?: PublicInvoice; deprecated?: boolean; error?: string };

export function InvoicePage({ number }: { number: string }) {
  const [invoice, setInvoice] = useState<PublicInvoice | null>(null);
  const [deprecated, setDeprecated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setMissing(false);
    setError("");
    const load = async () => {
      try {
        const data = (await requestJson(`/api/invoices/${encodeURIComponent(number)}`)) as Response;
        setInvoice(data.invoice ?? null);
        setDeprecated(data.deprecated === true);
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
        <p className="label-caps text-muted-foreground">Checking the invoice…</p>
      </main>
    );
  }

  if (missing || !invoice) {
    return (
      <main className={`${shell} max-w-xl py-24`}>
        <p className="label-caps text-muted-foreground">Invoice</p>
        <h1 className="font-display mt-3 text-4xl">This invoice is not available.</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {error || "Check the invoice link, or scan the QR printed on the invoice. The studio can resend it."}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/" className={btnOutline}>Return to the site</Link>
          <Link to="/contact" className={btnPrimary}>Contact the studio</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={`${shell} py-10 lg:py-16`}>
      <div className="mx-auto max-w-[860px]">
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> James Mbise
          </Link>
          <button type="button" onClick={() => window.print()} className={btnOutline}>
            <Printer className="size-4" /> Print invoice
          </button>
        </div>
        <PublicInvoiceView
          invoice={invoice}
          notice={deprecated
            ? "This link was issued before QR verification. For the most recent copy, scan the QR code printed on the invoice."
            : undefined}
        />
      </div>
    </main>
  );
}
