import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  FileDown,
  Library,
  Link2,
  Map,
  Plus,
  Route,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import {
  archiveItinerary,
  duplicateItinerary,
  issueProposal,
  loadClients,
  loadItineraries,
  loadItinerary,
  loadLibrary,
  loadProposalVersion,
  logDocument,
  reissueProposalLink,
  revokeProposalLink,
  saveAsTemplate,
  updateItinerary,
} from "@/lib/operator-client";
import type {
  Client,
  Day,
  Itinerary,
  ItineraryDetail,
  LibraryItem,
  ProposalLink,
  PublicSnapshot,
  Session,
} from "@/lib/operator-types";
import {
  DEFAULT_QUOTE_SETTINGS,
  TRAVEL_STYLES,
  computeQuote,
  deriveDuration,
  dayDate,
  shiftDate,
} from "@/lib/operator-engine";
import type { QuoteResult } from "@/lib/operator-engine";
import {
  Field,
  Modal,
  Notice,
  StatusPill,
  Toggle,
  btnForest,
  btnGhost,
  btnOutlineLight,
  inputClass,
  selectClass,
  textareaClass,
  EmptyState,
  Spinner,
} from "@/components/operator/ui";
import { TagEditor } from "@/components/operator/TagEditor";
import { DayCard } from "@/components/operator/DayCard";
import { PricingPanel } from "@/components/operator/PricingPanel";
import { ProposalDocument } from "@/components/operator/ProposalDocument";
import { dateRange, labelize, money, percent, shortDate, timeAgo } from "@/lib/operator-format";
import { cloneDay, dayWarnings, emptyDay, ensureDuration, readinessIssues } from "@/lib/operator-draft";
import { buildItineraryDocument, downloadBlob, type DocumentKind } from "@/lib/itinerary-pdf";

const STEPS = [
  { key: "trip", label: "Trip", note: "Client and dates" },
  { key: "days", label: "Days", note: "The itinerary" },
  { key: "route", label: "Route", note: "Distance and flow" },
  { key: "pricing", label: "Pricing", note: "Costs and margin" },
  { key: "terms", label: "Terms", note: "Inclusions and policies" },
  { key: "review", label: "Review", note: "Issue and documents" },
] as const;

const PHOTOS = [
  "/photos/james-north-ridge.jpg",
  "/photos/james-silence.jpg",
  "/photos/james-dunes.jpg",
  "/photos/james-the-crossing.jpg",
  "/photos/james-still-water.jpg",
];

const CURRENCIES = ["USD", "EUR", "GBP", "TZS", "KES", "ZAR"];
const LANGUAGES = ["English", "Swahili", "French", "Spanish", "German", "Italian"];

type IssuedLink = { url: string; token?: string; expiresAt: string; hint: string };

