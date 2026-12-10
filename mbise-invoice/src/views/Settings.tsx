import { useRef, useState } from "react";
import { Download, RotateCcw, Trash2, Upload } from "lucide-react";
import {
  ACCENTS,
  CURRENCIES,
  DEFAULT_SETTINGS,
  money,
  normalizeInvoice,
  useWorkspace,
  type AccentKey,
  type Workspace,
} from "../store";
import { Field, Modal, Monogram, PageHead } from "../ui";

export function SettingsView() {
  const {
    workspace,
    settings,
    saveSettings,
    replaceWorkspace,
    resetWorkspace,
    notify,
  } = useWorkspace();
  const logoInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [logoError, setLogoError] = useState("");

  const handleLogo = (file: File | undefined) => {
    setLogoError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoError("Choose an image file (PNG, JPG or SVG).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Keep the logo under 2 MB for smooth printing.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      saveSettings({ logo: typeof reader.result === "string" ? reader.result : null });
      notify("Logo updated");
    };
    reader.onerror = () => setLogoError("That file could not be read. Try another image.");
    reader.readAsDataURL(file);
  };

  const exportBackup = () => {
    const payload = {
      app: "mbise-invoice",
      version: 1,
      exportedAt: new Date().toISOString(),
      workspace,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mbise-invoice-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Backup downloaded");
  };

  const importBackup = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { workspace?: Workspace } & Partial<Workspace>;
        const next = parsed.workspace ?? parsed;
        if (!next.settings || !Array.isArray(next.invoices) || !Array.isArray(next.clients)) {
          throw new Error("invalid");
        }
        replaceWorkspace({
          settings: { ...DEFAULT_SETTINGS, ...next.settings },
          invoices: next.invoices.map(normalizeInvoice),
          clients: next.clients,
        });
        notify("Backup restored");
      } catch {
        notify("That backup file could not be read");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Make it yours"
        title="Brand & settings"
        subtitle="Everything on your invoices is yours to define — logo, voice, currency and terms."
      />

      <div className="settings-layout">
        <div className="settings-main">
          <section className="card settings-section">
            <header className="settings-section__head">
              <p className="eyebrow">Identity</p>
              <h2>Your brand</h2>
              <p className="settings-section__hint">
                Upload a logo, or let the monogram initials stand in for it.
              </p>
            </header>

            <div className="logo-row">
              <div className={`logo-preview ${settings.logo ? "logo-preview--image" : ""}`}>
                {settings.logo ? (
                  <img src={settings.logo} alt="Current logo" />
                ) : (
                  <Monogram name={settings.businessName} size="lg" tone="champagne" />
                )}
              </div>
              <div className="logo-actions">
                <div className="logo-actions__row">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => logoInput.current?.click()}
                  >
                    <Upload size={14} /> {settings.logo ? "Replace logo" : "Upload logo"}
                  </button>
                  {settings.logo && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => saveSettings({ logo: null })}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                </div>
                <p className="logo-actions__hint">
                  PNG, JPG or SVG · up to 2 MB · transparent backgrounds print best.
                </p>
                {logoError && <p className="form-error">{logoError}</p>}
              </div>
              <input
                ref={logoInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => handleLogo(event.target.files?.[0])}
              />
            </div>

            <div className="form-grid">
              <Field label="Business name">
                <input
                  className="input"
                  value={settings.businessName}
                  onChange={(event) => saveSettings({ businessName: event.target.value })}
                  placeholder="Your Company"
                />
              </Field>
              <Field label="Legal name" hint="optional">
                <input
                  className="input"
                  value={settings.legalName}
                  onChange={(event) => saveSettings({ legalName: event.target.value })}
                  placeholder="Registered entity"
                />
              </Field>
              <Field label="Tagline" className="field--wide">
                <input
                  className="input"
                  value={settings.tagline}
                  onChange={(event) => saveSettings({ tagline: event.target.value })}
                  placeholder="Design studio · Arusha"
                />
              </Field>
              <Field label="Authorised signatory" className="field--wide">
                <input
                  className="input"
                  value={settings.signatory}
                  onChange={(event) => saveSettings({ signatory: event.target.value })}
                  placeholder="Name shown above the signature line"
                />
              </Field>
            </div>
          </section>

          <section className="card settings-section">
            <header className="settings-section__head">
              <p className="eyebrow">Contact</p>
              <h2>How clients reach you</h2>
            </header>
            <div className="form-grid">
              <Field label="Email">
                <input
                  className="input"
                  type="email"
                  value={settings.email}
                  onChange={(event) => saveSettings({ email: event.target.value })}
                  placeholder="hello@yourcompany.com"
                />
              </Field>
              <Field label="Phone">
                <input
                  className="input"
                  value={settings.phone}
                  onChange={(event) => saveSettings({ phone: event.target.value })}
                  placeholder="+1 555 000 0000"
                />
              </Field>
              <Field label="Website" className="field--wide">
                <input
                  className="input"
                  value={settings.website}
                  onChange={(event) => saveSettings({ website: event.target.value })}
                  placeholder="yourcompany.com"
                />
              </Field>
              <Field label="Address line 1">
                <input
                  className="input"
                  value={settings.address1}
                  onChange={(event) => saveSettings({ address1: event.target.value })}
                  placeholder="12 Studio Lane"
                />
              </Field>
              <Field label="Address line 2" hint="optional">
                <input
                  className="input"
                  value={settings.address2}
                  onChange={(event) => saveSettings({ address2: event.target.value })}
                  placeholder="Suite 4"
                />
              </Field>
              <Field label="City">
                <input
                  className="input"
                  value={settings.city}
                  onChange={(event) => saveSettings({ city: event.target.value })}
                  placeholder="Arusha"
                />
              </Field>
              <Field label="Country">
                <input
                  className="input"
                  value={settings.country}
                  onChange={(event) => saveSettings({ country: event.target.value })}
                  placeholder="Tanzania"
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
              <Field label="Tax ID" hint="optional">
                <input
                  className="input"
                  value={settings.taxId}
                  onChange={(event) => saveSettings({ taxId: event.target.value })}
                  placeholder="VAT / GST registration"
                />
              </Field>
            </div>
          </section>

          <section className="card settings-section">
            <header className="settings-section__head">
              <p className="eyebrow">Payments</p>
              <h2>How clients pay you</h2>
              <p className="settings-section__hint">
                These details appear in the payment block of every invoice. Leave any field blank
                to hide it.
              </p>
            </header>
            <div className="form-grid">
              <Field label="Bank name">
                <input
                  className="input"
                  value={settings.bankName}
                  onChange={(event) => saveSettings({ bankName: event.target.value })}
                  placeholder="NMB Bank"
                />
              </Field>
              <Field label="Account name">
                <input
                  className="input"
                  value={settings.bankAccountName}
                  onChange={(event) => saveSettings({ bankAccountName: event.target.value })}
                  placeholder="Your Company Ltd"
                />
              </Field>
              <Field label="Account number" hint="or IBAN">
                <input
                  className="input"
                  value={settings.bankAccountNumber}
                  onChange={(event) => saveSettings({ bankAccountNumber: event.target.value })}
                  placeholder="0123456789"
                />
              </Field>
              <Field label="SWIFT / BIC" hint="optional">
                <input
                  className="input"
                  value={settings.bankSwift}
                  onChange={(event) => saveSettings({ bankSwift: event.target.value })}
                  placeholder="NMIBTZTZ"
                />
              </Field>
              <Field label="Payment instructions" className="field--wide">
                <textarea
                  className="textarea"
                  rows={3}
                  value={settings.paymentInstructions}
                  onChange={(event) => saveSettings({ paymentInstructions: event.target.value })}
                  placeholder="Payment reference, mobile money, or a payment link."
                />
              </Field>
            </div>
          </section>

          <section className="card settings-section">
            <header className="settings-section__head">
              <p className="eyebrow">Invoice defaults</p>
              <h2>Numbers, terms & voice</h2>
              <p className="settings-section__hint">
                New invoices inherit these settings. Existing invoices keep their own values.
              </p>
            </header>
            <div className="form-grid">
              <Field label="Invoice prefix">
                <input
                  className="input"
                  value={settings.invoicePrefix}
                  onChange={(event) => saveSettings({ invoicePrefix: event.target.value })}
                  placeholder="INV"
                />
              </Field>
              <Field label="Next number">
                <input
                  className="input input--num"
                  type="number"
                  min={1}
                  step={1}
                  value={settings.nextNumber}
                  onChange={(event) =>
                    saveSettings({ nextNumber: Math.max(Number(event.target.value) || 1, 1) })
                  }
                />
              </Field>
              <Field label="Document label" hint="Invoice or Tax Invoice">
                <input
                  className="input"
                  value={settings.documentLabel}
                  onChange={(event) => saveSettings({ documentLabel: event.target.value })}
                  placeholder="Invoice"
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
              <Field label="Payment terms" hint="days">
                <input
                  className="input input--num"
                  type="number"
                  min={0}
                  step={1}
                  value={settings.defaultTermsDays}
                  onChange={(event) =>
                    saveSettings({ defaultTermsDays: Math.max(Number(event.target.value) || 0, 0) })
                  }
                />
              </Field>
              <Field label={`Default ${settings.taxLabel || "tax"} rate`} hint="%">
                <input
                  className="input input--num"
                  type="number"
                  min={0}
                  step="0.01"
                  value={settings.defaultTaxRate}
                  onChange={(event) =>
                    saveSettings({ defaultTaxRate: Math.max(Number(event.target.value) || 0, 0) })
                  }
                />
              </Field>
              <Field label="Document accent">
                <div className="swatches" role="group" aria-label="Document accent colour">
                  {(Object.keys(ACCENTS) as AccentKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={`swatch ${settings.accent === key ? "swatch--active" : ""}`}
                      onClick={() => saveSettings({ accent: key })}
                      title={ACCENTS[key].label}
                      aria-label={ACCENTS[key].label}
                      aria-pressed={settings.accent === key}
                    >
                      <span
                        className="swatch__dot"
                        style={{ background: ACCENTS[key].doc }}
                      />
                      <span className="swatch__label">{ACCENTS[key].label}</span>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Default note" className="field--wide">
                <textarea
                  className="textarea"
                  rows={2}
                  value={settings.defaultNotes}
                  onChange={(event) => saveSettings({ defaultNotes: event.target.value })}
                  placeholder="Thank you for your business."
                />
              </Field>
              <Field label="Footer note" className="field--wide">
                <input
                  className="input"
                  value={settings.footerNote}
                  onChange={(event) => saveSettings({ footerNote: event.target.value })}
                  placeholder="Issued electronically."
                />
              </Field>
            </div>
          </section>

          <section className="card settings-section">
            <header className="settings-section__head">
              <p className="eyebrow">Your data</p>
              <h2>Backup & ownership</h2>
              <p className="settings-section__hint">
                Your ledger is stored privately in this browser. Keep a portable backup whenever you
                like.
              </p>
            </header>
            <div className="data-actions">
              <button type="button" className="btn btn--ghost" onClick={exportBackup}>
                <Download size={15} /> Download backup
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => importInput.current?.click()}
              >
                <Upload size={15} /> Restore backup
              </button>
              <button
                type="button"
                className="btn btn--danger-ghost"
                onClick={() => setResetOpen(true)}
              >
                <RotateCcw size={15} /> Reset workspace
              </button>
              <input
                ref={importInput}
                type="file"
                accept="application/json"
                hidden
                onChange={(event) => importBackup(event.target.files?.[0])}
              />
            </div>
            <p className="settings-section__foot">
              {workspace.invoices.length} invoices · {workspace.clients.length} clients saved in this
              browser.
            </p>
          </section>
        </div>

        <aside className="settings-aside">
          <div className="card brand-card">
            <p className="eyebrow">Invoice preview</p>
            <div
              className="brand-card__paper"
              style={{ borderTopColor: ACCENTS[settings.accent].doc }}
            >
              <div className="brand-card__head">
                {settings.logo ? (
                  <img src={settings.logo} alt="" className="brand-card__logo" />
                ) : (
                  <Monogram name={settings.businessName} size="sm" />
                )}
                <div>
                  <p className="brand-card__name">{settings.businessName || "Your Company"}</p>
                  {settings.tagline && <p className="brand-card__tagline">{settings.tagline}</p>}
                </div>
              </div>
              <p className="brand-card__line">
                {[settings.email, settings.phone].filter(Boolean).join(" · ") ||
                  "Your contact details appear here"}
              </p>
              <div className="brand-card__totals">
                <span>Total due</span>
                <strong>{money(2940, settings.currency)}</strong>
              </div>
            </div>
            <p className="brand-card__hint">
              This is how your letterhead reads on every invoice. Changes save instantly.
            </p>
          </div>
        </aside>
      </div>

      {resetOpen && (
        <Modal
          title="Reset this workspace?"
          subtitle="This clears your branding, clients and invoices."
          onClose={() => setResetOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setResetOpen(false)}>
                Keep my data
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  resetWorkspace();
                  setResetOpen(false);
                  notify("Workspace reset");
                }}
              >
                <RotateCcw size={15} /> Reset everything
              </button>
            </>
          }
        >
          <p className="modal-copy">
            Your invoices, clients and branding in this browser will be replaced with the sample
            workspace. Download a backup first if you may want them later.
          </p>
        </Modal>
      )}
    </div>
  );
}
