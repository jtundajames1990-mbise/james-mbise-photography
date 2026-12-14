import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export const inputClass =
  "h-11 w-full rounded-none border border-border bg-white px-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-forest focus:outline-none";

export const textareaClass =
  "min-h-28 w-full rounded-none border border-border bg-white px-3 py-2.5 text-sm leading-relaxed text-foreground focus:border-forest focus:outline-none";

export const selectClass =
  "h-11 w-full rounded-none border border-border bg-white px-3 text-sm text-foreground focus:border-forest focus:outline-none";

export const btnForest =
  "inline-flex h-11 items-center justify-center gap-2 border border-forest bg-forest px-5 label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover disabled:pointer-events-none disabled:opacity-40";

export const btnOutlineLight =
  "inline-flex h-11 items-center justify-center gap-2 border border-border bg-white px-5 label-caps text-foreground transition-colors hover:border-forest disabled:pointer-events-none disabled:opacity-40";

export const btnGhost =
  "inline-flex h-9 items-center justify-center gap-1.5 border border-transparent px-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:border-border hover:text-foreground disabled:pointer-events-none disabled:opacity-40";

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label-caps text-muted-foreground">{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint ? <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
      <div>
        {eyebrow ? <p className="label-caps text-muted-foreground">{eyebrow}</p> : null}
        <h2 className="font-display type-section mt-1.5 text-foreground">{title}</h2>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

const STATUS_TONES: Record<string, string> = {
  draft: "border-border bg-secondary text-muted-foreground",
  ready: "border-gold-ink/30 bg-champagne/15 text-gold-ink",
  issued: "border-forest/25 bg-forest/10 text-forest",
  changes_requested: "border-amber-700/25 bg-amber-100 text-amber-900",
  accepted: "border-forest/30 bg-forest/15 text-forest",
  declined: "border-red-900/20 bg-red-50 text-red-900",
  booking_pending: "border-amber-700/25 bg-amber-100 text-amber-900",
  confirmed: "border-forest/35 bg-forest/15 text-forest",
  completed: "border-forest/20 bg-forest/5 text-forest",
  cancelled: "border-red-900/20 bg-red-50 text-red-900",
  pending: "border-amber-700/25 bg-amber-100 text-amber-900",
  active: "border-forest/25 bg-forest/10 text-forest",
  expired: "border-border bg-secondary text-muted-foreground",
  revoked: "border-red-900/20 bg-red-50 text-red-900",
  superseded: "border-border bg-secondary text-muted-foreground",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center border px-2.5 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.14em] ${STATUS_TONES[status] || "border-border bg-secondary text-muted-foreground"}`}>
      {label || status.replace(/_/g, " ")}
    </span>
  );
}

export function Stat({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  detail?: string;
  accent?: boolean;
}) {
  return (
    <div className={`border p-5 ${accent ? "border-forest bg-forest text-ivory" : "border-border bg-white"}`}>
      <p className={`label-caps ${accent ? "text-ivory/70" : "text-muted-foreground"}`}>{label}</p>
      <p className="font-display mt-2 text-[2rem] leading-none tabular-nums">{value}</p>
      {detail ? (
        <p className={`mt-2 text-xs leading-relaxed ${accent ? "text-ivory/70" : "text-muted-foreground"}`}>{detail}</p>
      ) : null}
    </div>
  );
}

export function Notice({
  tone = "error",
  children,
  action,
}: {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    error: "border-red-900/20 bg-red-50 text-red-900",
    success: "border-forest/25 bg-forest/5 text-forest",
    info: "border-border bg-secondary/60 text-foreground",
    warning: "border-amber-700/25 bg-amber-50 text-amber-950",
  } as const;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm leading-relaxed ${tones[tone]}`} role={tone === "error" ? "alert" : undefined}>
      <div>{children}</div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-dashed border-border bg-white px-6 py-14 text-center">
      <p className="font-display text-2xl text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-charcoal/45 p-0 sm:items-center sm:p-6" role="presentation">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close dialog" onClick={onClose} />
      <div
        className={`relative max-h-[92dvh] w-full overflow-y-auto border border-border bg-ivory p-5 shadow-2xl sm:p-7 ${wide ? "max-w-5xl" : "max-w-2xl"}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
          <h2 className="font-display text-2xl text-foreground">{title}</h2>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center border border-border bg-white text-muted-foreground hover:text-foreground" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="pt-5">{children}</div>
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 border border-border bg-white px-3.5 py-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 accent-[#173d32]"
      />
      <span>
        <span className="block text-sm font-semibold text-foreground">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-muted-foreground" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-champagne border-t-transparent" />
      {label}…
    </div>
  );
}
