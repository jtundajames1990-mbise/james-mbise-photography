import { useEffect, useState } from "react";
import {
  Archive,
  Copy,
  Compass,
  Library as LibraryIcon,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import {
  archiveLibraryItem,
  copyLibraryItem,
  createLibraryItem,
  loadLibrary,
  updateLibraryItem,
} from "@/lib/operator-client";
import { LIBRARY_KINDS, type LibraryKind } from "@/lib/operator-engine";
import type { LibraryItem, Session } from "@/lib/operator-types";
import { TagEditor } from "@/components/operator/TagEditor";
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
import { labelize, money, timeAgo } from "@/lib/operator-format";

type Draft = {
  id: string | null;
  kind: LibraryKind;
  name: string;
  category: string;
  description: string;
  location: string;
  country: string;
  region: string;
  images: string[];
  durationMin: string;
  price: string;
  currency: string;
  supplier: string;
  included: string[];
  notes: string;
  availability: string;
  latitude: string;
  longitude: string;
  visibility: "private" | "marketplace";
  active: boolean;
};

function blankDraft(currency: string): Draft {
  return {
    id: null,
    kind: "accommodation",
    name: "",
    category: "",
    description: "",
    location: "",
    country: "Tanzania",
    region: "",
    images: [],
    durationMin: "",
    price: "",
    currency,
    supplier: "",
    included: [],
    notes: "",
    availability: "",
    latitude: "",
    longitude: "",
    visibility: "private",
    active: true,
  };
}

function draftFrom(item: LibraryItem): Draft {
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    category: item.category,
    description: item.description,
    location: item.location,
    country: item.country,
    region: item.region,
    images: item.images || [],
    durationMin: item.durationMin ? String(item.durationMin) : "",
    price: item.price ? String(item.price) : "",
    currency: item.currency,
    supplier: item.supplier,
    included: item.included || [],
    notes: item.notes,
    availability: item.availability,
    latitude: item.latitude === null ? "" : String(item.latitude),
    longitude: item.longitude === null ? "" : String(item.longitude),
    visibility: item.visibility,
    active: item.active,
  };
}

