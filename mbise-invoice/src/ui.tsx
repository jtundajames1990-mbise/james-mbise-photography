import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import {
  effectiveStatus,
  STATUS_LABEL,
  type Invoice,
  type InvoiceStatus,
} from "./store";

export function Monogram({
  name,
  size = "md",
  tone = "champagne",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  tone?: "champagne" | "paper";
}) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span className={`monogram monogram--${size} monogram--${tone}`} aria-hidden="true">
      {letters || "M"}
    </span>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup ${compact ? "brand-lockup--compact" : ""}`}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <rect x="1" y="1" width="38" height="38" rx="7" stroke="currentColor" strokeOpacity="0.5" />
          <path d="M11 28V13l9 9 9-9v15" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="brand-type">
        <span className="brand-type__name">MBISE</span>
        <span className="brand-type__sub">Invoice</span>
      </span>
    </div>
  );
}

export function PageHead({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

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
    <label className={`field ${className}`}>
      <span className="field__label">
        {label}
        {hint && <span className="field__hint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function StatusBadge({ invoice }: { invoice: Invoice }) {
  const status = effectiveStatus(invoice);
  return <span className={`badge badge--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function StatusPill({ status }: { status: InvoiceStatus | "overdue" }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = 560,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxWidth: width }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal__head">
          <div>
            <h2 className="modal__title">{title}</h2>
            {subtitle && <p className="modal__subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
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
    <div className="empty-state">
      <span className="empty-state__mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none">
          <rect x="7" y="10" width="34" height="28" rx="3" stroke="currentColor" strokeOpacity="0.55" />
          <path d="M14 18h20M14 24h20M14 30h12" stroke="currentColor" strokeOpacity="0.4" />
        </svg>
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}
