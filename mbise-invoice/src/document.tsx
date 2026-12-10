import { useEffect, useMemo, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  ACCENTS,
  computeTotals,
  effectiveStatus,
  formatDate,
  formatLongDate,
  lineAmount,
  money,
  STATUS_LABEL,
  type Invoice,
  type Settings,
} from "./store";

function DocMonogram({ name }: { name: string }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return <span className="doc__monogram">{letters || "M"}</span>;
}

function addressLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function InvoiceDocument({
  invoice,
  settings,
  mode = "preview",
}: {
  invoice: Invoice;
  settings: Settings;
  mode?: "preview" | "print";
}) {
  const totals = computeTotals(invoice);
  const status = effectiveStatus(invoice);
  const accent = ACCENTS[settings.accent] ?? ACCENTS.forest;
  const style = {
    "--doc-accent": accent.doc,
    "--doc-accent-soft": accent.docSoft,
  } as CSSProperties;

  const clientName = invoice.client.company || invoice.client.name || "Client";
  const clientContact = [invoice.client.email, invoice.client.phone].filter(Boolean);
  const businessContact = [settings.email, settings.phone, settings.website].filter(Boolean);
  const businessAddress = [settings.address1, settings.address2, settings.city, settings.country]
    .filter(Boolean)
    .join(", ");
  const showDiscount = totals.discount > 0;
  const showTax = (invoice.taxRate || 0) > 0 && totals.tax !== 0;
  const bankRows = [
    { label: "Bank", value: settings.bankName },
    { label: "Account name", value: settings.bankAccountName },
    { label: "Account / IBAN", value: settings.bankAccountNumber },
    { label: "SWIFT / BIC", value: settings.bankSwift },
  ].filter((row) => (row.value || "").trim());

  return (
    <article className={`doc doc--${mode}`} style={style} aria-label={`Invoice ${invoice.number}`}>
      <div className="doc__accentbar" aria-hidden="true" />

      <header className="doc__head">
        <div className="doc__brand">
          {settings.logo ? (
            <img className="doc__logo" src={settings.logo} alt={`${settings.businessName} logo`} />
          ) : (
            <DocMonogram name={settings.businessName} />
          )}
          <div className="doc__brand-text">
            <p className="doc__name">{settings.businessName || "Your Company"}</p>
            {settings.legalName && settings.legalName !== settings.businessName && (
              <p className="doc__contact">{settings.legalName}</p>
            )}
            {settings.tagline && <p className="doc__tagline">{settings.tagline}</p>}
            {(businessContact.length > 0 || businessAddress) && (
              <p className="doc__contact">
                {businessContact.join("  ·  ")}
                {businessContact.length > 0 && businessAddress && <br />}
                {businessAddress}
              </p>
            )}
            {settings.taxId && <p className="doc__contact">{settings.taxLabel || "Tax"} ID · {settings.taxId}</p>}
          </div>
        </div>

        <div className="doc__heading">
          <p className="doc__kicker">{settings.documentLabel || "Invoice"}</p>
          <p className="doc__number">{invoice.number || "—"}</p>
          <span className={`doc__stamp doc__stamp--${status}`}>{STATUS_LABEL[status]}</span>
        </div>
      </header>

      <div className="doc__rule" />

      <section className="doc__parties">
        <div className="doc__party">
          <p className="doc__eyebrow">Billed to</p>
          <p className="doc__client-name">{clientName}</p>
          {invoice.client.company && invoice.client.name && (
            <p className="doc__client-line">{invoice.client.name}</p>
          )}
          {addressLines(invoice.client.address).map((line) => (
            <p className="doc__client-line" key={line}>
              {line}
            </p>
          ))}
          {clientContact.map((line) => (
            <p className="doc__client-line" key={line}>
              {line}
            </p>
          ))}
          {invoice.client.taxId && (
            <p className="doc__client-line doc__client-line--muted">
              {settings.taxLabel || "Tax"} ID · {invoice.client.taxId}
            </p>
          )}
        </div>

        <dl className="doc__meta">
          <div>
            <dt>Issued</dt>
            <dd>{formatLongDate(invoice.issuedAt)}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{formatLongDate(invoice.dueAt)}</dd>
          </div>
          {invoice.reference && (
            <div>
              <dt>Reference</dt>
              <dd>{invoice.reference}</dd>
            </div>
          )}
          <div>
            <dt>Currency</dt>
            <dd>{settings.currency}</dd>
          </div>
          {invoice.paidAt && (
            <div>
              <dt>Paid</dt>
              <dd>{formatLongDate(invoice.paidAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      <table className="doc__items">
        <thead>
          <tr>
            <th className="doc__th-desc">Description</th>
            <th className="doc__th-num">Qty</th>
            <th className="doc__th-num">Rate</th>
            <th className="doc__th-num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr key={item.id}>
              <td className="doc__td-desc">
                <p className="doc__item-name">{item.description || "Line item"}</p>
                {item.detail && <p className="doc__item-detail">{item.detail}</p>}
              </td>
              <td className="doc__td-num">{item.quantity}</td>
              <td className="doc__td-num">{money(item.rate, settings.currency)}</td>
              <td className="doc__td-num doc__td-strong">
                {money(lineAmount(item), settings.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="doc__lower">
        <div className="doc__lower-note">
          {invoice.notes && (
            <p className="doc__note">{invoice.notes}</p>
          )}
        </div>
        <dl className="doc__totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(totals.subtotal, settings.currency)}</dd>
          </div>
          {showDiscount && (
            <div>
              <dt>
                Discount
                {invoice.discountType === "percent" ? ` · ${invoice.discountValue}%` : ""}
              </dt>
              <dd>−{money(totals.discount, settings.currency)}</dd>
            </div>
          )}
          {showTax && (
            <div>
              <dt>
                {settings.taxLabel || "Tax"} · {invoice.taxRate}%
              </dt>
              <dd>{money(totals.tax, settings.currency)}</dd>
            </div>
          )}
          <div className="doc__total-row">
            <dt>Total due</dt>
            <dd>{money(totals.total, settings.currency)}</dd>
          </div>
          {invoice.status === "paid" && <p className="doc__paid-note">Paid in full — thank you.</p>}
        </dl>
      </div>

      {(settings.paymentInstructions || bankRows.length > 0 || invoice.terms) && (
        <section className="doc__terms">
          {(settings.paymentInstructions || bankRows.length > 0) && (
            <div>
              <p className="doc__eyebrow">Payment details</p>
              {bankRows.length > 0 && (
                <dl className="doc__pay">
                  {bankRows.map((row) => (
                    <div key={row.label}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {settings.paymentInstructions && (
                <p className="doc__terms-text">{settings.paymentInstructions}</p>
              )}
            </div>
          )}
          {invoice.terms && (
            <div>
              <p className="doc__eyebrow">Terms</p>
              <p className="doc__terms-text">{invoice.terms}</p>
            </div>
          )}
        </section>
      )}

      <footer className="doc__foot">
        <div>
          {settings.signatory && <p className="doc__signature">{settings.signatory}</p>}
          <p className="doc__eyebrow">Authorised signature</p>
        </div>
        <div className="doc__foot-right">
          {businessContact.length > 0 && <p>{businessContact.join("  ·  ")}</p>}
          {settings.footerNote && <p className="doc__foot-note">{settings.footerNote}</p>}
          <p className="doc__foot-note">
            Invoice {invoice.number} · Issued {formatDate(invoice.issuedAt)}
          </p>
        </div>
      </footer>
    </article>
  );
}

export function PrintPortal({
  invoice,
  settings,
}: {
  invoice: Invoice;
  settings: Settings;
}) {
  const host = useMemo(() => {
    const node = document.createElement("div");
    node.id = "print-root";
    return node;
  }, []);

  useEffect(() => {
    document.body.appendChild(host);
    return () => {
      host.remove();
    };
  }, [host]);

  return createPortal(
    <InvoiceDocument invoice={invoice} settings={settings} mode="print" />,
    host,
  );
}
