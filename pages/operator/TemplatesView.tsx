import { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  CalendarDays,
  Copy,
  LayoutTemplate,
  Pencil,
  Plus,
  RefreshCw,
  Star,
} from "lucide-react";
import { useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import {
  archiveTemplate,
  copyTemplate,
  createItineraryFromTemplate,
  createTemplate,
  loadTemplates,
  updateTemplate,
} from "@/lib/operator-client";
import type { Session, Template } from "@/lib/operator-types";
import type { TravelStyle } from "@/lib/operator-engine";
import { TRAVEL_STYLES } from "@/lib/operator-engine";
import {
  EmptyState,
  Field,
  Modal,
  Notice,
  Spinner,
  Toggle,
  btnForest,
  btnGhost,
  btnOutlineLight,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/operator/ui";
import { labelize, timeAgo } from "@/lib/operator-format";

type Draft = { id: string | null; name: string; description: string; travelStyle: TravelStyle; visibility: "private" | "marketplace"; active: boolean };

function todayPlus(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function TemplatesView({ session }: { session: Session }) {
  const { navigate } = useRouter();
  const canWrite = session.permissions?.write === true;
  const canDelete = session.permissions?.delete === true;
  const [tab, setTab] = useState<"own" | "marketplace">("own");
  const [own, setOwn] = useState<Template[]>([]);
  const [market, setMarket] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [using, setUsing] = useState<Template | null>(null);
  const [useForm, setUseForm] = useState({ startDate: todayPlus(30), title: "", clientName: "", clientEmail: "", clientPhone: "", adults: 2, children: 0 });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadTemplates();
      setOwn(data.templates || []);
      setMarket(data.marketplace || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Templates could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!draft) return;
    if (draft.name.trim().length < 2) {
      setFormError("Give the template a name.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      if (draft.id) {
        await updateTemplate(draft.id, {
          name: draft.name.trim(),
          description: draft.description,
          travelStyle: draft.travelStyle,
          visibility: draft.visibility,
          active: draft.active,
        });
      } else {
        await createTemplate({ name: draft.name.trim(), description: draft.description });
      }
      setNotice(draft.id ? "Template updated." : `${draft.name.trim()} created. Add days from the itinerary builder to fill it in.`);
      setDraft(null);
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "The template could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (template: Template) => {
    if (!window.confirm(`Archive ${template.name}? It will leave the template picker.`)) return;
    try {
      await archiveTemplate(template.id);
      setNotice(`${template.name} archived.`);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The template could not be archived.");
    }
  };

  const copy = async (template: Template) => {
    try {
      const result = await copyTemplate(template.id);
      setNotice(`${result.template.name} added to your templates.`);
      setTab("own");
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The template could not be copied.");
    }
  };

  const use = async () => {
    if (!using) return;
    if (!useForm.startDate) {
      setFormError("Choose a start date.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const result = await createItineraryFromTemplate(using.id, {
        startDate: useForm.startDate,
        title: useForm.title.trim() || undefined,
        clientName: useForm.clientName.trim() || undefined,
        clientEmail: useForm.clientEmail.trim() || undefined,
        clientPhone: useForm.clientPhone.trim() || undefined,
        adults: useForm.adults,
        children: useForm.children,
      });
      navigate(`/operator/itineraries/${result.itinerary.id}`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "The itinerary could not be created from this template.");
    } finally {
      setBusy(false);
    }
  };

  const rows = tab === "own" ? own : market;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Templates</p>
          <h1 className="font-display type-page mt-2">Repeatable journeys.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Save a proven itinerary as a template, then start a new client trip with
            days, costs and terms already in place.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className={btnForest} onClick={() => { setDraft({ id: null, name: "", description: "", travelStyle: "custom", visibility: "private", active: true }); setFormError(""); }}>
            <Plus className="size-4" /> New template
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border">
        {([["own", "My templates"], ["marketplace", "Marketplace"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
              tab === key ? "border-forest text-forest" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}{key === "marketplace" ? ` (${market.length})` : ""}
          </button>
        ))}
      </div>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {loading ? (
        <Spinner label="Loading templates" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tab === "own" ? "No templates yet" : "No marketplace templates"}
          body={tab === "own"
            ? "Open a finished itinerary and choose Save as template, or create one here and add its days in the builder."
            : "Marketplace templates appear when operators choose to share them."}
          action={tab === "own" && canWrite ? <button type="button" className={btnForest} onClick={() => setDraft({ id: null, name: "", description: "", travelStyle: "custom", visibility: "private", active: true })}><Plus className="size-4" /> New template</button> : undefined}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((template) => (
            <article key={template.id} className="flex flex-col border border-border bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="label-caps text-gold-ink">{labelize(template.travelStyle)} · {template.durationDays} {template.durationDays === 1 ? "day" : "days"}</p>
                  <h2 className="font-display mt-1 text-2xl text-foreground">{template.name}</h2>
                </div>
                {template.visibility === "marketplace" ? <span className="inline-flex items-center gap-1 text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-gold-ink"><Star className="size-3" /> Shared</span> : null}
              </div>
              {template.description ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{template.description}</p> : null}
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                <span>{template.highlights?.length || 0} highlights</span>
                <span>{template.days?.length || 0} prepared days</span>
                <span>{tab === "own" ? `Edited ${timeAgo(template.updatedAt)}` : "Shared template"}</span>
                {!template.active ? <span className="text-red-900">Archived</span> : null}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {canWrite ? (
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 border border-forest bg-forest px-3 text-xs font-semibold uppercase tracking-[0.12em] text-ivory hover:bg-forest-hover"
                    onClick={() => { setUsing(template); setUseForm({ startDate: todayPlus(30), title: "", clientName: "", clientEmail: "", clientPhone: "", adults: 2, children: 0 }); setFormError(""); }}
                  >
                    <CalendarDays className="size-3.5" /> Start a trip
                  </button>
                ) : null}
                {tab === "own" && canWrite ? (
                  <button type="button" className={btnGhost} onClick={() => { setDraft({ id: template.id, name: template.name, description: template.description, travelStyle: template.travelStyle, visibility: template.visibility, active: template.active }); setFormError(""); }}>
                    <Pencil className="size-3.5" /> Edit
                  </button>
                ) : null}
                {canWrite ? <button type="button" className={btnGhost} onClick={() => void copy(template)}><Copy className="size-3.5" /> Copy to mine</button> : null}
                {tab === "own" && canDelete && template.active ? (
                  <button type="button" className={btnGhost} onClick={() => void archive(template)}><Archive className="size-3.5" /> Archive</button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <LayoutTemplate className="size-4 text-gold-ink" />
        Starting from a template copies its days and costs into a new draft. The template
        itself is never changed by a client trip.
      </div>

      <Modal open={Boolean(draft)} onClose={() => setDraft(null)} title={draft?.id ? "Edit template" : "New template"}>
        {draft ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" className="sm:col-span-2">
                <input className={inputClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Seven days — northern circuit" />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <textarea className={textareaClass} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={3} placeholder="Tarangire, Serengeti and Ngorongoro for a first safari." />
              </Field>
              {draft.id ? (
                <>
                  <Field label="Travel style">
                    <select className={selectClass} value={draft.travelStyle} onChange={(event) => setDraft({ ...draft, travelStyle: event.target.value as TravelStyle })}>
                      {TRAVEL_STYLES.map((style) => <option key={style} value={style}>{labelize(style)}</option>)}
                    </select>
                  </Field>
                  <div className="space-y-3">
                    <Toggle checked={draft.active} onChange={(value) => setDraft({ ...draft, active: value })} label="Active" />
                    <Toggle checked={draft.visibility === "marketplace"} onChange={(value) => setDraft({ ...draft, visibility: value ? "marketplace" : "private" })} label="Share in marketplace" />
                  </div>
                </>
              ) : (
                <p className="sm:col-span-2 text-xs leading-relaxed text-muted-foreground">
                  A new template starts empty. Save an itinerary as a template from its
                  review step to capture ready-made days and costs.
                </p>
              )}
            </div>
            {formError ? <div className="mt-4"><Notice tone="error">{formError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" className={btnForest} onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save template"}</button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={Boolean(using)} onClose={() => setUsing(null)} title={using ? `Start a trip from ${using.name}` : "Start a trip"}>
        {using ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date">
                <input className={inputClass} type="date" value={useForm.startDate} onChange={(event) => setUseForm({ ...useForm, startDate: event.target.value })} />
              </Field>
              <Field label="Trip title" hint={`Defaults to ${using.name} plus the start date.`}>
                <input className={inputClass} value={useForm.title} onChange={(event) => setUseForm({ ...useForm, title: event.target.value })} placeholder={using.name} />
              </Field>
              <Field label="Client name">
                <input className={inputClass} value={useForm.clientName} onChange={(event) => setUseForm({ ...useForm, clientName: event.target.value })} />
              </Field>
              <Field label="Client email">
                <input className={inputClass} type="email" value={useForm.clientEmail} onChange={(event) => setUseForm({ ...useForm, clientEmail: event.target.value })} />
              </Field>
              <Field label="Client phone">
                <input className={inputClass} value={useForm.clientPhone} onChange={(event) => setUseForm({ ...useForm, clientPhone: event.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Adults">
                  <input className={inputClass} type="number" min="1" value={useForm.adults} onChange={(event) => setUseForm({ ...useForm, adults: Number(event.target.value) })} />
                </Field>
                <Field label="Children">
                  <input className={inputClass} type="number" min="0" value={useForm.children} onChange={(event) => setUseForm({ ...useForm, children: Number(event.target.value) })} />
                </Field>
              </div>
            </div>
            <p className="mt-4 border-l-2 border-champagne pl-3 text-xs leading-relaxed text-muted-foreground">
              The template has {using.durationDays} {using.durationDays === 1 ? "day" : "days"}; the new draft will
              span that many days from the start date. Costs and terms are copied for review.
            </p>
            {formError ? <div className="mt-4"><Notice tone="error">{formError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setUsing(null)}>Cancel</button>
              <button type="button" className={btnForest} onClick={() => void use()} disabled={busy}>
                {busy ? "Creating…" : "Create draft"} <ArrowRight className="size-4" />
              </button>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
