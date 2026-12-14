import { useState } from "react";
import { Building2, CheckCircle2, Loader2, ScrollText, ShieldCheck } from "lucide-react";
import { ApiError } from "@/lib/api";
import { updateProfile, updateSettings } from "@/lib/operator-client";
import type { Session } from "@/lib/operator-types";
import {
  Field,
  Notice,
  SectionHeading,
  Toggle,
  btnForest,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/operator/ui";

const CURRENCIES = ["USD", "EUR", "GBP", "TZS", "KES", "ZAR"];
const LANGUAGES = ["English", "Swahili", "French", "Spanish", "German", "Italian"];

export function SettingsView({ session, onSession }: { session: Session; onSession: (session: Session) => void }) {
  const operator = session.operator;
  const settings = operator?.settings;

  const [profile, setProfile] = useState({
    companyName: operator?.companyName || "",
    contactName: operator?.contactName || "",
    phone: operator?.phone || "",
    website: operator?.website || "",
    address: operator?.address || "",
    country: operator?.country || "Tanzania",
    logoUrl: operator?.logoUrl || "",
    brandColor: operator?.brandColor || "#173d32",
    footerNote: operator?.footerNote || "",
  });
  const [proposal, setProposal] = useState({
    currency: settings?.currency || "USD",
    defaultCountry: settings?.defaultCountry || "Tanzania",
    defaultLanguage: settings?.defaultLanguage || "English",
    proposalValidDays: String(settings?.proposalValidDays ?? 14),
    depositDueDays: String(settings?.depositDueDays ?? 7),
    balanceDueDaysBeforeStart: String(settings?.balanceDueDaysBeforeStart ?? 30),
    taxLabel: settings?.taxLabel || "Tax",
    autoConfirmOnAccept: settings?.autoConfirmOnAccept === true,
    requireDepositToConfirm: settings?.requireDepositToConfirm !== false,
    requestTravelerInfo: settings?.requestTravelerInfo === true,
  });
  const [profileBusy, setProfileBusy] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [settingsNotice, setSettingsNotice] = useState("");

  const saveProfile = async () => {
    setProfileBusy(true);
    setProfileError("");
    setProfileNotice("");
    try {
      const result = await updateProfile({
        companyName: profile.companyName.trim(),
        contactName: profile.contactName.trim(),
        phone: profile.phone.trim(),
        website: profile.website.trim(),
        address: profile.address.trim(),
        country: profile.country.trim(),
        logoUrl: profile.logoUrl.trim(),
        brandColor: profile.brandColor,
        footerNote: profile.footerNote,
      });
      onSession({ ...session, operator: result.operator });
      setProfileNotice("Company profile saved. Proposals issued from now use these details.");
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : "The profile could not be saved.");
    } finally {
      setProfileBusy(false);
    }
  };

  const saveSettings = async () => {
    setSettingsBusy(true);
    setSettingsError("");
    setSettingsNotice("");
    try {
      const result = await updateSettings({
        currency: proposal.currency,
        defaultCountry: proposal.defaultCountry.trim(),
        defaultLanguage: proposal.defaultLanguage,
        proposalValidDays: Number(proposal.proposalValidDays),
        depositDueDays: Number(proposal.depositDueDays),
        balanceDueDaysBeforeStart: Number(proposal.balanceDueDaysBeforeStart),
        taxLabel: proposal.taxLabel.trim(),
        autoConfirmOnAccept: proposal.autoConfirmOnAccept,
        requireDepositToConfirm: proposal.requireDepositToConfirm,
        requestTravelerInfo: proposal.requestTravelerInfo,
      });
      onSession({ ...session, operator: result.operator });
      setSettingsNotice("Proposal rules saved. They apply to links and bookings created from now.");
    } catch (err) {
      setSettingsError(err instanceof ApiError ? err.message : "The settings could not be saved.");
    } finally {
      setSettingsBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="label-caps text-gold-ink">Settings</p>
        <h1 className="font-display type-page mt-2">How your desk behaves.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Company details appear on every client document. Proposal rules decide link
          lifetime and when an accepted proposal becomes a confirmed booking.
        </p>
      </div>

      <section className="border border-border bg-white">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <Building2 className="size-4 text-gold-ink" />
          <h2 className="font-display text-2xl text-forest">Company profile</h2>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" hint="Shown at the top of proposals and PDF documents.">
              <input className={inputClass} value={profile.companyName} onChange={(event) => setProfile({ ...profile, companyName: event.target.value })} />
            </Field>
            <Field label="Contact name">
              <input className={inputClass} value={profile.contactName} onChange={(event) => setProfile({ ...profile, contactName: event.target.value })} />
            </Field>
            <Field label="Email" hint="The email used for sign-in cannot be changed here.">
              <input className={`${inputClass} bg-secondary/50`} value={operator?.email || ""} readOnly />
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
            </Field>
            <Field label="Website">
              <input className={inputClass} value={profile.website} onChange={(event) => setProfile({ ...profile, website: event.target.value })} placeholder="https://" />
            </Field>
            <Field label="Country">
              <input className={inputClass} value={profile.country} onChange={(event) => setProfile({ ...profile, country: event.target.value })} />
            </Field>
            <Field label="Office address" className="sm:col-span-2">
              <input className={inputClass} value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} />
            </Field>
            <Field label="Logo URL" hint="A square image works best. Leave blank to use the compass mark.">
              <input className={inputClass} value={profile.logoUrl} onChange={(event) => setProfile({ ...profile, logoUrl: event.target.value })} placeholder="https://…" />
            </Field>
            <Field label="Brand accent">
              <div className="flex gap-2">
                <input className={inputClass} value={profile.brandColor} onChange={(event) => setProfile({ ...profile, brandColor: event.target.value })} placeholder="#173d32" />
                <input type="color" aria-label="Choose brand colour" className="h-11 w-14 border border-border bg-white p-1" value={profile.brandColor} onChange={(event) => setProfile({ ...profile, brandColor: event.target.value })} />
              </div>
            </Field>
            <Field label="Footer note" className="sm:col-span-2" hint="Optional line at the foot of each proposal, such as a licence or payment note.">
              <textarea className={textareaClass} rows={2} value={profile.footerNote} onChange={(event) => setProfile({ ...profile, footerNote: event.target.value })} />
            </Field>
          </div>
          {profileError ? <Notice tone="error">{profileError}</Notice> : null}
          {profileNotice ? <Notice tone="success"><span className="inline-flex items-center gap-2"><CheckCircle2 className="size-4" /> {profileNotice}</span></Notice> : null}
          <div className="flex justify-end">
            <button type="button" className={btnForest} onClick={() => void saveProfile()} disabled={profileBusy}>
              {profileBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              {profileBusy ? "Saving…" : "Save profile"}
            </button>
          </div>
        </div>
      </section>

      <section className="border border-border bg-white">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <ShieldCheck className="size-4 text-gold-ink" />
          <h2 className="font-display text-2xl text-forest">Proposal and booking rules</h2>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Default currency">
              <select className={selectClass} value={proposal.currency} onChange={(event) => setProposal({ ...proposal, currency: event.target.value })}>
                {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </Field>
            <Field label="Default country">
              <input className={inputClass} value={proposal.defaultCountry} onChange={(event) => setProposal({ ...proposal, defaultCountry: event.target.value })} />
            </Field>
            <Field label="Default language">
              <select className={selectClass} value={proposal.defaultLanguage} onChange={(event) => setProposal({ ...proposal, defaultLanguage: event.target.value })}>
                {LANGUAGES.map((language) => <option key={language} value={language}>{language}</option>)}
              </select>
            </Field>
            <Field label="Link validity (days)" hint="1–365. Each new link can override this.">
              <input className={inputClass} type="number" min={1} max={365} value={proposal.proposalValidDays} onChange={(event) => setProposal({ ...proposal, proposalValidDays: event.target.value })} />
            </Field>
            <Field label="Deposit due (days after issue)" hint="0–90 days.">
              <input className={inputClass} type="number" min={0} max={90} value={proposal.depositDueDays} onChange={(event) => setProposal({ ...proposal, depositDueDays: event.target.value })} />
            </Field>
            <Field label="Balance due (days before travel)" hint="0–180 days.">
              <input className={inputClass} type="number" min={0} max={180} value={proposal.balanceDueDaysBeforeStart} onChange={(event) => setProposal({ ...proposal, balanceDueDaysBeforeStart: event.target.value })} />
            </Field>
            <Field label="Tax label" hint="Shown beside tax lines. The rate is set per itinerary; nothing is assumed.">
              <input className={inputClass} value={proposal.taxLabel} onChange={(event) => setProposal({ ...proposal, taxLabel: event.target.value })} placeholder="VAT" />
            </Field>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <Toggle
              checked={proposal.requireDepositToConfirm}
              onChange={(value) => setProposal({ ...proposal, requireDepositToConfirm: value })}
              label="Require the deposit before confirming"
              hint="Blocks booking confirmation until recorded payments reach the deposit."
            />
            <Toggle
              checked={proposal.autoConfirmOnAccept}
              onChange={(value) => setProposal({ ...proposal, autoConfirmOnAccept: value })}
              label="Auto-confirm on acceptance"
              hint="Only applies when no deposit is required. Otherwise the booking stays pending."
            />
            <Toggle
              checked={proposal.requestTravelerInfo}
              onChange={(value) => setProposal({ ...proposal, requestTravelerInfo: value })}
              label="Request traveller details on the proposal"
              hint="Adds a traveller form for names, ages and nationalities to new links."
            />
          </div>

          {proposal.autoConfirmOnAccept && proposal.requireDepositToConfirm ? (
            <Notice tone="warning">
              Auto-confirm is switched on, but the deposit requirement still takes priority:
              bookings will stay pending until the deposit is recorded.
            </Notice>
          ) : null}
          {settingsError ? <Notice tone="error">{settingsError}</Notice> : null}
          {settingsNotice ? <Notice tone="success"><span className="inline-flex items-center gap-2"><CheckCircle2 className="size-4" /> {settingsNotice}</span></Notice> : null}
          <div className="flex justify-end">
            <button type="button" className={btnForest} onClick={() => void saveSettings()} disabled={settingsBusy}>
              {settingsBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              {settingsBusy ? "Saving…" : "Save proposal rules"}
            </button>
          </div>
        </div>
      </section>

      <section className="border border-border bg-white p-5">
        <SectionHeading
          eyebrow="Pricing defaults"
          title="Per-itinerary pricing stays in the builder"
          description="Markup or margin, taxes, discounts and rounding are set on each itinerary so a proposal is always reproducible from its own settings. Your company currency here is only the starting default."
        />
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <ScrollText className="mt-0.5 size-4 shrink-0 text-gold-ink" />
          Issued proposal snapshots keep the figures frozen at issue time. Changing these
          defaults never rewrites a proposal already sent to a client.
        </p>
      </section>
    </div>
  );
}
