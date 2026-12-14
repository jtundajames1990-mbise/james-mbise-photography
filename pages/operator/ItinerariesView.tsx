import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Copy, Filter, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import {
  archiveItinerary,
  createItinerary,
  duplicateItinerary,
  loadClients,
  loadItineraries,
} from "@/lib/operator-client";
import type { Client, ItinerarySummary, Session } from "@/lib/operator-types";
import {
  Field,
  Modal,
  Notice,
  StatusPill,
  btnForest,
  btnGhost,
  btnOutlineLight,
  EmptyState,
  Spinner,
  inputClass,
  selectClass,
} from "@/components/operator/ui";
import { dateRange, money, timeAgo } from "@/lib/operator-format";
import { ITINERARY_STATUSES } from "@/lib/operator-engine";

function todayPlus(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function ItinerariesView({ session }: { session: Session }) {
  const { navigate, search } = useRouter();
  const params = new URLSearchParams(search);
  const initialStatus = params.get("status") || "";
  const canWrite = session.permissions?.write === true;

  const [rows, setRows] = useState<ItinerarySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    status: initialStatus,
    destination: "",
    from: "",
    to: "",
    min: "",
    max: "",
    sort: "updated_desc",
  });
  const [showFilters, setShowFilters] = useState(Boolean(initialStatus));
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [draft, setDraft] = useState({
    title: "New safari",
    clientId: "",
    startDate: todayPlus(30),
    endDate: todayPlus(33),
    adults: 2,
    children: 0,
    currency: session.operator?.settings.currency || "USD",
  });

  const load = async (nextPage = page) => {
    setLoading(true);
    setError("");
    try {
      const data = await loadItineraries({ ...filters, page: nextPage, limit: 12 });
      setRows(data.itineraries || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(data.page || 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Itineraries could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    void loadClients().then((data) => setClients(data.clients || [])).catch(() => setClients([]));
  }, [createOpen]);

  const statusCounts = useMemo(() => {
    return rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = (acc[row.status] || 0) + 1;
      return acc;
    }, {});
  }, [rows]);

  const create = async () => {
    setCreating(true);
    setError("");
    try {
      const client = clients.find((item) => item.id === draft.clientId);
      const result = await createItinerary({
        title: draft.title || "New safari",
        clientId: draft.clientId || undefined,
        clientName: client?.name || "",
        clientEmail: client?.email || "",
        clientPhone: client?.phone || "",
        startDate: draft.startDate,
        endDate: draft.endDate,
        adults: draft.adults,
        children: draft.children,
        currency: draft.currency,
      });
      navigate(`/operator/itineraries/${result.itinerary.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be created.");
    } finally {
      setCreating(false);
    }
  };

  const duplicate = async (id: string) => {
    setNotice("");
    try {
      const result = await duplicateItinerary(id);
      setNotice(`Created ${result.itinerary.reference}.`);
      navigate(`/operator/itineraries/${result.itinerary.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be duplicated.");
    }
  };

  const archive = async (row: ItinerarySummary) => {
    if (!window.confirm(`Archive ${row.reference} — ${row.title}? Existing proposal links are not deleted.`)) return;
    try {
      await archiveItinerary(row.id);
      setNotice(`${row.reference} archived.`);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The itinerary could not be archived.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Itineraries</p>
          <h1 className="font-display type-page mt-2">The trip list.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Search by reference, client or destination. Drafts stay private until
            you issue a proposal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => setShowFilters((open) => !open)}>
            <Filter className="size-4" /> Filters
          </button>
          {canWrite ? (
            <button type="button" className={btnForest} onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" /> New itinerary
            </button>
          ) : null}
        </div>
      </div>

      <form
        className="border border-border bg-white p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void load(1);
        }}
      >
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              className={`${inputClass} pl-9`}
              placeholder="Search title, reference, client, destination"
              value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            />
          </label>
          <select className={`${selectClass} w-auto min-w-[150px]`} value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            {ITINERARY_STATUSES.map((status) => <option key={status} value={status}>{status.replace(/_/g, " ")}</option>)}
          </select>
          <select className={`${selectClass} w-auto min-w-[160px]`} value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}>
            <option value="updated_desc">Recently edited</option>
            <option value="start_asc">Travel date, soonest</option>
            <option value="start_desc">Travel date, latest</option>
            <option value="value_desc">Highest value</option>
            <option value="value_asc">Lowest value</option>
            <option value="client_asc">Client name</option>
          </select>
          <button type="submit" className={btnOutlineLight}>Apply</button>
        </div>
        {showFilters ? (
          <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Destination">
              <input className={inputClass} value={filters.destination} onChange={(event) => setFilters({ ...filters, destination: event.target.value })} placeholder="Tarangire" />
            </Field>
            <Field label="Travelling from">
              <input className={inputClass} type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
            </Field>
            <Field label="Travelling to">
              <input className={inputClass} type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
            </Field>
            <Field label="Min value">
              <input className={inputClass} type="number" min="0" value={filters.min} onChange={(event) => setFilters({ ...filters, min: event.target.value })} />
            </Field>
            <Field label="Max value">
              <input className={inputClass} type="number" min="0" value={filters.max} onChange={(event) => setFilters({ ...filters, max: event.target.value })} />
            </Field>
          </div>
        ) : null}
      </form>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="label-caps">{total} {total === 1 ? "itinerary" : "itineraries"}</span>
        {Object.entries(statusCounts).map(([status, count]) => (
          <span key={status} className="inline-flex items-center gap-1.5"><StatusPill status={status} /> {count}</span>
        ))}
      </div>

      {loading ? (
        <Spinner label="Loading itineraries" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={filters.q || filters.status ? "No trips match those filters" : "The first trip starts here"}
          body="Create a draft, add the days and costs, then issue a client-safe proposal when it is ready."
          action={canWrite ? <button type="button" className={btnForest} onClick={() => setCreateOpen(true)}><Plus className="size-4" /> New itinerary</button> : undefined}
        />
      ) : (
        <>
          <div className="overflow-x-auto border border-border bg-white">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {["Reference", "Trip", "Client", "Travel dates", "Days", "Value", "Status", "Edited", ""].map((head) => (
                    <th key={head} className="label-caps px-4 py-3 text-muted-foreground">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-secondary/35">
                    <td className="px-4 py-4 font-mono text-xs text-muted-foreground">{row.reference}</td>
                    <td className="px-4 py-4">
                      <Link to={`/operator/itineraries/${row.id}`} className="font-semibold text-foreground hover:text-forest">
                        {row.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {row.destinations.slice(0, 3).join(" · ") || row.travelStyle}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <p>{row.clientName || "—"}</p>
                      <p className="text-xs text-muted-foreground">{row.clientEmail || ""}</p>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">{dateRange(row.startDate, row.endDate)}</td>
                    <td className="px-4 py-4 tabular-nums">{row.daysCount}</td>
                    <td className="px-4 py-4 tabular-nums">{money(row.clientTotal, row.currency)}</td>
                    <td className="px-4 py-4"><StatusPill status={row.status} /></td>
                    <td className="px-4 py-4 text-xs text-muted-foreground">{timeAgo(row.updatedAt)}</td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-1">
                        <Link to={`/operator/itineraries/${row.id}`} className={btnGhost}>Open <ArrowRight className="size-3.5" /></Link>
                        {canWrite ? (
                          <>
                            <button type="button" className={btnGhost} onClick={() => void duplicate(row.id)} aria-label={`Duplicate ${row.reference}`}>
                              <Copy className="size-3.5" />
                            </button>
                            {session.permissions?.delete ? (
                              <button type="button" className={btnGhost} onClick={() => void archive(row)} aria-label={`Archive ${row.reference}`}>
                                <Trash2 className="size-3.5" />
                              </button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 ? (
            <div className="flex items-center justify-between border border-border bg-white px-4 py-3">
              <p className="text-xs text-muted-foreground">Page {page} of {pages}</p>
              <div className="flex gap-2">
                <button type="button" className={btnOutlineLight} disabled={page <= 1} onClick={() => void load(page - 1)}>Previous</button>
                <button type="button" className={btnOutlineLight} disabled={page >= pages} onClick={() => void load(page + 1)}>Next</button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create an itinerary">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Trip title" className="sm:col-span-2">
            <input className={inputClass} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Tarangire and the crater" />
          </Field>
          <Field label="Client" className="sm:col-span-2" hint={clients.length === 0 ? "No clients saved yet — you can add the name later." : undefined}>
            <select className={inputClass} value={draft.clientId} onChange={(event) => setDraft({ ...draft, clientId: event.target.value })}>
              <option value="">No client yet</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}{client.email ? ` — ${client.email}` : ""}</option>)}
            </select>
          </Field>
          <Field label="Arrival">
            <input className={inputClass} type="date" value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} />
          </Field>
          <Field label="Departure">
            <input className={inputClass} type="date" min={draft.startDate} value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} />
          </Field>
          <Field label="Adults">
            <input className={inputClass} type="number" min="1" max="60" value={draft.adults} onChange={(event) => setDraft({ ...draft, adults: Number(event.target.value) })} />
          </Field>
          <Field label="Children">
            <input className={inputClass} type="number" min="0" max="30" value={draft.children} onChange={(event) => setDraft({ ...draft, children: Number(event.target.value) })} />
          </Field>
        </div>
        {error ? <div className="mt-4"><Notice tone="error">{error}</Notice></div> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => setCreateOpen(false)}>Cancel</button>
          <button type="button" className={btnForest} onClick={() => void create()} disabled={creating}>
            <Plus className="size-4" /> {creating ? "Creating…" : "Create draft"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
