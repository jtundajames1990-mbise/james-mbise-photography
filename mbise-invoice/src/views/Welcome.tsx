import { useRef, useState } from "react";
import { ArrowRight, Upload } from "lucide-react";
import { CURRENCIES, useWorkspace } from "../store";
import { BrandLockup, Field, Monogram } from "../ui";

export function Welcome() {
  const { settings, saveSettings, notify } = useWorkspace();
  const [businessName, setBusinessName] = useState(
    settings.businessName === "Your Company" ? "" : settings.businessName,
  );
  const [email, setEmail] = useState(settings.email);
  const [currency, setCurrency] = useState(settings.currency);
  const [logo, setLogo] = useState<string | null>(settings.logo);
  const [error, setError] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file is not an image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Keep the logo under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogo(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const finish = (skip = false) => {
    if (!skip && !businessName.trim()) {
      setError("Tell us the name that should appear on your invoices.");
      return;
    }
    saveSettings({
      businessName: skip ? settings.businessName : businessName.trim(),
      email: skip ? settings.email : email.trim(),
      currency: skip ? settings.currency : currency,
      logo: skip ? settings.logo : logo,
      onboarded: true,
    });
    notify(skip ? "Welcome to your workspace" : "Your workspace is ready");
  };

  return (
    <div className="welcome">
      <div className="welcome__panel">
        <aside className="welcome__aside">
          <BrandLockup />
          <div className="welcome__intro">
            <p className="eyebrow">Welcome</p>
            <h1 className="welcome__title">
              A private ledger,
              <br />
              made entirely yours.
            </h1>
            <p className="welcome__copy">
              MBISE INVOICE is a self-contained billing suite. Put your logo and details on it, and
              it becomes your studio&rsquo;s stationery — no accounts, no noise.
            </p>
          </div>
          <ul className="welcome__points">
            <li>Branded invoices, printed beautifully to A4.</li>
            <li>Clients, drafts, payments and overdue tracking.</li>
            <li>Everything stored privately in this browser.</li>
          </ul>
          <p className="welcome__foot">Crafted for owners.</p>
        </aside>

        <section className="welcome__form">
          <div>
            <p className="eyebrow">Set up takes one minute</p>
            <h2 className="welcome__form-title">Make it yours</h2>
            <p className="welcome__form-copy">
              These details appear on every invoice. You can refine everything later in Brand &
              settings.
            </p>
          </div>

          <div className="welcome__logo">
            <div className="welcome__logo-preview">
              {logo ? (
                <img src={logo} alt="Your logo" />
              ) : (
                <Monogram name={businessName || "Your Company"} size="lg" tone="champagne" />
              )}
            </div>
            <div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => logoInput.current?.click()}
              >
                <Upload size={14} /> {logo ? "Replace logo" : "Upload logo"}
              </button>
              <p className="welcome__logo-hint">Optional · PNG or SVG prints best</p>
            </div>
            <input
              ref={logoInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => pickLogo(event.target.files?.[0])}
            />
          </div>

          <div className="form-grid">
            <Field label="Business name" className="field--wide">
              <input
                className="input"
                value={businessName}
                onChange={(event) => {
                  setBusinessName(event.target.value);
                  setError("");
                }}
                placeholder="Your company or studio"
                autoFocus
              />
            </Field>
            <Field label="Contact email">
              <input
                className="input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="hello@yourcompany.com"
              />
            </Field>
            <Field label="Currency">
              <select
                className="select"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {error && <p className="form-error">{error}</p>}

          <div className="welcome__actions">
            <button type="button" className="btn btn--primary btn--block" onClick={() => finish()}>
              Enter my workspace <ArrowRight size={16} />
            </button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => finish(true)}>
              Skip for now — explore the sample workspace
            </button>
          </div>
          <p className="welcome__privacy">
            Nothing leaves this device. You can export a backup at any time.
          </p>
        </section>
      </div>
    </div>
  );
}
