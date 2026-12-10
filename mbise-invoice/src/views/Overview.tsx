import { useMemo } from "react";
import { ArrowUpRight, FileText, Plus, ReceiptText, Wallet } from "lucide-react";
import {
  computeTotals,
  effectiveStatus,
  formatDate,
  isOverdue,
  money,
  navigate,
  useWorkspace,
} from "../store";
import { EmptyState, PageHead, StatusBadge } from "../ui";

export function Overview() {
  const { invoices, settings, clients } = useWorkspace();
  const currency = settings.currency;

  const stats = useMemo(() => {
    let outstanding = 0;
    let outstandingCount = 0;
    let overdue = 0;
    let overdueCount = 0;
    let collected = 0;
    let collectedCount = 0;
    let drafts = 0;

    for (const invoice of invoices) {
      const total = computeTotals(invoice).total;
      if (invoice.status === "paid") {
        collected += total;
        collectedCount += 1;
      } else if (invoice.status === "sent") {
        outstanding += total;
        outstandingCount += 1;
        if (isOverdue(invoice)) {
          overdue += total;
          overdueCount += 1;
        }
      } else if (invoice.status === "draft") {
        drafts += 1;
      }
    }
    return { outstanding, outstandingCount, overdue, overdueCount, collected, collectedCount, drafts };
  }, [invoices]);

  const recent = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => (b.updatedAt || b.issuedAt).localeCompare(a.updatedAt || a.issuedAt))
        .slice(0, 6),
    [invoices],
  );

  const unpaidByClient = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const invoice of invoices) {
      if (invoice.status !== "sent") continue;
      const key = invoice.client.company || invoice.client.name || "Unassigned";
      const entry = map.get(key) ?? { name: key, total: 0, count: 0 };
      entry.total += computeTotals(invoice).total;
      entry.count += 1;
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  }, [invoices]);

  const maxOutstanding = unpaidByClient[0]?.total ?? 0;

  return (
    <div className="page">
      <PageHead
        eyebrow="Workspace"
        title="Overview"
        subtitle="A quiet control room for everything you bill."
        actions={
          <button type="button" className="btn btn--primary" onClick={() => navigate("/invoices/new")}>
            <Plus size={16} /> New invoice
          </button>
        }
      />

      <section className="kpi-grid" aria-label="Billing summary">
        <article className="kpi kpi--accent">
          <div className="kpi__top">
            <p className="kpi__label">Outstanding</p>
            <ReceiptText size={17} className="kpi__icon" />
          </div>
          <p className="kpi__value">{money(stats.outstanding, currency)}</p>
          <p className="kpi__note">
            {stats.outstandingCount} {stats.outstandingCount === 1 ? "invoice" : "invoices"} awaiting
            payment
          </p>
        </article>

        <article className={`kpi ${stats.overdueCount > 0 ? "kpi--warn" : ""}`}>
          <div className="kpi__top">
            <p className="kpi__label">Overdue</p>
            <span className="kpi__dot" aria-hidden="true" />
          </div>
          <p className="kpi__value">{money(stats.overdue, currency)}</p>
          <p className="kpi__note">
            {stats.overdueCount === 0 ? "Nothing past its due date" : `${stats.overdueCount} past due`}
          </p>
        </article>

        <article className="kpi">
          <div className="kpi__top">
            <p className="kpi__label">Collected</p>
            <Wallet size={17} className="kpi__icon" />
          </div>
          <p className="kpi__value">{money(stats.collected, currency)}</p>
          <p className="kpi__note">{stats.collectedCount} invoices settled</p>
        </article>

        <article className="kpi">
          <div className="kpi__top">
            <p className="kpi__label">Drafts</p>
            <FileText size={17} className="kpi__icon" />
          </div>
          <p className="kpi__value">{stats.drafts}</p>
          <p className="kpi__note">{clients.length} clients on file</p>
        </article>
      </section>

      <div className="overview-columns">
        <section className="card">
          <header className="card__head">
            <div>
              <p className="eyebrow">Ledger</p>
              <h2 className="card__title">Recent invoices</h2>
            </div>
            <button type="button" className="text-link" onClick={() => navigate("/invoices")}>
              View all <ArrowUpRight size={14} />
            </button>
          </header>

          {recent.length === 0 ? (
            <EmptyState
              title="No invoices yet"
              body="Create your first invoice and it will appear here with live status."
              action={
                <button type="button" className="btn btn--primary" onClick={() => navigate("/invoices/new")}>
                  <Plus size={16} /> Create invoice
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Client</th>
                    <th className="hide-sm">Issued</th>
                    <th className="num">Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((invoice) => (
                    <tr
                      key={invoice.id}
                      className="row-link"
                      tabIndex={0}
                      aria-label={`Open ${invoice.number}`}
                      onClick={() => navigate(`/invoices/edit/${invoice.id}`)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        navigate(`/invoices/edit/${invoice.id}`);
                      }}
                    >
                      <td className="cell-strong">{invoice.number}</td>
                      <td>
                        <span className="cell-client">
                          {invoice.client.company || invoice.client.name || "Unassigned"}
                        </span>
                      </td>
                      <td className="hide-sm cell-muted">{formatDate(invoice.issuedAt)}</td>
                      <td className="num cell-strong">{money(computeTotals(invoice).total, currency)}</td>
                      <td>
                        <StatusBadge invoice={invoice} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="card card--side">
          <header className="card__head">
            <div>
              <p className="eyebrow">Attention</p>
              <h2 className="card__title">Awaiting payment</h2>
            </div>
          </header>
          {unpaidByClient.length === 0 ? (
            <p className="side-empty">Every sent invoice is settled. A rare and welcome quiet.</p>
          ) : (
            <ul className="client-bars">
              {unpaidByClient.map((entry) => (
                <li key={entry.name}>
                  <div className="client-bars__row">
                    <span className="client-bars__name">{entry.name}</span>
                    <span className="client-bars__amount">{money(entry.total, currency)}</span>
                  </div>
                  <div className="client-bars__track" aria-hidden="true">
                    <div
                      className="client-bars__fill"
                      style={{ width: `${Math.max((entry.total / maxOutstanding) * 100, 6)}%` }}
                    />
                  </div>
                  <span className="client-bars__meta">
                    {entry.count} {entry.count === 1 ? "invoice" : "invoices"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="side-note">
            <p className="eyebrow">A note on privacy</p>
            <p>
              Your ledger lives in this browser. Export a backup from Settings whenever you wish to
              keep a copy.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
