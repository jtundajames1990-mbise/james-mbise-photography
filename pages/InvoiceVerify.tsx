import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, QrCode } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { btnOutline, shell } from "@/lib/styles";
import { PublicInvoiceView } from "@/components/site/PublicInvoiceView";
import type { PublicInvoice } from "@/lib/invoice";

type Response = { invoice?: PublicInvoice; error?: string };

// Reached only by scanning the QR printed on a finalized invoice. The token is
// unguessable, rate-limited on the server and read-only by design.
export function InvoiceVerifyPage({ token }: { token: string }) {
  const [invoice, setInvoice] = useState<PublicInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setMissing(false);
    setError("");
    const load = async () => {
      try {
        const data = (await requestJson(`/api/invoices/verify/${encodeURIComponent(token)}`)) as Response;
        setInvoice(data.invoice ?? null);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status === 404) setMissing(true);
        else setError(apiError.message || "This invoice could not be verified.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [token]);

  if (loading) {
    return (
      <main className={`${shell} py-24`}>
        <p className="label-caps text-muted-foreground">Verifying the code…</p>
      </main>
    );
  }

  if (missing || !invoice) {
    return (
      <main className={`${shell} max-w-xl py-24`}>
        <p className="label-caps inline-flex items-center gap-2 text-muted-foreground">
          <QrCode className="size-4" /> Invoice verification
        </p>
        <h1 className="font-display mt-3 text-4xl">We could not verify this code.</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {error || "Check that the whole link from the QR was opened. If you were given a paper invoice, contact the studio and quote the invoice number."}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/" className={btnOutline}>Return to the site</Link>
          <Link to="/contact" className={btnOutline}>Contact the studio</Link>
        </div>
      </main>
    );
  }

  return (
    <main className={`${shell} py-8 lg:py-14`}>
      <div className="mx-auto max-w-[860px]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> James Mbise
          </Link>
          <p className="inline-flex items-center gap-2 border border-[#3f7d5f]/50 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#3f7d5f]">
            <BadgeCheck className="size-3.5" /> Verified by the studio
          </p>
        </div>
        <PublicInvoiceView invoice={invoice} />
        <p className="no-print mt-5 text-center text-[11px] text-muted-foreground">
          Scanning a code only shows this record. It never marks an invoice as paid.
        </p>
      </div>
    </main>
  );
}
