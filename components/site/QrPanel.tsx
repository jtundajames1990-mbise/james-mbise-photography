import { useEffect, useId, useState } from "react";
import { Copy, Download, Expand, Printer, QrCode, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { buildQrSymbol, type QrSymbol } from "@/lib/qr";
import { downloadBlob, printQrLabel, qrFileName, qrPngBlob, qrSvg } from "@/lib/qr-export";
import { isDevelopmentOrigin } from "@/lib/site-url";
import { QrMark } from "@/components/site/QrMark";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Status = "loading" | "ready" | "error";

function useQrSymbol(url: string) {
  const [symbol, setSymbol] = useState<QrSymbol | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setSymbol(null);
    buildQrSymbol(url)
      .then((next) => {
        if (!active) return;
        setSymbol(next);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [url, attempt]);

  return { symbol, status, retry: () => setAttempt((value) => value + 1) };
}

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function pathOf(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? "" : parsed.pathname;
  } catch {
    return "";
  }
}

async function copyUrl(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied", { description: hostOf(url) });
  } catch {
    toast("Could not copy", { description: url });
  }
}

export function QrPanel({
  url,
  title,
  heading,
  instruction,
  className,
}: {
  url: string;
  title?: string;
  heading?: string;
  instruction: string;
  className?: string;
}) {
  const { symbol, status, retry } = useQrSymbol(url);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const label = `${instruction} — ${hostOf(url)}`;

  const downloadSvg = () => {
    if (!symbol) return;
    downloadBlob(new Blob([qrSvg(symbol, label)], { type: "image/svg+xml" }), qrFileName(url, "svg"));
    toast("QR code downloaded", { description: qrFileName(url, "svg") });
  };

  const downloadPng = async () => {
    if (!symbol) return;
    try {
      downloadBlob(await qrPngBlob(symbol), qrFileName(url, "png"));
      toast("QR code downloaded", { description: qrFileName(url, "png") });
    } catch {
      toast("Could not render the PNG", { description: "Try the SVG download instead." });
    }
  };

  const printLabel = () => {
    if (!symbol) return;
    const opened = printQrLabel({
      url,
      title: title ?? heading ?? "James Mbise",
      caption: instruction,
      symbol,
    });
    if (!opened) {
      toast("Allow pop-ups to print", {
        description: "The print label opens in its own window.",
      });
    }
  };


  return (
    <section
      aria-labelledby={titleId}
      className={`max-w-full overflow-hidden border border-border bg-secondary/30 ${className ?? ""}`}
    >
      <div className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:gap-6 sm:p-6">
        <div className="size-[104px] shrink-0 self-center overflow-hidden border border-border bg-white sm:self-start sm:size-[124px]">
          {status === "ready" && symbol ? (
            <QrMark symbol={symbol} label={label} />
          ) : (
            <div
              role="status"
              aria-live="polite"
              className="grid size-full place-items-center text-muted-foreground"
            >
              {status === "loading" ? (
                <>
                  <QrCode className="size-6 animate-pulse" aria-hidden />
                  <span className="sr-only">Preparing QR code</span>
                </>
              ) : (
                <button
                  type="button"
                  onClick={retry}
                  className="label-caps inline-flex items-center gap-1.5 px-2 text-[10px] hover:text-foreground"
                >
                  <RotateCw className="size-3.5" /> Retry
                </button>
              )}
            </div>
          )}
        </div>

        <div className="w-full min-w-0 flex-1">
          <p id={titleId} className="label-caps inline-flex items-center gap-2 text-muted-foreground">
            <QrCode className="size-3.5" aria-hidden />
            {heading ?? "QR code"}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/80">{instruction}</p>
          {/* An unbroken URL has no soft break opportunities, so it would
              otherwise widen the panel past a phone viewport. */}
          <p className="mt-1 break-all text-xs text-muted-foreground" translate="no">
            {hostOf(url)}
            {pathOf(url)}
          </p>
          {isDevelopmentOrigin() && (
            <p className="mt-2 text-xs italic text-muted-foreground">
              Development preview — this code points at the live site.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  disabled={status !== "ready"}
                  className="label-caps inline-flex h-10 items-center gap-2 border border-line px-4 text-xs transition-colors hover:border-champagne hover:text-champagne disabled:pointer-events-none disabled:opacity-40"
                >
                  <Expand className="size-3.5" /> View QR code
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-[min(94vw,460px)] border-border bg-background">
                <DialogHeader>
                  <DialogTitle className="font-display type-section">{heading ?? "QR code"}</DialogTitle>
                  <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                    {instruction}
                  </DialogDescription>
                </DialogHeader>
                {status === "ready" && symbol && (
                  <div className="mx-auto aspect-square w-full max-w-[320px] border border-border bg-white p-2">
                    <QrMark symbol={symbol} label={label} />
                  </div>
                )}
                <p className="break-all text-center text-xs text-muted-foreground" translate="no">
                  {url}
                </p>
                <div className="space-y-3">
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={downloadSvg}
                      className="label-caps inline-flex h-10 items-center gap-2 border border-forest bg-forest px-4 text-xs text-ivory hover:border-forest-hover hover:bg-forest-hover"
                    >
                      <Download className="size-3.5" /> Download SVG
                    </button>
                    <button
                      type="button"
                      onClick={printLabel}
                      className="label-caps inline-flex h-10 items-center gap-2 border border-line px-4 text-xs hover:border-ivory/70"
                    >
                      <Printer className="size-3.5" /> Print label
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
                    <button
                      type="button"
                      onClick={() => void downloadPng()}
                      className="label-caps inline-flex h-10 items-center gap-2 px-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Download className="size-3.5" /> PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyUrl(url)}
                      className="label-caps inline-flex h-10 items-center gap-2 px-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Copy className="size-3.5" /> Copy link
                    </button>
                    <DialogClose asChild>
                      <button
                        type="button"
                        className="label-caps inline-flex h-10 items-center px-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        Close
                      </button>
                    </DialogClose>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            <button
              type="button"
              onClick={() => void copyUrl(url)}
              className="label-caps inline-flex h-10 items-center gap-2 px-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <Copy className="size-3.5" /> Copy link
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