export function LibraryView({ session }: { session: Session }) {
  const canManage = session.permissions?.manageLibrary === true;
  const canDelete = session.permissions?.delete === true;
  const [tab, setTab] = useState<"own" | "marketplace">("own");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [own, setOwn] = useState<LibraryItem[]>([]);
  const [market, setMarket] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadLibrary(query.trim(), kind);
      setOwn(data.items || []);
      setMarket(data.marketplace || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The library could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFormError("Give the item a name.");
      return;
    }
    const payload = {
      kind: draft.kind,
      name: draft.name.trim(),
      category: draft.category.trim(),
      description: draft.description,
      location: draft.location.trim(),
      country: draft.country.trim(),
      region: draft.region.trim(),
      images: draft.images,
      durationMin: Number(draft.durationMin) || 0,
      price: Number(draft.price) || 0,
      currency: draft.currency || "USD",
      supplier: draft.supplier.trim(),
      included: draft.included,
      notes: draft.notes,
      availability: draft.availability,
      latitude: draft.latitude === "" ? null : Number(draft.latitude),
      longitude: draft.longitude === "" ? null : Number(draft.longitude),
      visibility: draft.visibility,
      active: draft.active,
    };
    setBusy(true);
    setFormError("");
    try {
      if (draft.id) await updateLibraryItem(draft.id, payload);
      else await createLibraryItem(payload);
      setNotice(draft.id ? "Library item updated." : `${payload.name} added to your library.`);
      setDraft(null);
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "The item could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (item: LibraryItem) => {
    if (!window.confirm(`Archive ${item.name}? Existing itinerary days keep their current details.`)) return;
    try {
      await archiveLibraryItem(item.id);
      setNotice(`${item.name} archived.`);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The item could not be archived.");
    }
  };

  const copy = async (item: LibraryItem) => {
    try {
      const result = await copyLibraryItem(item.id);
      setNotice(`${result.item.name} added to your private library.`);
      setTab("own");
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The item could not be copied.");
    }
  };

  const rows = tab === "own" ? own : market;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Reusable library</p>
          <h1 className="font-display type-page mt-2">What you already know.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Destinations, activities, stays, transport, vehicles, guides and
            experiences you can drop into any day. Supplier prices stay private.
          </p>
        </div>
        {canManage ? (
          <button type="button" className={btnForest} onClick={() => { setDraft(blankDraft(session.operator?.settings.currency || "USD")); setFormError(""); }}>
            <Plus className="size-4" /> Add library item
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border">
        {([["own", "My library"], ["marketplace", "Marketplace"]] as const).map(([key, label]) => (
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

      <form className="flex flex-wrap gap-2 border border-border bg-white p-3" onSubmit={(event) => { event.preventDefault(); void load(); }}>
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input className={`${inputClass} pl-9`} placeholder="Search name, location, category or supplier" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select className={`${selectClass} w-auto min-w-[170px]`} value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">All kinds</option>
          {LIBRARY_KINDS.map((item) => <option key={item} value={item}>{labelize(item)}</option>)}
        </select>
        <button type="submit" className={btnOutlineLight}>Apply</button>
      </form>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {loading ? (
        <Spinner label="Reading the library" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tab === "own" ? "Your library is empty" : "No marketplace items match"}
          body={tab === "own"
            ? "Add the lodges, guides and experiences you use often so a new itinerary can be built in minutes."
            : "Try a different kind or search term. Marketplace items are shared by other operators."}
          action={canManage && tab === "own" ? <button type="button" className={btnForest} onClick={() => setDraft(blankDraft(session.operator?.settings.currency || "USD"))}><Plus className="size-4" /> Add the first item</button> : undefined}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((item) => (
            <article key={item.id} className="flex gap-4 border border-border bg-white p-4">
              {item.images[0] ? (
                <img src={item.images[0]} alt="" className="h-24 w-24 shrink-0 border border-border object-cover" loading="lazy" />
              ) : (
                <span className="grid h-24 w-24 shrink-0 place-items-center border border-dashed border-border text-muted-foreground"><LibraryIcon className="size-6" strokeWidth={1.3} /></span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="label-caps text-gold-ink">{labelize(item.kind)}{item.category ? ` · ${item.category}` : ""}</p>
                    <h2 className="font-display mt-1 truncate text-xl text-foreground">{item.name}</h2>
                  </div>
                  <p className="shrink-0 text-sm tabular-nums">{item.price ? money(item.price, item.currency) : "Price on file"}</p>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {item.location || item.country ? <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {[item.location, item.country].filter(Boolean).join(", ")}</span> : null}
                  {item.durationMin ? <span>{item.durationMin >= 60 ? `${Math.round(item.durationMin / 60)}h` : `${item.durationMin}m`}</span> : null}
                  {item.visibility === "marketplace" ? <span className="inline-flex items-center gap-1 text-gold-ink"><Star className="size-3" /> Marketplace</span> : null}
                  {!item.active ? <span className="text-red-900">Archived</span> : null}
                </p>
                {item.description ? <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-charcoal/65">{item.description}</p> : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[0.68rem] text-muted-foreground">{tab === "own" ? `Edited ${timeAgo(item.updatedAt)}` : item.supplier || "Shared by another operator"}</p>
                  <div className="flex gap-1">
                    {tab === "own" && canManage ? (
                      <button type="button" className={btnGhost} onClick={() => { setDraft(draftFrom(item)); setFormError(""); }}><Pencil className="size-3.5" /> Edit</button>
                    ) : null}
                    {canManage ? (
                      <button type="button" className={btnGhost} onClick={() => void copy(item)}><Copy className="size-3.5" /> {tab === "own" ? "Copy" : "Add"}</button>
                    ) : null}
                    {tab === "own" && canDelete && item.active ? (
                      <button type="button" className={btnGhost} onClick={() => void archive(item)} aria-label={`Archive ${item.name}`}><Archive className="size-3.5" /></button>
                    ) : null}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Compass className="size-4 text-gold-ink" />
        Marketplace items are copied into your private library before use. Your supplier
        costs are never visible to other operators.
      </p>

      <Modal open={Boolean(draft)} onClose={() => setDraft(null)} title={draft?.id ? "Edit library item" : "Add library item"} wide>
        {draft ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Kind">
                <select className={selectClass} value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as LibraryKind })}>
                  {LIBRARY_KINDS.map((item) => <option key={item} value={item}>{labelize(item)}</option>)}
                </select>
              </Field>
              <Field label="Name" className="sm:col-span-2">
                <input className={inputClass} required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Olakira Camp" />
              </Field>
              <Field label="Category">
                <input className={inputClass} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="Tented camp" />
              </Field>
              <Field label="Location">
                <input className={inputClass} value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} placeholder="Seronera, Serengeti" />
              </Field>
              <Field label="Region">
                <input className={inputClass} value={draft.region} onChange={(event) => setDraft({ ...draft, region: event.target.value })} placeholder="Serengeti" />
              </Field>
              <Field label="Country">
                <input className={inputClass} value={draft.country} onChange={(event) => setDraft({ ...draft, country: event.target.value })} />
              </Field>
              <Field label="Supplier" hint="Internal reference only.">
                <input className={inputClass} value={draft.supplier} onChange={(event) => setDraft({ ...draft, supplier: event.target.value })} />
              </Field>
              <Field label="Duration (minutes)">
                <input className={inputClass} type="number" min="0" value={draft.durationMin} onChange={(event) => setDraft({ ...draft, durationMin: event.target.value })} placeholder="90" />
              </Field>
              <Field label="Price">
                <input className={inputClass} type="number" min="0" step="0.01" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} placeholder="0.00" />
              </Field>
              <Field label="Currency">
                <select className={selectClass} value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value })}>
                  {["USD", "EUR", "GBP", "TZS", "KES", "ZAR"].map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
              </Field>
              <Field label="Latitude" hint="Optional, used for the route map.">
                <input className={inputClass} type="number" step="0.0001" min="-90" max="90" value={draft.latitude} onChange={(event) => setDraft({ ...draft, latitude: event.target.value })} />
              </Field>
              <Field label="Longitude">
                <input className={inputClass} type="number" step="0.0001" min="-180" max="180" value={draft.longitude} onChange={(event) => setDraft({ ...draft, longitude: event.target.value })} />
              </Field>
              <Field label="Availability" className="sm:col-span-2">
                <input className={inputClass} value={draft.availability} onChange={(event) => setDraft({ ...draft, availability: event.target.value })} placeholder="Closed April–May; check seasonal rates" />
              </Field>
              <div className="space-y-3 sm:col-span-2 lg:col-span-3">
                <Field label="Description">
                  <textarea className={textareaClass} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={3} />
                </Field>
                <Field label="Internal notes" hint="Never copied to the client proposal.">
                  <textarea className={textareaClass} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} rows={2} />
                </Field>
                <TagEditor label="What is included" values={draft.included} onChange={(values) => setDraft({ ...draft, included: values })} placeholder="Full board, laundry, park fees" />
                <TagEditor label="Image URLs" values={draft.images} onChange={(values) => setDraft({ ...draft, images: values })} placeholder="https://…" max={6} />
              </div>
              <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
                <Toggle checked={draft.active} onChange={(value) => setDraft({ ...draft, active: value })} label="Active" hint="Archived items stay on existing itineraries but leave the picker." />
                <Toggle
                  checked={draft.visibility === "marketplace"}
                  onChange={(value) => setDraft({ ...draft, visibility: value ? "marketplace" : "private" })}
                  label="Share in marketplace"
                  hint="Shares name, images and description with other operators. Supplier and notes stay private."
                />
              </div>
            </div>
            {formError ? <div className="mt-4"><Notice tone="error">{formError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" className={btnForest} onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save item"}</button>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