function Section({ title, note, action, children }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-border bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-display text-2xl text-foreground">{title}</h2>
          {note ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{note}</p> : null}
        </div>
        {action}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function BuilderView({ session, id }: { session: Session; id: string }) {
  const { navigate } = useRouter();
  const canWrite = session.permissions?.write === true;
  const canIssue = session.permissions?.issue === true;
  const canDelete = session.permissions?.delete === true;

  const [detail, setDetail] = useState<ItineraryDetail | null>(null);
  const [draft, setDraft] = useState<Itinerary | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [issueModal, setIssueModal] = useState(false);
  const [issueBusy, setIssueBusy] = useState(false);
  const [validDays, setValidDays] = useState(session.operator?.settings.proposalValidDays || 14);
  const [issueMessage, setIssueMessage] = useState("");
  const [readiness, setReadiness] = useState<string[]>([]);
  const [issuedLink, setIssuedLink] = useState<IssuedLink | null>(null);

  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [templateVisibility, setTemplateVisibility] = useState("private");
  const [templateBusy, setTemplateBusy] = useState(false);

  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTarget, setCopyTarget] = useState<number | null>(null);
  const [copyList, setCopyList] = useState<Array<{ id: string; title: string; reference: string; clientName: string }>>([]);
  const [copySource, setCopySource] = useState<ItineraryDetail | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);

  const [preview, setPreview] = useState<{ version: number; snapshot: PublicSnapshot } | null>(null);
  const [previewBusy, setPreviewBusy] = useState("");

  const [routeLeg, setRouteLeg] = useState(0);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [data, items, contacts] = await Promise.all([loadItinerary(id), loadLibrary(), loadClients()]);
      setDetail(data);
      setDraft(data.itinerary);
      setLibrary(items.items || []);
      setClients(contacts.clients || []);
      setDirty(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "This itinerary could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    setNotice("");
    setIssuedLink(null);
  }, [id]);

  const quote = useMemo<QuoteResult>(() => {
    if (!draft) return computeQuote({ pricing: DEFAULT_QUOTE_SETTINGS });
    const duration = deriveDuration(draft.startDate, draft.endDate);
    return computeQuote({
      currency: draft.currency,
      adults: draft.adults,
      children: draft.children,
      days: duration.valid ? duration.days : draft.days.length,
      nights: duration.valid ? duration.nights : Math.max(0, draft.days.length - 1),
      rooms: draft.rooms,
      singleRooms: draft.singleRooms,
      vehicles: draft.vehicles,
      costs: draft.costs,
      pricing: draft.pricing,
    });
  }, [draft]);

  const localWarnings = useMemo(() => (draft ? dayWarnings(draft.days, draft.startDate, draft.endDate) : []), [draft]);
  const combinedWarnings = useMemo(() => {
    const seen = new Set<string>();
    return [...localWarnings, ...quote.warnings.map((warning) => ({ code: warning.code, message: warning.message }))]
      .filter((warning) => {
        if (seen.has(warning.message)) return false;
        seen.add(warning.message);
        return true;
      });
  }, [localWarnings, quote]);

  const change = (patch: Partial<Itinerary>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
    setNotice("");
  };

  const changeDays = (days: Day[]) => change({ days });

  const updateStartDate = (value: string) => {
    if (!draft) return;
    const duration = deriveDuration(draft.startDate, draft.endDate);
    const length = duration.valid ? duration.days : Math.max(1, draft.days.length);
    const endDate = shiftDate(value, Math.max(0, length - 1));
    change({ startDate: value, endDate, days: ensureDuration(draft.days, value, endDate, draft.autoDates) });
  };

  const updateEndDate = (value: string) => {
    if (!draft || !value) return;
    if (value < draft.startDate) {
      setError("The departure date must be on or after the arrival date.");
      return;
    }
    change({ endDate: value, days: ensureDuration(draft.days, draft.startDate, value, draft.autoDates) });
  };

  const toggleAutoDates = (value: boolean) => {
    if (!draft) return;
    change({ autoDates: value, days: ensureDuration(draft.days, draft.startDate, draft.endDate, value) });
  };

  const addDay = () => {
    if (!draft) return;
    const endDate = shiftDate(draft.endDate, 1);
    const next = [...draft.days, emptyDay(draft.autoDates ? dayDate(draft.startDate, draft.days.length) : shiftDate(draft.startDate, draft.days.length))];
    change({ endDate, days: next });
    setStep(1);
  };

  const deleteDay = (index: number) => {
    if (!draft || draft.days.length <= 1) return;
    if (!window.confirm(`Remove day ${index + 1}? Its details will be lost.`)) return;
    const days = draft.days.filter((_, itemIndex) => itemIndex !== index);
    const endDate = shiftDate(draft.startDate, Math.max(0, days.length - 1));
    change({ endDate, days });
  };

  const duplicateDay = (index: number) => {
    if (!draft) return;
    const days = [...draft.days];
    days.splice(index + 1, 0, cloneDay(draft.days[index]));
    const endDate = shiftDate(draft.startDate, Math.max(0, days.length - 1));
    change({ endDate, days });
  };

  const moveDay = (index: number, direction: -1 | 1) => {
    if (!draft) return;
    const target = index + direction;
    if (target < 0 || target >= draft.days.length) return;
    const days = [...draft.days];
    [days[index], days[target]] = [days[target], days[index]];
    change({ days: draft.autoDates ? ensureDuration(days, draft.startDate, draft.endDate, true) : days });
  };

  const openCopy = async (index: number) => {
    setCopyTarget(index);
    setCopyOpen(true);
    setCopySource(null);
    setCopyBusy(true);
    try {
      const data = await loadItineraries({ limit: 50 });
      setCopyList((data.itineraries || []).filter((item) => item.id !== id).map((item) => ({
        id: item.id,
        title: item.title,
        reference: item.reference,
        clientName: item.clientName,
      })));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Other itineraries could not be loaded.");
    } finally {
      setCopyBusy(false);
    }
  };

  const chooseCopySource = async (sourceId: string) => {
    setCopyBusy(true);
    try {
      setCopySource(await loadItinerary(sourceId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That itinerary could not be opened.");
    } finally {
      setCopyBusy(false);
    }
  };

  const applyCopyDay = (day: Day) => {
    if (!draft || copyTarget === null) return;
    const days = [...draft.days];
    const cloned = cloneDay(day);
    cloned.date = draft.autoDates ? dayDate(draft.startDate, days.length) : cloned.date || dayDate(draft.startDate, days.length);
    days.splice(copyTarget + 1, 0, cloned);
    const endDate = shiftDate(draft.startDate, Math.max(0, days.length - 1));
    change({ endDate, days: draft.autoDates ? ensureDuration(days, draft.startDate, endDate, true) : days });
    setCopyOpen(false);
    setCopySource(null);
    setNotice("Day copied. Review the dates and costs before issuing.");
  };

  const payload = (source: Itinerary): Partial<Itinerary> & { days: Day[]; costs: Itinerary["costs"] } => ({
    title: source.title,
    status: source.status === "ready" ? "ready" : "draft",
    clientId: source.clientId || null,
    clientName: source.clientName,
    clientEmail: source.clientEmail,
    clientPhone: source.clientPhone,
    adults: source.adults,
    children: source.children,
    childrenAges: source.childrenAges,
    startDate: source.startDate,
    endDate: source.endDate,
    country: source.country,
    regions: source.regions,
    destinations: Array.from(new Set(source.days.map((day) => day.destination).filter(Boolean))),
    travelStyle: source.travelStyle,
    language: source.language,
    currency: source.currency,
    introduction: source.introduction,
    internalNotes: source.internalNotes,
    highlights: source.highlights,
    heroImage: source.heroImage,
    rooms: source.rooms,
    singleRooms: source.singleRooms,
    vehicles: source.vehicles,
    autoDates: source.autoDates,
    requiresTravelerInfo: source.requiresTravelerInfo,
    days: source.days,
    costs: source.costs,
    pricing: source.pricing,
    inclusions: source.inclusions,
    policies: source.policies,
    optionalActivities: source.optionalActivities,
  });

  const save = async (quiet = false): Promise<{ itinerary: Itinerary; quote: QuoteResult } | null> => {
    if (!draft) return null;
    if (!draft.title.trim()) {
      setError("Give the trip a title before saving.");
      return null;
    }
    if (!draft.startDate || !draft.endDate || draft.endDate < draft.startDate) {
      setError("Set an arrival and departure date before saving.");
      return null;
    }
    if (draft.pricing.override && !draft.pricing.override.reason.trim()) {
      setError("Record a reason for the price override before saving.");
      return null;
    }
    setSaving(true);
    setError("");
    try {
      const result = await updateItinerary(id, payload(draft));
      setDraft(result.itinerary);
      setDetail((current) => (current ? { ...current, itinerary: result.itinerary, quote: result.quote } : current));
      setDirty(false);
      if (!quiet) setNotice(`Saved ${result.itinerary.reference}.`);
      return { itinerary: result.itinerary, quote: result.quote };
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be saved.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const refreshMeta = async () => {
    const data = await loadItinerary(id);
    setDetail(data);
    setDraft((current) => (current ? {
      ...current,
      status: data.itinerary.status,
      revision: data.itinerary.revision,
      issuedVersion: data.itinerary.issuedVersion,
      lastIssuedAt: data.itinerary.lastIssuedAt,
      acceptedAt: data.itinerary.acceptedAt,
      bookingId: data.itinerary.bookingId,
    } : current));
    return data;
  };

  const startIssue = async () => {
    if (!draft) return;
    const saved = await save(true);
    if (!saved) return;
    const issues = readinessIssues(saved.itinerary, saved.quote);
    setReadiness(issues);
    if (issues.length) {
      setError("");
      setNotice("");
      return;
    }
    setIssueModal(true);
  };

  const confirmIssue = async () => {
    setIssueBusy(true);
    setError("");
    try {
      const result = await issueProposal(id, { validDays, message: issueMessage || undefined });
      setIssuedLink({ url: result.link.url, token: result.token, expiresAt: result.link.expiresAt, hint: result.link.tokenHint });
      setIssueModal(false);
      setNotice(`Version ${result.version.version} issued. Copy the private link now — it is shown once.`);
      await refreshMeta();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The proposal could not be issued.");
    } finally {
      setIssueBusy(false);
    }
  };

  const reissueLink = async (versionId: string, versionNumber: number) => {
    const answer = window.prompt(`Issue a fresh link for version ${versionNumber}. How many days should it stay open?`, String(validDays));
    if (answer === null) return;
    const days = Math.min(365, Math.max(1, Math.round(Number(answer) || validDays)));
    try {
      const result = await reissueProposalLink(id, versionId, days);
      setIssuedLink({ url: result.link.url, token: result.token, expiresAt: result.link.expiresAt, hint: result.link.tokenHint });
      setNotice(`A fresh link for version ${versionNumber} is ready. Older links were revoked. Copy it now.`);
      await refreshMeta();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "A fresh link could not be created.");
    }
  };

  const revoke = async (link: ProposalLink) => {
    if (!window.confirm("Revoke this proposal link? Anyone holding it will lose access immediately.")) return;
    try {
      await revokeProposalLink(link.id);
      setNotice("The proposal link was revoked.");
      await refreshMeta();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The link could not be revoked.");
    }
  };

  const openSnapshot = async (versionId: string) => {
    setPreviewBusy(versionId);
    setError("");
    try {
      const result = await loadProposalVersion(id, versionId);
      if (!result.version.snapshot) throw new Error("missing_snapshot");
      setPreview({ version: result.version.version, snapshot: result.version.snapshot as PublicSnapshot });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That issued version could not be opened.");
    } finally {
      setPreviewBusy("");
    }
  };

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied.`);
    } catch {
      setNotice("Copy failed. Select the link and copy it manually.");
    }
  };

  const exportDocument = async (kind: DocumentKind, mode: "detailed" | "compact") => {
    if (!draft || !session.operator) return;
    setError("");
    try {
      const blob = await buildItineraryDocument({
        itinerary: draft,
        quote,
        operator: session.operator,
        kind,
        mode,
        booking: detail?.booking || null,
        issuedVersion: detail?.versions.find((version) => version.status === "issued" || version.status === "accepted")?.version || null,
      });
      downloadBlob(blob, `${draft.reference}-${kind.replace(/_/g, "-")}.pdf`);
      void logDocument(id, { kind, mode, versionId: detail?.versions[0]?.id || null }).catch(() => undefined);
      setNotice(`${labelize(kind)} downloaded.`);
    } catch {
      setError("The document could not be generated. Try again, or capture the proposal snapshot as a fallback.");
    }
  };

  const openTemplate = async () => {
    if (!draft) return;
    const saved = await save(true);
    if (!saved) return;
    setTemplateName(`${saved.itinerary.title} template`);
    setTemplateDescription("");
    setTemplateVisibility("private");
    setTemplateOpen(true);
  };

  const createTemplate = async () => {
    if (!templateName.trim()) return;
    setTemplateBusy(true);
    try {
      await saveAsTemplate(id, { name: templateName.trim(), description: templateDescription || undefined, visibility: templateVisibility });
      setTemplateOpen(false);
      setNotice("Template saved. It is available in the templates desk.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The template could not be saved.");
    } finally {
      setTemplateBusy(false);
    }
  };

  const duplicate = async () => {
    if (!draft) return;
    try {
      const result = await duplicateItinerary(id);
      navigate(`/operator/itineraries/${result.itinerary.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be duplicated.");
    }
  };

  const archive = async () => {
    if (!draft) return;
    if (!window.confirm(`Archive ${draft.reference}? Existing proposal links stay as they are, and the trip leaves the working list.`)) return;
    try {
      await archiveItinerary(id);
      navigate("/operator/itineraries");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be archived.");
    }
  };

  const back = () => {
    if (dirty && !window.confirm("Leave without saving your latest changes?")) return;
    navigate("/operator/itineraries");
  };

  if (loading) return <Spinner label="Opening the itinerary" />;
  if (error && !draft) {
    return (
      <EmptyState
        title="The itinerary could not be opened"
        body={error}
        action={<Link to="/operator/itineraries" className={btnOutlineLight}><ArrowLeft className="size-4" /> Back to itineraries</Link>}
      />
    );
  }
  if (!draft || !detail) return null;

  const duration = deriveDuration(draft.startDate, draft.endDate);
  const daysCount = duration.valid ? duration.days : draft.days.length;
  const routeWarnings = localWarnings.filter((warning) => ["route_gap", "day_vehicle"].includes(warning.code));
  const routeDays = draft.days.map((day, index) => ({
    day,
    index,
    distance: day.transport.distanceKm,
    minutes: day.transport.durationMin,
    warnings: localWarnings.filter((warning) => warning.day === index + 1 && ["route_gap", "day_vehicle"].includes(warning.code)),
  }));
  const totalDistance = routeDays.reduce((sum, item) => sum + (Number(item.distance) || 0), 0);
  const totalMinutes = routeDays.reduce((sum, item) => sum + (Number(item.minutes) || 0), 0);
  const mapsKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "";
  const activeLeg = routeDays[Math.min(routeLeg, Math.max(0, routeDays.length - 1))];
  const acceptance = detail.versions.find((version) => version.status === "accepted");
  const booking = detail.booking;

  return (
    <div className="space-y-5">
      <div>
        <button type="button" className="label-caps inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground" onClick={back}>
          <ArrowLeft className="size-3.5" /> All itineraries
        </button>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{draft.reference}</span>
              <StatusPill status={draft.status} />
              {dirty ? <span className="label-caps text-amber-800">Unsaved changes</span> : <span className="label-caps text-muted-foreground">Saved</span>}
              {draft.issuedVersion ? <span className="label-caps text-muted-foreground">v{draft.issuedVersion} issued</span> : null}
            </div>
            <h1 className="font-display type-page mt-2 truncate">{draft.title || "Untitled safari"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {draft.clientName || "No client yet"} · {dateRange(draft.startDate, draft.endDate)} · {daysCount} {daysCount === 1 ? "day" : "days"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnOutlineLight} onClick={() => void save()} disabled={saving || !canWrite}>
              <Save className="size-4" /> {saving ? "Saving…" : "Save"}
            </button>
            {canIssue ? (
              <button type="button" className={btnForest} onClick={() => void startIssue()} disabled={saving}>
                <Send className="size-4" /> Issue proposal
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {!canWrite ? <Notice tone="info">View-only access. An owner or manager can grant edit rights in team settings.</Notice> : null}
      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => setError("")}>Dismiss</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success" action={<button type="button" className={btnGhost} onClick={() => setNotice("")}>Dismiss</button>}>{notice}</Notice> : null}
      {readiness.length ? (
        <Notice tone="warning">
          <p className="font-semibold">Before this proposal can be issued:</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">{readiness.map((issue) => <li key={issue}>{issue}</li>)}</ul>
        </Notice>
      ) : null}

      <div className="grid gap-2 border border-border bg-white p-2 sm:grid-cols-3 xl:grid-cols-6">
        {STEPS.map((item, index) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setStep(index)}
            className={`border px-3 py-2 text-left transition-colors ${step === index ? "border-forest bg-forest text-ivory" : "border-transparent hover:border-border"}`}
          >
            <span className={`label-caps text-[0.58rem] ${step === index ? "text-ivory/65" : "text-muted-foreground"}`}>Step {index + 1}</span>
            <span className="mt-0.5 block text-sm font-semibold">{item.label}</span>
            <span className={`block text-[0.68rem] ${step === index ? "text-ivory/60" : "text-muted-foreground"}`}>{item.note}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-2 border border-border bg-white px-4 py-3 text-xs sm:grid-cols-4">
        <div><span className="label-caps text-muted-foreground">Client total</span><p className="mt-1 font-semibold tabular-nums">{money(quote.clientTotal, draft.currency)}</p></div>
        <div><span className="label-caps text-muted-foreground">Deposit</span><p className="mt-1 font-semibold tabular-nums">{money(quote.depositAmount, draft.currency)}</p></div>
        <div><span className="label-caps text-muted-foreground">Margin</span><p className="mt-1 font-semibold tabular-nums">{percent(quote.marginBp)}</p></div>
        <div><span className="label-caps text-muted-foreground">Warnings</span><p className="mt-1 font-semibold tabular-nums">{combinedWarnings.length}</p></div>
      </div>

      <fieldset disabled={!canWrite} className="min-w-0">
        {step === 0 ? (
          <div className="space-y-4">
            <Section title="The trip" note="The essentials the client will see first.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Trip title" className="sm:col-span-2">
                  <input className={inputClass} value={draft.title} onChange={(event) => change({ title: event.target.value })} placeholder="Tarangire and the crater" />
                </Field>
                <Field label="Saved client" hint="Choosing a client fills their contact details. You can still edit them.">
                  <select
                    className={selectClass}
                    value={draft.clientId || ""}
                    onChange={(event) => {
                      const client = clients.find((item) => item.id === event.target.value);
                      change({
                        clientId: event.target.value || null,
                        clientName: client?.name || draft.clientName,
                        clientEmail: client?.email || "",
                        clientPhone: client?.phone || "",
                      });
                    }}
                  >
                    <option value="">No saved client</option>
                    {clients.map((client) => <option key={client.id} value={client.id}>{client.name}{client.email ? ` — ${client.email}` : ""}</option>)}
                  </select>
                </Field>
                <Field label="Status" hint={["draft", "ready"].includes(draft.status) ? undefined : "Editing an issued trip returns it to a working draft. The issued version is preserved."}>
                  <select className={selectClass} value={draft.status === "ready" ? "ready" : "draft"} onChange={(event) => change({ status: event.target.value as Itinerary["status"] })}>
                    <option value="draft">Draft — private</option>
                    <option value="ready">Ready to send</option>
                  </select>
                </Field>
                <Field label="Client name">
                  <input className={inputClass} value={draft.clientName} onChange={(event) => change({ clientName: event.target.value })} placeholder="Full name" />
                </Field>
                <Field label="Client email">
                  <input className={inputClass} type="email" value={draft.clientEmail} onChange={(event) => change({ clientEmail: event.target.value })} placeholder="name@example.com" />
                </Field>
                <Field label="Client phone">
                  <input className={inputClass} value={draft.clientPhone} onChange={(event) => change({ clientPhone: event.target.value })} placeholder="+255 700 000 000" />
                </Field>
                <div />
              </div>
            </Section>

            <Section title="Dates and travellers" note="The duration follows the dates. Days are generated automatically.">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="Arrival">
                  <input className={inputClass} type="date" value={draft.startDate} onChange={(event) => updateStartDate(event.target.value)} />
                </Field>
                <Field label="Departure">
                  <input className={inputClass} type="date" min={draft.startDate} value={draft.endDate} onChange={(event) => updateEndDate(event.target.value)} />
                </Field>
                <div className="sm:col-span-2">
                  <span className="label-caps text-muted-foreground">Duration</span>
                  <p className="mt-1.5 border border-border bg-secondary/30 px-3 py-2.5 text-sm">
                    {duration.valid ? `${duration.days} days · ${duration.nights} nights` : "Set valid dates"}
                  </p>
                </div>
                <Field label="Adults">
                  <input className={inputClass} type="number" min="1" max="60" value={draft.adults} onChange={(event) => change({ adults: Math.max(1, Number(event.target.value) || 1) })} />
                </Field>
                <Field label="Children">
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    max="30"
                    value={draft.children}
                    onChange={(event) => {
                      const children = Math.max(0, Number(event.target.value) || 0);
                      const ages = Array.from({ length: children }, (_, index) => draft.childrenAges[index] ?? 0);
                      change({ children, childrenAges: ages });
                    }}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <span className="label-caps text-muted-foreground">Children's ages</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {Array.from({ length: draft.children }).map((_, index) => (
                      <input
                        key={index}
                        className={`${inputClass} w-20`}
                        type="number"
                        min="0"
                        max="17"
                        value={draft.childrenAges[index] ?? 0}
                        aria-label={`Child ${index + 1} age`}
                        onChange={(event) => {
                          const ages = Array.from({ length: draft.children }, (__, ageIndex) => draft.childrenAges[ageIndex] ?? 0);
                          ages[index] = Math.min(17, Math.max(0, Number(event.target.value) || 0));
                          change({ childrenAges: ages });
                        }}
                      />
                    ))}
                    {draft.children === 0 ? <p className="py-2 text-xs text-muted-foreground">No children on this trip.</p> : null}
                  </div>
                </div>
              </div>
              <div className="mt-4 max-w-md">
                <Toggle checked={draft.autoDates} onChange={toggleAutoDates} label="Dates follow the itinerary order" hint="Shift the dates and every day moves with them. Turn this off to set each day manually." />
              </div>
            </Section>

            <Section title="Character" note="Country, regions, style and working currency.">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="Country">
                  <input className={inputClass} value={draft.country} onChange={(event) => change({ country: event.target.value })} />
                </Field>
                <Field label="Travel style">
                  <select className={selectClass} value={draft.travelStyle} onChange={(event) => change({ travelStyle: event.target.value as Itinerary["travelStyle"] })}>
                    {TRAVEL_STYLES.map((style) => <option key={style} value={style}>{labelize(style)}</option>)}
                  </select>
                </Field>
                <Field label="Language">
                  <select className={selectClass} value={draft.language} onChange={(event) => change({ language: event.target.value })}>
                    {LANGUAGES.map((language) => <option key={language} value={language}>{language}</option>)}
                  </select>
                </Field>
                <Field label="Currency">
                  <select className={selectClass} value={draft.currency} onChange={(event) => change({ currency: event.target.value })}>
                    {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <TagEditor label="Regions" values={draft.regions} onChange={(values) => change({ regions: values })} placeholder="Serengeti, Ngorongoro" />
                </div>
                <Field label="Rooms">
                  <input className={inputClass} type="number" min="1" max="60" value={draft.rooms} onChange={(event) => change({ rooms: Math.max(1, Number(event.target.value) || 1) })} />
                </Field>
                <Field label="Single rooms">
                  <input className={inputClass} type="number" min="0" max="60" value={draft.singleRooms} onChange={(event) => change({ singleRooms: Math.max(0, Number(event.target.value) || 0) })} />
                </Field>
                <Field label="Vehicles">
                  <input className={inputClass} type="number" min="0" max="30" value={draft.vehicles} onChange={(event) => change({ vehicles: Math.max(0, Number(event.target.value) || 0) })} />
                </Field>
                <div className="sm:col-span-3">
                  <Toggle
                    checked={draft.requiresTravelerInfo}
                    onChange={(value) => change({ requiresTravelerInfo: value })}
                    label="Ask for traveller details before acceptance"
                    hint="Names, passport details and dietary needs are collected on the proposal page."
                  />
                </div>
              </div>
            </Section>

            <Section title="Opening and highlights" note="The editorial introduction and the short list the client remembers.">
              <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="space-y-4">
                  <Field label="Opening photograph" hint="Use a photograph you own or have permission to publish. A relative path such as /photos/james-north-ridge.jpg also works.">
                    <input className={inputClass} value={draft.heroImage} onChange={(event) => change({ heroImage: event.target.value })} placeholder="/photos/james-north-ridge.jpg" />
                  </Field>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PHOTOS.map((photo) => (
                      <button
                        key={photo}
                        type="button"
                        onClick={() => change({ heroImage: photo })}
                        className={`border ${draft.heroImage === photo ? "border-forest" : "border-border"} overflow-hidden`}
                        aria-label={`Use ${photo}`}
                      >
                        <img src={photo} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                  <Field label="Introduction">
                    <textarea className={textareaClass} rows={5} value={draft.introduction} onChange={(event) => change({ introduction: event.target.value })} placeholder="Set the scene: the landscape, the pace, the feeling of this journey." />
                  </Field>
                  <Field label="Internal notes" hint="Never part of the client proposal.">
                    <textarea className={textareaClass} rows={3} value={draft.internalNotes} onChange={(event) => change({ internalNotes: event.target.value })} placeholder="Brief the team. Suppliers, contingency, preferences." />
                  </Field>
                </div>
                <div>
                  {draft.heroImage ? (
                    <div className="border border-border">
                      <img src={draft.heroImage} alt="" className="aspect-[4/3] w-full object-cover" />
                      <div className="px-3 py-2 text-xs text-muted-foreground">Proposal hero preview</div>
                    </div>
                  ) : (
                    <div className="grid aspect-[4/3] place-items-center border border-dashed border-border text-xs text-muted-foreground">No opening photograph chosen</div>
                  )}
                  <div className="mt-4">
                    <TagEditor label="Highlights" values={draft.highlights} onChange={(values) => change({ highlights: values })} placeholder="Dawn over the crater rim" max={12} />
                  </div>
                </div>
              </div>
            </Section>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <Section
              title="The days"
              note="Build each day without assuming an overnight stay or a drive. Not every day needs accommodation or transport."
              action={(
                <div className="flex flex-wrap gap-2">
                  <Link to="/operator/library" className={btnOutlineLight}><Library className="size-4" /> Library</Link>
                  <button type="button" className={btnForest} onClick={addDay}><Plus className="size-4" /> Add day</button>
                </div>
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{daysCount} {daysCount === 1 ? "day" : "days"} · {dateRange(draft.startDate, draft.endDate)}</span>
                <span>{localWarnings.filter((warning) => warning.code === "day_title" || warning.code === "route_gap").length} day notes to review</span>
              </div>
              <div className="mt-4 space-y-3">
                {draft.days.map((day, index) => (
                  <DayCard
                    key={day.id}
                    day={day}
                    index={index}
                    count={draft.days.length}
                    autoDates={draft.autoDates}
                    library={library}
                    readOnly={!canWrite}
                    onChange={(next) => changeDays(draft.days.map((item, itemIndex) => (itemIndex === index ? next : item)))}
                    onMove={(direction) => moveDay(index, direction)}
                    onDuplicate={() => duplicateDay(index)}
                    onDelete={() => deleteDay(index)}
                    onCopyFrom={() => void openCopy(index)}
                  />
                ))}
              </div>
              {library.length === 0 ? (
                <div className="mt-4">
                  <Notice tone="info">
                    Your library is empty. <Link to="/operator/library" className="underline">Add verified accommodation, vehicles and guides</Link> so days can be filled without retyping.
                  </Notice>
                </div>
              ) : null}
            </Section>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <Section title="Route and flow" note="Distances and drive times are entered by your team. Nothing is estimated automatically." action={<button type="button" className={btnOutlineLight} onClick={() => setStep(1)}>Edit days</button>}>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="border border-border p-3"><p className="label-caps text-muted-foreground">Total driving</p><p className="font-display mt-1 text-2xl tabular-nums">{totalDistance % 1 === 0 ? totalDistance : totalDistance.toFixed(1)} km</p></div>
                <div className="border border-border p-3"><p className="label-caps text-muted-foreground">Recorded time</p><p className="font-display mt-1 text-2xl tabular-nums">{Math.floor(totalMinutes / 60)}h {totalMinutes % 60}m</p></div>
                <div className="border border-border p-3"><p className="label-caps text-muted-foreground">Route notes</p><p className="font-display mt-1 text-2xl tabular-nums">{routeWarnings.length}</p></div>
              </div>

              <div className="mt-4 overflow-x-auto border border-border">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/30">
                      {["Day", "Date", "Leg", "Vehicle", "Guide", "Distance", "Driving", ""].map((head) => <th key={head} className="label-caps px-3 py-2 text-muted-foreground">{head}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {routeDays.map((item) => (
                      <tr key={item.day.id} className={item.warnings.length ? "bg-amber-50/60" : ""}>
                        <td className="px-3 py-2.5 font-mono text-xs">{String(item.index + 1).padStart(2, "0")}</td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.day.date ? shortDate(item.day.date) : "—"}</td>
                        <td className="px-3 py-2.5">{item.day.from || item.day.destination || "—"}{item.day.to ? ` → ${item.day.to}` : ""}{item.day.route ? <span className="block text-xs text-muted-foreground">{item.day.route}</span> : null}</td>
                        <td className="px-3 py-2.5 text-xs">{item.day.transport.vehicle || "—"}</td>
                        <td className="px-3 py-2.5 text-xs">{item.day.transport.guide || "—"}</td>
                        <td className="px-3 py-2.5 tabular-nums text-xs">{item.distance ? `${item.distance} km` : "—"}</td>
                        <td className="px-3 py-2.5 tabular-nums text-xs">{item.minutes ? `${Math.floor(item.minutes / 60)}h ${item.minutes % 60}m` : "—"}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button type="button" className={btnGhost} onClick={() => { setRouteLeg(item.index); }}>Focus</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {routeWarnings.length ? (
                <div className="mt-3">
                  <Notice tone="warning">
                    <ul className="list-inside list-disc space-y-1">{routeWarnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>
                  </Notice>
                </div>
              ) : null}

              <div className="mt-4 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="border border-border p-3">
                  <p className="label-caps text-muted-foreground">Map</p>
                  {mapsKey && activeLeg && (activeLeg.day.from || activeLeg.day.destination) ? (
                    <>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <select className={`${selectClass} w-auto`} value={routeLeg} onChange={(event) => setRouteLeg(Number(event.target.value))}>
                          {routeDays.map((item) => <option key={item.day.id} value={item.index}>Day {item.index + 1}{item.day.from ? ` · ${item.day.from}` : ""}</option>)}
                        </select>
                      </div>
                      <iframe
                        title="Route map"
                        className="mt-2 aspect-[4/3] w-full border border-border"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        src={`https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(mapsKey)}&origin=${encodeURIComponent(activeLeg.day.from || activeLeg.day.destination)}&destination=${encodeURIComponent(activeLeg.day.to || activeLeg.day.destination)}&mode=driving`}
                      />
                      <p className="mt-1.5 text-[0.68rem] leading-relaxed text-muted-foreground">The map is a visual reference. Confirm road conditions and timings locally before issuing.</p>
                    </>
                  ) : (
                    <div className="mt-2 border border-dashed border-border p-4 text-sm leading-relaxed text-muted-foreground">
                      <Map className="size-5 text-gold-ink" strokeWidth={1.4} />
                      <p className="mt-2 font-semibold text-foreground">Map service not connected</p>
                      <p className="mt-1">Distances and drive times stay editable, appear on the itinerary, and are carried into the PDF. No route time is invented.</p>
                    </div>
                  )}
                </div>
                <div className="border border-border p-3">
                  <p className="label-caps text-muted-foreground">Consistency</p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {routeWarnings.length === 0 ? (
                      <li className="flex items-start gap-2"><Check className="mt-0.5 size-4 text-forest" /> Every recorded leg fits the day before and after.</li>
                    ) : routeWarnings.map((warning, index) => (
                      <li key={index} className="flex items-start gap-2"><CircleAlert className="mt-0.5 size-4 text-amber-700" /> {warning.message}</li>
                    ))}
                    <li className="flex items-start gap-2"><Route className="mt-0.5 size-4 text-muted-foreground" /> Rest days may have no vehicle or property. That is allowed.</li>
                  </ul>
                </div>
              </div>
            </Section>
          </div>
        ) : null}

        {step === 3 ? (
          <PricingPanel
            quote={quote}
            currency={draft.currency}
            costs={draft.costs}
            pricing={draft.pricing}
            days={draft.days}
            library={library}
            readOnly={!canWrite}
            onCostsChange={(costs) => change({ costs })}
            onPricingChange={(pricing) => change({ pricing })}
          />
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <Section title="Inclusions and exclusions" note="Day-level items can be added in the day editor. These apply to the whole journey.">
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-4">
                  <TagEditor label="Included in the price" values={draft.inclusions.included} onChange={(values) => change({ inclusions: { ...draft.inclusions, included: values } })} placeholder="Park fees" max={80} />
                  <TagEditor label="Not included" values={draft.inclusions.excluded} onChange={(values) => change({ inclusions: { ...draft.inclusions, excluded: values } })} placeholder="International flights" max={80} />
                </div>
                <div className="grid gap-3">
                  <Field label="Accommodation summary">
                    <textarea className={textareaClass} rows={3} value={draft.inclusions.accommodation} onChange={(event) => change({ inclusions: { ...draft.inclusions, accommodation: event.target.value } })} />
                  </Field>
                  <Field label="Transport summary">
                    <textarea className={textareaClass} rows={3} value={draft.inclusions.transport} onChange={(event) => change({ inclusions: { ...draft.inclusions, transport: event.target.value } })} />
                  </Field>
                  <Field label="Park fees summary">
                    <textarea className={textareaClass} rows={3} value={draft.inclusions.parkFees} onChange={(event) => change({ inclusions: { ...draft.inclusions, parkFees: event.target.value } })} />
                  </Field>
                  <Field label="Activities summary">
                    <textarea className={textareaClass} rows={3} value={draft.inclusions.activities} onChange={(event) => change({ inclusions: { ...draft.inclusions, activities: event.target.value } })} />
                  </Field>
                </div>
              </div>
            </Section>

            <Section title="Optional experiences" note="Descriptive extras shown with the journey. Record any supplier cost separately in pricing.">
              <div className="space-y-3">
                {draft.optionalActivities.map((activity, index) => (
                  <div key={activity.id} className="grid gap-3 border border-border p-3 sm:grid-cols-[1fr_1.4fr_130px_auto]">
                    <Field label="Experience">
                      <input className={inputClass} value={activity.title} onChange={(event) => change({ optionalActivities: draft.optionalActivities.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item) })} placeholder="Hot-air balloon" />
                    </Field>
                    <Field label="Description">
                      <input className={inputClass} value={activity.description} onChange={(event) => change({ optionalActivities: draft.optionalActivities.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item) })} />
                    </Field>
                    <Field label={`Price (${draft.currency})`}>
                      <input className={inputClass} type="number" min="0" step="0.01" value={activity.price} onChange={(event) => change({ optionalActivities: draft.optionalActivities.map((item, itemIndex) => itemIndex === index ? { ...item, price: Number(event.target.value) } : item) })} />
                    </Field>
                    <div className="flex items-end">
                      <button type="button" className={btnGhost} onClick={() => change({ optionalActivities: draft.optionalActivities.filter((_, itemIndex) => itemIndex !== index) })} aria-label="Remove optional experience"><Trash2 className="size-3.5" /></button>
                    </div>
                  </div>
                ))}
                <button type="button" className={btnOutlineLight} onClick={() => change({ optionalActivities: [...draft.optionalActivities, { id: crypto.randomUUID(), title: "", description: "", price: 0 }] })}>
                  <Plus className="size-4" /> Add optional experience
                </button>
              </div>
            </Section>

            <Section title="Policies and conditions" note="Nothing is pre-written. Enter your own reviewed terms; blank sections are omitted from the proposal.">
              <div className="grid gap-4 lg:grid-cols-2">
                {([
                  ["bookingConditions", "Booking conditions"],
                  ["paymentSchedule", "Payment schedule"],
                  ["cancellationPolicy", "Cancellation policy"],
                  ["childPolicy", "Child policy"],
                  ["luggageGuidance", "Luggage guidance"],
                  ["clothingGuidance", "Clothing guidance"],
                  ["healthPreparation", "Health preparation"],
                  ["importantNotes", "Important notes"],
                  ["emergencyContact", "Emergency contact"],
                ] as Array<[keyof Itinerary["policies"], string]>).map(([key, label]) => (
                  <Field key={key} label={label} className={key === "emergencyContact" ? "lg:col-span-2" : undefined}>
                    <textarea
                      className={textareaClass}
                      rows={3}
                      value={draft.policies[key]}
                      onChange={(event) => change({ policies: { ...draft.policies, [key]: event.target.value } })}
                    />
                  </Field>
                ))}
              </div>
            </Section>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <Section title="Review and send" note="Check the journey, the money, and the terms before issuing a version.">
              <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
                <div>
                  <p className="label-caps text-muted-foreground">Ready to issue</p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {[
                      ["Client name and contact", Boolean(draft.clientName && (draft.clientEmail || draft.clientPhone))],
                      ["Travel dates", Boolean(draft.startDate && draft.endDate && draft.endDate >= draft.startDate)],
                      ["Every day titled", draft.days.length > 0 && draft.days.every((day) => Boolean(day.title.trim()))],
                      ["At least one cost item", draft.costs.length > 0],
                      ["Client price above zero", quote.clientTotal > 0],
                    ].map(([label, done]) => (
                      <li key={String(label)} className="flex items-center gap-2">
                        {done ? <Check className="size-4 text-forest" /> : <CircleAlert className="size-4 text-amber-700" />}
                        <span className={done ? "text-foreground" : "text-muted-foreground"}>{label}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {canIssue ? <button type="button" className={btnForest} onClick={() => void startIssue()} disabled={saving}><Send className="size-4" /> Issue a version</button> : <p className="text-sm text-muted-foreground">Issuing is limited to agents, managers and the owner.</p>}
                    <button type="button" className={btnOutlineLight} onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : dirty ? "Save changes" : "Saved"}</button>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    Issuing freezes a snapshot of the current journey and price. Later edits do not change an issued version; issue a new one when the client asks for changes.
                  </p>
                </div>
                <div className="border border-border bg-secondary/20 p-4">
                  <p className="label-caps text-muted-foreground">What the client will see</p>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Total</dt><dd className="tabular-nums">{money(quote.clientTotal, draft.currency)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Per traveller</dt><dd className="tabular-nums">{money(quote.sellingPerTraveler, draft.currency)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Deposit</dt><dd className="tabular-nums">{money(quote.depositAmount, draft.currency)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Balance</dt><dd className="tabular-nums">{money(quote.balanceDue, draft.currency)}</dd></div>
                  </dl>
                  <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">Supplier costs, margins, internal notes and override reasons are never published.</p>
                  {draft.requiresTravelerInfo ? <p className="mt-2 text-xs text-forest">Traveller details will be requested before the client can accept.</p> : null}
                </div>
              </div>
            </Section>

            {issuedLink ? (
              <Section title="Private proposal link" note="This is shown once. Copy it now and send it to the client.">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input className={inputClass} readOnly value={`${window.location.origin}${issuedLink.url}`} onFocus={(event) => event.target.select()} />
                  <button type="button" className={btnForest} onClick={() => void copy(`${window.location.origin}${issuedLink.url}`, "Proposal link")}><Copy className="size-4" /> Copy</button>
                  <button type="button" className={btnOutlineLight} onClick={() => window.open(issuedLink.url, "_blank", "noopener")}><ExternalLink className="size-4" /> Open</button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Link hint {issuedLink.hint} · expires {shortDate(issuedLink.expiresAt)}. The full token is not stored and cannot be shown again. Reissue a link if it is lost.</p>
              </Section>
            ) : null}

            {combinedWarnings.length ? (
              <Section title="Before you send" note="Warnings do not block issuing, but check them deliberately.">
                <ul className="space-y-1.5 text-sm">
                  {combinedWarnings.map((warning, index) => (
                    <li key={`${warning.code}-${index}`} className="flex items-start gap-2"><CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" /> {warning.message}</li>
                  ))}
                </ul>
              </Section>
            ) : null}

            <Section title="Versions and links" note="Every issued snapshot is kept. Only one link per version can be active.">
              {detail.versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No versions have been issued yet.</p>
              ) : (
                <div className="space-y-3">
                  {detail.versions.map((version) => {
                    const links = detail.links.filter((link) => link.versionId === version.id);
                    return (
                      <div key={version.id} className="border border-border">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/25 px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-lg">Version {version.version}</span>
                            <StatusPill status={version.status} />
                            <span className="text-xs text-muted-foreground">Issued {timeAgo(version.createdAt)} · valid until {shortDate(version.validUntil)}</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <button type="button" className={btnGhost} disabled={previewBusy === version.id} onClick={() => void openSnapshot(version.id)}>{previewBusy === version.id ? "Opening…" : "Preview snapshot"}</button>
                            {canIssue ? <button type="button" className={btnGhost} onClick={() => void reissueLink(version.id, version.version)}><Link2 className="size-3.5" /> New link</button> : null}
                          </div>
                        </div>
                        <div className="grid gap-2 px-3 py-2 text-xs sm:grid-cols-4">
                          <div><span className="text-muted-foreground">Total</span><p className="font-semibold tabular-nums">{money(version.totals.total, version.totals.currency)}</p></div>
                          <div><span className="text-muted-foreground">Per person</span><p className="font-semibold tabular-nums">{money(version.totals.perPerson, version.totals.currency)}</p></div>
                          <div><span className="text-muted-foreground">Deposit</span><p className="font-semibold tabular-nums">{money(version.totals.deposit, version.totals.currency)}</p></div>
                          <div><span className="text-muted-foreground">Balance</span><p className="font-semibold tabular-nums">{money(version.totals.balance, version.totals.currency)}</p></div>
                        </div>
                        {links.length ? (
                          <ul className="divide-y divide-border border-t border-border">
                            {links.map((link) => (
                              <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                                <span className="text-muted-foreground">
                                  Link {link.tokenHint}… · {link.status} · {link.viewCount} {link.viewCount === 1 ? "open" : "opens"}{link.lastViewedAt ? ` · last ${timeAgo(link.lastViewedAt)}` : ""} · expires {shortDate(link.expiresAt)}
                                </span>
                                {canIssue && link.status === "active" ? (
                                  <button type="button" className={btnGhost} onClick={() => void revoke(link)}>Revoke</button>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Section>

            {acceptance ? (
              <Notice tone="success">
                Version {acceptance.version} was accepted{acceptance.acceptedAt ? ` on ${shortDate(acceptance.acceptedAt)}` : ""}{acceptance.acceptedBy ? ` by ${acceptance.acceptedBy}` : ""}.
                {booking ? " The booking is open in the bookings desk." : " No booking was created."}
              </Notice>
            ) : null}

            {booking ? (
              <Section title="Booking" note="Created from the accepted version.">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusPill status={booking.status} />
                    <span className="font-mono text-xs text-muted-foreground">{booking.reference}</span>
                    <span>{booking.paymentStatus.replace(/_/g, " ")} · paid {money(booking.paidTotal, booking.currency)} of {money(booking.total, booking.currency)}</span>
                  </div>
                  <Link to={`/operator/bookings?open=${booking.id}`} className={btnOutlineLight}>Open booking <ArrowRight className="size-4" /></Link>
                </div>
              </Section>
            ) : null}

            <Section title="Documents" note="Generated from the current saved figures. The client PDFs never include internal costs.">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {([
                  ["itinerary_detailed", "Detailed itinerary", "Day-by-day narrative and travel details"],
                  ["itinerary_compact", "Compact itinerary", "A short version for a quick read"],
                  ["quotation", "Quotation", "Client-safe price and payment summary"],
                  ["payment_schedule", "Payment schedule", "Deposit and balance dates"],
                  ["booking_confirmation", "Booking confirmation", "Enabled once a booking exists"],
                ] as Array<[DocumentKind, string, string]>).map(([kind, label, description]) => {
                  const disabled = kind === "booking_confirmation" && !booking;
                  return (
                    <button
                      key={kind}
                      type="button"
                      className={`border p-4 text-left transition-colors ${disabled ? "cursor-not-allowed border-border bg-secondary/20 opacity-60" : "border-border bg-white hover:border-forest"}`}
                      disabled={disabled || !canWrite}
                      onClick={() => void exportDocument(kind, kind === "itinerary_compact" ? "compact" : "detailed")}
                    >
                      <FileDown className="size-5 text-gold-ink" strokeWidth={1.4} />
                      <span className="mt-2 block text-sm font-semibold">{label}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{description}</span>
                    </button>
                  );
                })}
              </div>
              {dirty ? <p className="mt-3 text-xs text-amber-800">Save your latest changes before downloading so the PDF matches the desk.</p> : null}
            </Section>

            <Section title="Housekeeping" note="Copies are independent. Archiving keeps issued links intact.">
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnOutlineLight} onClick={() => void openTemplate()}><Sparkles className="size-4" /> Save as template</button>
                <button type="button" className={btnOutlineLight} onClick={() => void duplicate()}><Copy className="size-4" /> Duplicate trip</button>
                {detail.events.length ? null : null}
                {canDelete ? <button type="button" className={btnGhost} onClick={() => void archive()}><Trash2 className="size-3.5" /> Archive</button> : null}
              </div>
            </Section>

            {detail.events.length ? (
              <Section title="Client activity" note="Views, comments, change requests and decisions on this itinerary.">
                <ul className="divide-y divide-border">
                  {detail.events.slice(0, 20).map((event) => (
                    <li key={event.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold">{event.type === "change_requested" ? "Change requested" : labelize(event.type)} <span className="font-normal text-muted-foreground">· {event.actorName || "Client"}</span></p>
                        {event.message ? <p className="mt-0.5 text-xs text-muted-foreground">{event.message}</p> : null}
                      </div>
                      <span className="text-xs text-muted-foreground">{timeAgo(event.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <button type="button" className={btnOutlineLight} disabled={step === 0} onClick={() => setStep((current) => Math.max(0, current - 1))}><ArrowLeft className="size-4" /> Previous</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => void save()} disabled={saving || !canWrite}><Save className="size-4" /> {saving ? "Saving…" : "Save"}</button>
          <button type="button" className={btnForest} disabled={step === STEPS.length - 1} onClick={() => setStep((current) => Math.min(STEPS.length - 1, current + 1))}>Next <ArrowRight className="size-4" /></button>
        </div>
      </div>

      <Modal open={issueModal} onClose={() => setIssueModal(false)} title="Issue a proposal version">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            The current journey and price are copied into an immutable version. A private link is created and shown once.
          </p>
          <Field label="Link validity (days)">
            <input className={inputClass} type="number" min="1" max="365" value={validDays} onChange={(event) => setValidDays(Math.min(365, Math.max(1, Number(event.target.value) || 14)))} />
          </Field>
          <Field label="Operator message" hint="Internal note stored with this version. It is not published.">
            <textarea className={textareaClass} rows={3} value={issueMessage} onChange={(event) => setIssueMessage(event.target.value)} />
          </Field>
          <div className="border border-border bg-secondary/25 p-3 text-sm">
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Client total</span><span className="tabular-nums">{money(quote.clientTotal, draft.currency)}</span></div>
            <div className="mt-1 flex justify-between gap-3"><span className="text-muted-foreground">Deposit</span><span className="tabular-nums">{money(quote.depositAmount, draft.currency)}</span></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnOutlineLight} onClick={() => setIssueModal(false)}>Cancel</button>
            <button type="button" className={btnForest} onClick={() => void confirmIssue()} disabled={issueBusy}><Send className="size-4" /> {issueBusy ? "Issuing…" : "Issue and create link"}</button>
          </div>
        </div>
      </Modal>

      <Modal open={templateOpen} onClose={() => setTemplateOpen(false)} title="Save as template">
        <div className="space-y-4">
          <Field label="Template name">
            <input className={inputClass} value={templateName} onChange={(event) => setTemplateName(event.target.value)} />
          </Field>
          <Field label="Description">
            <textarea className={textareaClass} rows={3} value={templateDescription} onChange={(event) => setTemplateDescription(event.target.value)} />
          </Field>
          <Field label="Visibility" hint="Marketplace templates can be copied by other operators on this marketplace. Client names and internal notes are not included.">
            <select className={selectClass} value={templateVisibility} onChange={(event) => setTemplateVisibility(event.target.value)}>
              <option value="private">Private to this workspace</option>
              <option value="marketplace">Marketplace listing</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnOutlineLight} onClick={() => setTemplateOpen(false)}>Cancel</button>
            <button type="button" className={btnForest} onClick={() => void createTemplate()} disabled={templateBusy}>{templateBusy ? "Saving…" : "Save template"}</button>
          </div>
        </div>
      </Modal>

      <Modal open={copyOpen} onClose={() => { setCopyOpen(false); setCopySource(null); }} title="Copy a day from another itinerary" wide>
        {copyBusy ? <Spinner label="Loading itineraries" /> : copySource ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{copySource.itinerary.reference} · {copySource.itinerary.title}</p>
              <button type="button" className={btnGhost} onClick={() => setCopySource(null)}>Choose another trip</button>
            </div>
            <p className="text-xs text-muted-foreground">The day is inserted after day {(copyTarget ?? 0) + 1}. The trip extends by one day. Dates follow the trip order; cost items are not copied.</p>
            <ul className="max-h-[55vh] divide-y divide-border overflow-y-auto border border-border">
              {copySource.itinerary.days.map((day, index) => (
                <li key={day.id}>
                  <button type="button" className="flex w-full items-start justify-between gap-3 px-3 py-3 text-left hover:bg-secondary/40" onClick={() => applyCopyDay(day)}>
                    <span>
                      <span className="label-caps text-muted-foreground">Day {index + 1}</span>
                      <span className="mt-0.5 block text-sm font-semibold">{day.title || "Untitled day"}</span>
                      <span className="block text-xs text-muted-foreground">{[day.destination, day.accommodation.name].filter(Boolean).join(" · ")}</span>
                    </span>
                    <Plus className="mt-1 size-4 text-forest" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div>
            {copyList.length === 0 ? <p className="text-sm text-muted-foreground">There are no other itineraries to copy from yet.</p> : (
              <ul className="max-h-[55vh] divide-y divide-border overflow-y-auto border border-border">
                {copyList.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-secondary/40" onClick={() => void chooseCopySource(item.id)}>
                      <span>
                        <span className="block text-sm font-semibold">{item.title}</span>
                        <span className="text-xs text-muted-foreground">{item.reference}{item.clientName ? ` · ${item.clientName}` : ""}</span>
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview ? `Version ${preview.version} snapshot` : "Snapshot"} wide>
        {preview ? (
          <div className="max-h-[75vh] overflow-y-auto bg-ivory">
            <ProposalDocument snapshot={preview.snapshot} mode="preview" />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
