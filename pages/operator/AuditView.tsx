import { useEffect, useState } from "react";
import { RefreshCw, ScrollText } from "lucide-react";
import { ApiError } from "@/lib/api";
import { loadAudit } from "@/lib/operator-client";
import { EmptyState, Notice, Spinner, btnGhost, btnOutlineLight } from "@/components/operator/ui";
import { labelize, shortDate } from "@/lib/operator-format";

type Entry = {
  id: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
};

export function AuditView() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadAudit();
      setEntries(data.entries || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The audit trail could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Audit</p>
          <h1 className="font-display type-page mt-2">A quiet record of changes.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Profile, settings, client, library, proposal, payment and team changes made
            inside this workspace. The most recent 60 entries are shown.
          </p>
        </div>
        <button type="button" className={btnOutlineLight} onClick={() => void load()}>
          <RefreshCw className="size-4" /> Refresh
        </button>
      </div>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}>Retry</button>}>{error}</Notice> : null}

      {loading ? (
        <Spinner label="Reading the audit trail" />
      ) : entries.length === 0 ? (
        <EmptyState title="No audit entries yet" body="Creating an itinerary, issuing a proposal or recording a payment will appear here." />
      ) : (
        <div className="overflow-x-auto border border-border bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                {["When", "Actor", "Action", "Entity", "Record"].map((head) => (
                  <th key={head} className="label-caps px-4 py-3 text-muted-foreground">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {entries.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{shortDate(entry.createdAt)}</td>
                  <td className="px-4 py-3 text-xs">{entry.actorEmail || "system"}</td>
                  <td className="px-4 py-3 font-semibold">{labelize(entry.action.replace(/\./g, " "))}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{entry.entityType}</td>
                  <td className="px-4 py-3 font-mono text-[0.66rem] text-muted-foreground">{entry.entityId || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ScrollText className="size-4 text-gold-ink" />
        Audit entries are append-only. Client-facing proposal events (views, comments,
        acceptances) are recorded separately against their version.
      </p>
    </div>
  );
}
