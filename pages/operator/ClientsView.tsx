import { useEffect, useState } from "react";
import { Mail, Pencil, Phone, Plus, RefreshCw, Search, UserRound, Users } from "lucide-react";
import { ApiError } from "@/lib/api";
import { createClient, loadClients, updateClient } from "@/lib/operator-client";
import type { Client, Session } from "@/lib/operator-types";
import {
  EmptyState,
  Field,
  Modal,
  Notice,
  Spinner,
  btnForest,
  btnGhost,
  btnOutlineLight,
  inputClass,
  textareaClass,
} from "@/components/operator/ui";
import { timeAgo } from "@/lib/operator-format";

type Draft = { id: string | null; name: string; email: string; phone: string; country: string; notes: string };

const EMPTY: Draft = { id: null, name: "", email: "", phone: "", country: "", notes: "" };

export function ClientsView({ session }: { session: Session }) {
  const canWrite = session.permissions?.write === true;
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = async (q = query) => {
    setLoading(true);
    setError("");
    try {
      const data = await loadClients(q.trim());
      setClients(data.clients || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Clients could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFormError("Add the client's name.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      if (draft.id) {
        await updateClient(draft.id, {
          name: draft.name.trim(),
          email: draft.email.trim(),
          phone: draft.phone.trim(),
          country: draft.country.trim(),
          notes: draft.notes,
        });
      } else {
        await createClient({
          name: draft.name.trim(),
          email: draft.email.trim(),
          phone: draft.phone.trim(),
          country: draft.country.trim(),
          notes: draft.notes,
        });
      }
      setDraft(null);
      setNotice(draft.id ? "Client updated." : `${draft.name.trim()} added to your clients.`);
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "The client could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (client: Client) => {
    if (!window.confirm(`Archive ${client.name}? Existing itineraries keep their client details.`)) return;
    try {
      await updateClient(client.id, { archived: true });
      setNotice(`${client.name} archived.`);
      setClients((current) => current.filter((item) => item.id !== client.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The client could not be archived.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Clients</p>
          <h1 className="font-display type-page mt-2">The people you travel with.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Private to your workspace. Client details are reused across proposals,
            quotations and booking documents.
          </p>
        </div>
        {canWrite ? (
          <button type="button" className={btnForest} onClick={() => { setDraft({ ...EMPTY }); setFormError(""); }}>
            <Plus className="size-4" /> New client
          </button>
        ) : null}
      </div>

      <form
        className="flex flex-wrap gap-2 border border-border bg-white p-3"
        onSubmit={(event) => { event.preventDefault(); void load(); }}
      >
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input className={`${inputClass} pl-9`} placeholder="Search name, email, phone or country" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button type="submit" className={btnOutlineLight}>Search</button>
        {query ? <button type="button" className={btnGhost} onClick={() => { setQuery(""); void load(""); }}>Clear</button> : null}
      </form>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {loading ? (
        <Spinner label="Loading clients" />
      ) : clients.length === 0 ? (
        <EmptyState
          title={query ? "No clients match that search" : "No clients yet"}
          body={query ? "Try a different name, email or country." : "Add a client once and reuse their details on every proposal for them."}
          action={canWrite && !query ? <button type="button" className={btnForest} onClick={() => setDraft({ ...EMPTY })}><Plus className="size-4" /> Add the first client</button> : undefined}
        />
      ) : (
        <div className="overflow-x-auto border border-border bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                {["Client", "Contact", "Country", "Notes", "Updated", ""].map((head) => (
                  <th key={head} className="label-caps px-4 py-3 text-muted-foreground">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((client) => (
                <tr key={client.id} className="align-top hover:bg-secondary/35">
                  <td className="px-4 py-4">
                    <p className="flex items-center gap-2 font-semibold text-foreground">
                      <UserRound className="size-4 text-gold-ink" strokeWidth={1.5} /> {client.name}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    {client.email ? <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Mail className="size-3" /> {client.email}</p> : null}
                    {client.phone ? <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Phone className="size-3" /> {client.phone}</p> : null}
                    {!client.email && !client.phone ? <span className="text-xs text-muted-foreground">No contact yet</span> : null}
                  </td>
                  <td className="px-4 py-4 text-muted-foreground">{client.country || "—"}</td>
                  <td className="max-w-[260px] px-4 py-4">
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{client.notes || "—"}</p>
                  </td>
                  <td className="px-4 py-4 text-xs text-muted-foreground">{timeAgo(client.updatedAt)}</td>
                  <td className="px-4 py-4">
                    {canWrite ? (
                      <div className="flex justify-end gap-1">
                        <button type="button" className={btnGhost} onClick={() => { setDraft({ id: client.id, name: client.name, email: client.email, phone: client.phone, country: client.country, notes: client.notes }); setFormError(""); }}>
                          <Pencil className="size-3.5" /> Edit
                        </button>
                        <button type="button" className={btnGhost} onClick={() => void archive(client)}>Archive</button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Users className="size-4 text-gold-ink" />
        {clients.length} active {clients.length === 1 ? "client" : "clients"}. Archived clients stay attached to their
        existing itineraries but leave this list.
      </div>

      <Modal open={Boolean(draft)} onClose={() => setDraft(null)} title={draft?.id ? "Edit client" : "New client"}>
        {draft ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" className="sm:col-span-2">
                <input className={inputClass} required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Grace and Tom Whitfield" />
              </Field>
              <Field label="Email">
                <input className={inputClass} type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="grace@example.com" />
              </Field>
              <Field label="Phone">
                <input className={inputClass} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="+44 7000 000000" />
              </Field>
              <Field label="Country">
                <input className={inputClass} value={draft.country} onChange={(event) => setDraft({ ...draft, country: event.target.value })} placeholder="United Kingdom" />
              </Field>
              <Field label="Internal notes" className="sm:col-span-2" hint="Only your workspace sees this. It never appears on a proposal.">
                <textarea className={textareaClass} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Prefers tented camps; celebrating an anniversary in August." />
              </Field>
            </div>
            {formError ? <div className="mt-4"><Notice tone="error">{formError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" className={btnForest} onClick={() => void save()} disabled={busy}>
                {busy ? "Saving…" : draft.id ? "Save changes" : "Add client"}
              </button>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
