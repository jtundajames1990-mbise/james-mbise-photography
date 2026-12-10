import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Plus,
  Printer,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  addDaysISO,
  computeTotals,
  CURRENCIES,
  emptyClient,
  formatDate,
  lineAmount,
  money,
  navigate,
  newInvoice,
  todayISO,
  uid,
  useWorkspace,
  type Client,
  type Invoice,
  type InvoiceStatus,
  type LineItem,
} from "../store";
import { InvoiceDocument, PrintPortal } from "../document";
import { Field } from "../ui";

function cloneInvoice(invoice: Invoice): Invoice {
  return JSON.parse(JSON.stringify(invoice)) as Invoice;
}

export function Editor({ invoiceId }: { invoiceId?: string }) {
  const { invoices, clients, settings, saveInvoice, saveClient, saveSettings, notify } =
    useWorkspace();
  const existing = useMemo(
    () => (invoiceId ? invoices.find((invoice) => invoice.id === invoiceId) : undefined),
    [invoiceId, invoices],
  );
  const isNew = !invoiceId;

  const [draft, setDraft] = useState<Invoice>(() =>
    existing ? cloneInvoice(existing) : newInvoice(settings, invoices),
  );
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");

  const totals = computeTotals(draft);

  const duplicateNumber = useMemo(() => {
    const key = draft.number.trim().toLowerCase();
    if (!key) return null;
    return (
      invoices.find(
        (entry) => entry.id !== draft.id && entry.number.trim().toLowerCase() === key,
      ) ?? null
    );
  }, [draft.number, draft.id, invoices]);

  const dateOrderInvalid = Boolean(
    draft.issuedAt && draft.dueAt && draft.dueAt < draft.issuedAt,
  );

  const validationError = duplicateNumber
    ? `Number ${duplicateNumber.number} is already used`
    : dateOrderInvalid
      ? "Due date is before the issue date"
      : "";

  useEffect(() => {
    if (isNew || !existing || !dirty || validationError) return;
    const timer = window.setTimeout(() => {
      saveInvoice({ ...draft, updatedAt: new Date().toISOString() });
      setSavedAt(new Date());
      setDirty(false);
    }, 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, dirty, isNew, existing, validationError]);

  useEffect(() => {
    const printTitle = `${draft.number || settings.documentLabel || "Invoice"} — ${
      settings.businessName || "MBISE INVOICE"
    }`;
    const restoreTitle = `${settings.businessName || "MBISE INVOICE"} — MBISE INVOICE`;
    const handleBefore = () => {
      document.title = printTitle;
    };
    const handleAfter = () => {
      document.title = restoreTitle;
    };
    window.addEventListener("beforeprint", handleBefore);
    window.addEventListener("afterprint", handleAfter);
    return () => {
      window.removeEventListener("beforeprint", handleBefore);
      window.removeEventListener("afterprint", handleAfter);
    };
  }, [draft.number, settings.businessName, settings.documentLabel]);

  if (invoiceId && !existing) {
    return (
      <div className="page">
        <div className="card not-found">
          <p className="eyebrow">Missing</p>
          <h1>This invoice no longer exists.</h1>
          <p>It may have been deleted. Return to the ledger to continue.</p>
          <button type="button" className="btn btn--primary" onClick={() => navigate("/invoices")}>
            Back to invoices
          </button>
        </div>
      </div>
    );
  }

  const update = (patch: Partial<Invoice>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
  };

  const updateClient = (patch: Partial<Invoice["client"]>) => {
    setDraft((current) => ({ ...current, client: { ...current.client, ...patch } }));
    setDirty(true);
  };

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
    setDirty(true);
  };

  const addItem = () => {
    setDraft((current) => ({
      ...current,
      items: [
        ...current.items,
        { id: uid("item"), description: "", detail: "", quantity: 1, rate: 0, taxable: true },
      ],
    }));
    setDirty(true);
  };

  const removeItem = (id: string) => {
    setDraft((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== id),
    }));
    setDirty(true);
  };

  const selectSavedClient = (id: string) => {
    if (!id) {
      setDraft((current) => ({ ...current, clientId: null, client: emptyClient() }));
      setDirty(true);
      return;
    }
    const client = clients.find((entry) => entry.id === id);
    if (!client) return;
    setDraft((current) => ({
      ...current,
      clientId: client.id,
      client: {
        name: client.name,
        company: client.company,
        email: client.email,
        phone: client.phone,
        address: client.address,
        taxId: client.taxId,
      },
    }));
    setDirty(true);
  };

  const saveClientRecord = () => {
    if (!draft.client.name.trim() && !draft.client.company.trim()) {
      notify("Add a client name before saving to your clients");
      return;
    }
    const record: Client = {
      ...draft.client,
      id: draft.clientId ?? uid("cli"),
      createdAt: new Date().toISOString(),
    };
    saveClient(record);
    setDraft((current) => ({ ...current, clientId: record.id }));
    setDirty(true);
    notify(draft.clientId ? "Client updated" : "Client saved");
  };

  const changeStatus = (status: InvoiceStatus) => {
    const next: Invoice = {
      ...draft,
      status,
      paidAt: status === "paid" ? draft.paidAt ?? todayISO() : null,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    if (!isNew) {
      saveInvoice(next);
      setDirty(false);
      setSavedAt(new Date());
    } else {
      setDirty(true);
    }
  };

  const persist = () => {
    if (!draft.number.trim()) {
      notify("Give this invoice a number");
      return;
    }
    if (!draft.client.name.trim() && !draft.client.company.trim()) {
      notify("Add a client name or company");
      return;
    }
    if (dateOrderInvalid) {
      notify("The due date cannot be before the issue date");
      return;
    }
    if (duplicateNumber) {
      notify(`Invoice number ${duplicateNumber.number} is already in use`);
      return;
    }
    const next = { ...draft, updatedAt: new Date().toISOString() };
    saveInvoice(next);
    setDraft(next);
    setDirty(false);
    setSavedAt(new Date());
    if (isNew) {
      notify("Invoice created");
      navigate(`/invoices/edit/${next.id}`);
    } else {
      notify("Invoice saved");
    }
  };

  const statusText = isNew
    ? "Not saved yet"
    : dirty
      ? "Unsaved changes"
      : savedAt
        ? `Saved ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
        : "All changes saved";

  return (
    <div className="page page--editor">
      <header className="editor-head">
        <div className="editor-head__left">
          <button type="button" className="back-link" onClick={() => navigate("/invoices")}>
            <ArrowLeft size={15} /> Invoices
          </button>
          <div>
            <p className="eyebrow">{isNew ? "New invoice" : formatDate(draft.issuedAt)}</p>
            <h1 className="editor-title">{isNew ? "Untitled invoice" : draft.number}</h1>
          </div>
        </div>
        <div className="editor-head__actions">
          {validationError ? (
            <span className="save-state save-state--error" title={validationError}>
              {validationError}
            </span>
          ) : (
            <span className={`save-state ${dirty ? "save-state--dirty" : ""}`}>{statusText}</span>
          )}
          <select
            className="select select--compact"
            value={draft.status}
            onChange={(event) => changeStatus(event.target.value as InvoiceStatus)}
            aria-label="Invoice status"
          >
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="paid">Paid</option>
            <option value="void">Void</option>
          </select>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={() => window.print()}
            title="Print or save PDF"
            aria-label="Print or save PDF"
          >
            <Printer size={16} />
          </button>
          <button type="button" className="btn btn--primary" onClick={persist}>
            <Check size={16} /> {isNew ? "Create invoice" : "Save changes"}
          </button>
        </div>
      </header>

      <div className="editor-tabs" role="tablist" aria-label="Editor view">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "edit"}
          className={`editor-tab ${mobileTab === "edit" ? "editor-tab--active" : ""}`}
          onClick={() => setMobileTab("edit")}
        >
          Edit details
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "preview"}
          className={`editor-tab ${mobileTab === "preview" ? "editor-tab--active" : ""}`}
          onClick={() => setMobileTab("preview")}
        >
          Preview
        </button>
      </div>

      <div className="editor-grid">
        <div className={`editor-form ${mobileTab === "preview" ? "is-hidden-mobile" : ""}`}>
          <section className="form-section">
            <header className="form-section__head">
              <div>
                <p className="eyebrow">Recipient</p>
                <h2>Client</h2>
              </div>
              <div className="form-section__tools">
                <select
                  className="select select--compact"
                  value={draft.clientId ?? ""}
                  onChange={(event) => selectSavedClient(event.target.value)}
                  aria-label="Choose a saved client"
                >
                  <option value="">Manual entry</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.company || client.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn--ghost btn--sm" onClick={saveClientRecord}>
                  <UserPlus size={14} /> Save client
                </button>
              </div>
            </header>

            <div className="form-grid">
              <Field label="Client name">
                <input
                  className="input"
                  value={draft.client.name}
                  onChange={(event) => updateClient({ name: event.target.value })}
                  placeholder="Amara Ndlovu"
                />
              </Field>
              <Field label="Company">
                <input
                  className="input"
                  value={draft.client.company}
                  onChange={(event) => updateClient({ company: event.target.value })}
                  placeholder="Aurora & Co."
                />
              </Field>
              <Field label="Email">
                <input
                  className="input"
                  type="email"
                  value={draft.client.email}
                  onChange={(event) => updateClient({ email: event.target.value })}
                  placeholder="client@company.com"
                />
              </Field>
              <Field label="Phone">
                <input
                  className="input"
                  value={draft.client.phone}
                  onChange={(event) => updateClient({ phone: event.target.value })}
                  placeholder="+1 555 000 0000"
                />
              </Field>
              <Field label="Billing address" className="field--wide">
                <textarea
                  className="textarea"
                  rows={3}
                  value={draft.client.address}
                  onChange={(event) => updateClient({ address: event.target.value })}
                  placeholder={"Street address\nCity, postal code\nCountry"}
                />
              </Field>
              <Field label="Client tax ID" hint="optional">
                <input
                  className="input"
                  value={draft.client.taxId}
                  onChange={(event) => updateClient({ taxId: event.target.value })}
                  placeholder="VAT / GST number"
                />
              </Field>
            </div>
          </section>

          <section className="form-section">
            <header className="form-section__head">
              <div>
                <p className="eyebrow">Document</p>
                <h2>Invoice details</h2>
              </div>
            </header>
            <div className="form-grid">
              <Field label="Invoice number">
                <input
                  className="input"
                  value={draft.number}
                  onChange={(event) => update({ number: event.target.value })}
                />
              </Field>
              <Field label="Currency">
                <select
                  className="select"
                  value={settings.currency}
                  onChange={(event) => saveSettings({ currency: event.target.value })}
                >
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Issue date">
                <input
                  className="input"
                  type="date"
                  value={draft.issuedAt}
                  onChange={(event) => update({ issuedAt: event.target.value })}
                />
              </Field>
              <Field label="Due date">
                <div className="input-with-tools">
                  <input
                    className="input"
                    type="date"
                    value={draft.dueAt}
                    onChange={(event) => update({ dueAt: event.target.value })}
                  />
                  <div className="quick-days">
                    {[7, 14, 30].map((days) => (
                      <button
                        key={days}
                        type="button"
                        className="quick-days__btn"
                        onClick={() => update({ dueAt: addDaysISO(draft.issuedAt, days) })}
                      >
                        +{days}d
                      </button>
                    ))}
                  </div>
                </div>
              </Field>
              <Field label="Client reference" hint="optional" className="field--wide">
                <input
                  className="input"
                  value={draft.reference}
                  onChange={(event) => update({ reference: event.target.value })}
                  placeholder="Purchase order or project reference"
                />
              </Field>
            </div>
          </section>

          <section className="form-section">
            <header className="form-section__head">
              <div>
                <p className="eyebrow">Line items</p>
                <h2>What are you billing for?</h2>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={addItem}>
                <Plus size={14} /> Add item
              </button>
            </header>

            <div className="items">
              {draft.items.map((item) => (
                <div className="item-row" key={item.id}>
                  <div className="item-row__desc">
                    <input
                      className="input"
                      value={item.description}
                      onChange={(event) => updateItem(item.id, { description: event.target.value })}
                      placeholder="Brand identity system"
                      aria-label="Item description"
                    />
                    <input
                      className="input input--subtle"
                      value={item.detail}
                      onChange={(event) => updateItem(item.id, { detail: event.target.value })}
                      placeholder="Optional detail shown beneath the title"
                      aria-label="Item detail"
                    />
                  </div>
                  <div className="item-row__fields">
                    <label className="item-field">
                      <span className="item-field__label">Qty</span>
                      <input
                        className="input input--num"
                        type="number"
                        min={0}
                        step={1}
                        value={item.quantity}
                        onChange={(event) =>
                          updateItem(item.id, {
                            quantity: Math.max(Number(event.target.value) || 0, 0),
                          })
                        }
                        aria-label="Quantity"
                      />
                    </label>
                    <label className="item-field">
                      <span className="item-field__label">Rate</span>
                      <input
                        className="input input--num"
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.rate}
                        onChange={(event) =>
                          updateItem(item.id, {
                            rate: Math.max(Number(event.target.value) || 0, 0),
                          })
                        }
                        aria-label="Rate"
                      />
                    </label>
                    <label className="check item-row__tax">
                      <input
                        type="checkbox"
                        checked={item.taxable}
                        onChange={(event) => updateItem(item.id, { taxable: event.target.checked })}
                      />
                      <span>Taxable</span>
                    </label>
                    <div className="item-row__amount">
                      <span className="item-field__label">Amount</span>
                      <span className="item-row__amount-value">
                        {money(lineAmount(item), settings.currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger item-row__remove"
                      onClick={() => removeItem(item.id)}
                      aria-label="Remove item"
                      disabled={draft.items.length === 1}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" className="items__add" onClick={addItem}>
                <Plus size={15} /> Add another line
              </button>
            </div>
          </section>

          <section className="form-section">
            <header className="form-section__head">
              <div>
                <p className="eyebrow">Adjustments</p>
                <h2>Discount & tax</h2>
              </div>
            </header>
            <div className="form-grid form-grid--three">
              <Field label="Discount">
                <div className="input-pair">
                  <select
                    className="select"
                    value={draft.discountType}
                    onChange={(event) =>
                      update({ discountType: event.target.value as Invoice["discountType"] })
                    }
                  >
                    <option value="none">None</option>
                    <option value="percent">Percent</option>
                    <option value="fixed">Fixed</option>
                  </select>
                  <input
                    className="input input--num"
                    type="number"
                    min={0}
                    step="0.01"
                    value={draft.discountValue}
                    disabled={draft.discountType === "none"}
                    onChange={(event) =>
                      update({ discountValue: Math.max(Number(event.target.value) || 0, 0) })
                    }
                    aria-label="Discount value"
                  />
                </div>
              </Field>
              <Field label={`${settings.taxLabel || "Tax"} rate`} hint="%">
                <input
                  className="input input--num"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.taxRate}
                  onChange={(event) =>
                    update({ taxRate: Math.max(Number(event.target.value) || 0, 0) })
                  }
                />
              </Field>
              <Field label="Tax label">
                <input
                  className="input"
                  value={settings.taxLabel}
                  onChange={(event) => saveSettings({ taxLabel: event.target.value })}
                  placeholder="VAT"
                />
              </Field>
            </div>

            <dl className="totals-summary">
              <div>
                <dt>Subtotal</dt>
                <dd>{money(totals.subtotal, settings.currency)}</dd>
              </div>
              {totals.discount > 0 && (
                <div>
                  <dt>Discount</dt>
                  <dd>−{money(totals.discount, settings.currency)}</dd>
                </div>
              )}
              <div>
                <dt>
                  {settings.taxLabel || "Tax"} ({draft.taxRate}%)
                </dt>
                <dd>{money(totals.tax, settings.currency)}</dd>
              </div>
              <div className="totals-summary__total">
                <dt>Total due</dt>
                <dd>{money(totals.total, settings.currency)}</dd>
              </div>
            </dl>
          </section>

          <section className="form-section">
            <header className="form-section__head">
              <div>
                <p className="eyebrow">Finishing</p>
                <h2>Notes & terms</h2>
              </div>
            </header>
            <div className="form-grid">
              <Field label="Note to client" className="field--wide">
                <textarea
                  className="textarea"
                  rows={3}
                  value={draft.notes}
                  onChange={(event) => update({ notes: event.target.value })}
                  placeholder="A short line that appears on the invoice"
                />
              </Field>
              <Field label="Payment terms" className="field--wide">
                <textarea
                  className="textarea"
                  rows={2}
                  value={draft.terms}
                  onChange={(event) => update({ terms: event.target.value })}
                  placeholder="Payment due within 14 days."
                />
              </Field>
            </div>
          </section>
        </div>

        <aside className={`editor-preview ${mobileTab === "edit" ? "is-hidden-mobile" : ""}`}>
          <div className="editor-preview__head">
            <span className="eyebrow">Live preview</span>
            <span className="editor-preview__meta">A4 · print ready</span>
          </div>
          <div className="preview-scroll">
            <InvoiceDocument invoice={draft} settings={settings} />
          </div>
          <button type="button" className="btn btn--ghost btn--block" onClick={() => window.print()}>
            <Printer size={15} /> Print or save PDF
          </button>
        </aside>
      </div>

      <PrintPortal invoice={draft} settings={settings} />
    </div>
  );
}
