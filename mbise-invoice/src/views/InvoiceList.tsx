import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Plus,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import {
  computeTotals,
  effectiveStatus,
  formatDate,
  money,
  navigate,
  todayISO,
  useWorkspace,
  type InvoiceStatus,
} from "../store";
import { EmptyState, Modal, PageHead, StatusBadge } from "../ui";

type Filter = "all" | InvoiceStatus | "overdue";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "sent", label: "Sent" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
  { key: "void", label: "Void" },
];

export function InvoiceList() {
  const { invoices, settings, saveInvoice, removeInvoice, duplicateInvoice, notify } = useWorkspace();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => (b.issuedAt || "").localeCompare(a.issuedAt || ""))
      .filter((invoice) => {
        const status = effectiveStatus(invoice);
        if (filter !== "all" && status !== filter) return false;
        if (!needle) return true;
        return [
          invoice.number,
          invoice.reference,
          invoice.client.company,
          invoice.client.name,
          invoice.client.email,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      });
  }, [invoices, query, filter]);

  const filteredTotal = filtered.reduce((sum, invoice) => sum + computeTotals(invoice).total, 0);
  const target = invoices.find((invoice) => invoice.id === pendingDelete);

  const advance = (id: string, status: InvoiceStatus) => {
    const invoice = invoices.find((entry) => entry.id === id);
    if (!invoice) return;
    saveInvoice({
      ...invoice,
      status,
      paidAt: status === "paid" ? invoice.paidAt ?? todayISO() : null,
      updatedAt: new Date().toISOString(),
    });
    notify(status === "paid" ? "Marked as paid" : "Marked as sent");
  };

  const duplicate = (id: string) => {
    const copy = duplicateInvoice(id);
    if (copy) {
      notify("Invoice duplicated as a draft");
      navigate(`/invoices/edit/${copy.id}`);
    }
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Ledger"
        title="Invoices"
        subtitle="Every invoice, its state, and what it is worth."
        actions={
          <button type="button" className="btn btn--primary" onClick={() => navigate("/invoices/new")}>
            <Plus size={16} /> New invoice
          </button>
        }
      />

      <div className="toolbar">
        <div className="search">
          <Search size={16} className="search__icon" />
          <input
            className="search__input"
            placeholder="Search invoice, reference, client or email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search invoices"
          />
        </div>
        <div className="chips" role="group" aria-label="Filter by status">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`chip ${filter === item.key ? "chip--active" : ""}`}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ledger-meta">
        <span>
          {filtered.length} {filtered.length === 1 ? "invoice" : "invoices"}
        </span>
        <span className="ledger-meta__dot" aria-hidden="true" />
        <span>{money(filteredTotal, settings.currency)} total</span>
      </div>

      <section className="card card--flush">
        {filtered.length === 0 ? (
          <EmptyState
            title={invoices.length === 0 ? "Your ledger is empty" : "Nothing matches"}
            body={
              invoices.length === 0
                ? "Create a polished, print-ready invoice in a couple of minutes."
                : "Try a different search or status filter."
            }
            action={
              invoices.length === 0 ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => navigate("/invoices/new")}
                >
                  <Plus size={16} /> Create invoice
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table table--ledger">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th className="hide-md">Issued</th>
                  <th className="hide-md">Due</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                  <th className="actions-col" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((invoice) => {
                  const status = effectiveStatus(invoice);
                  return (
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
                        {invoice.client.company && invoice.client.name && (
                          <span className="cell-sub">{invoice.client.name}</span>
                        )}
                      </td>
                      <td className="hide-md cell-muted">{formatDate(invoice.issuedAt)}</td>
                      <td className="hide-md cell-muted">{formatDate(invoice.dueAt)}</td>
                      <td className="num cell-strong">
                        {money(computeTotals(invoice).total, settings.currency)}
                      </td>
                      <td>
                        <StatusBadge invoice={invoice} />
                      </td>
                      <td>
                        <div className="row-actions" onClick={(event) => event.stopPropagation()}>
                          {status === "draft" && (
                            <button
                              type="button"
                              className="icon-btn"
                              title="Mark as sent"
                              aria-label={`Mark ${invoice.number} as sent`}
                              onClick={() => advance(invoice.id, "sent")}
                            >
                              <Send size={15} />
                            </button>
                          )}
                          {(status === "sent" || status === "overdue") && (
                            <button
                              type="button"
                              className="icon-btn icon-btn--ok"
                              title="Mark as paid"
                              aria-label={`Mark ${invoice.number} as paid`}
                              onClick={() => advance(invoice.id, "paid")}
                            >
                              <Check size={16} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            title="Duplicate"
                            aria-label={`Duplicate ${invoice.number}`}
                            onClick={() => duplicate(invoice.id)}
                          >
                            <Copy size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Open"
                            aria-label={`Open ${invoice.number}`}
                            onClick={() => navigate(`/invoices/edit/${invoice.id}`)}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            title="Delete"
                            aria-label={`Delete ${invoice.number}`}
                            onClick={() => setPendingDelete(invoice.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {target && (
        <Modal
          title="Delete this invoice?"
          subtitle={`${target.number} · ${target.client.company || target.client.name || "Unassigned"}`}
          onClose={() => setPendingDelete(null)}
          footer={
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setPendingDelete(null)}>
                Keep invoice
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  removeInvoice(target.id);
                  setPendingDelete(null);
                  notify("Invoice deleted");
                }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </>
          }
        >
          <p className="modal-copy">
            This permanently removes the invoice from your ledger. Export a backup first if you may
            need it later.
          </p>
        </Modal>
      )}
    </div>
  );
}
