import { useMemo, useState } from "react";
import { Mail, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import {
  computeTotals,
  emptyClient,
  money,
  uid,
  useWorkspace,
  type Client,
  type ClientSnapshot,
} from "../store";
import { EmptyState, Field, Modal, PageHead } from "../ui";

export function Clients() {
  const { clients, invoices, settings, saveClient, removeClient, notify } = useWorkspace();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [draft, setDraft] = useState<ClientSnapshot>(emptyClient());
  const [pendingDelete, setPendingDelete] = useState<Client | null>(null);

  const stats = useMemo(() => {
    const map = new Map<string, { count: number; outstanding: number; collected: number }>();
    for (const invoice of invoices) {
      const key =
        invoice.clientId ??
        clients.find(
          (client) =>
            (client.company && client.company === invoice.client.company) ||
            (client.name && client.name === invoice.client.name),
        )?.id;
      if (!key) continue;
      const entry = map.get(key) ?? { count: 0, outstanding: 0, collected: 0 };
      const total = computeTotals(invoice).total;
      entry.count += 1;
      if (invoice.status === "paid") entry.collected += total;
      if (invoice.status === "sent") entry.outstanding += total;
      map.set(key, entry);
    }
    return map;
  }, [invoices, clients]);

  const sorted = useMemo(
    () =>
      [...clients].sort((a, b) =>
        (a.company || a.name).localeCompare(b.company || b.name),
      ),
    [clients],
  );

  const openNew = () => {
    setEditing(null);
    setDraft(emptyClient());
    setFormOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditing(client);
    setDraft({
      name: client.name,
      company: client.company,
      email: client.email,
      phone: client.phone,
      address: client.address,
      taxId: client.taxId,
    });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setDraft(emptyClient());
  };

  const submit = () => {
    if (!draft.name.trim() && !draft.company.trim()) {
      notify("Add a name or company for this client");
      return;
    }
    const record: Client = {
      ...draft,
      id: editing?.id ?? uid("cli"),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    saveClient(record);
    closeForm();
    notify(editing ? "Client updated" : "Client added");
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Directory"
        title="Clients"
        subtitle="The people and studios you invoice, kept close at hand."
        actions={
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <Plus size={16} /> Add client
          </button>
        }
      />

      {sorted.length === 0 ? (
        <section className="card">
          <EmptyState
            title="No clients yet"
            body="Save the people you work with once, then invoice them in seconds."
            action={
              <button type="button" className="btn btn--primary" onClick={openNew}>
                <Plus size={16} /> Add your first client
              </button>
            }
          />
        </section>
      ) : (
        <div className="client-grid">
          {sorted.map((client) => {
            const stat = stats.get(client.id);
            return (
              <article className="client-card" key={client.id}>
                <div className="client-card__top">
                  <span className="client-card__avatar" aria-hidden="true">
                    {(client.company || client.name || "?").slice(0, 1).toUpperCase()}
                  </span>
                  <div className="client-card__actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => openEdit(client)}
                      aria-label={`Edit ${client.company || client.name}`}
                      title="Edit client"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => setPendingDelete(client)}
                      aria-label={`Delete ${client.company || client.name}`}
                      title="Delete client"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <h2 className="client-card__name">{client.company || client.name}</h2>
                {client.company && client.name && (
                  <p className="client-card__contact-name">{client.name}</p>
                )}

                <ul className="client-card__meta">
                  {client.email && (
                    <li>
                      <Mail size={13} /> {client.email}
                    </li>
                  )}
                  {client.phone && (
                    <li>
                      <Phone size={13} /> {client.phone}
                    </li>
                  )}
                  {client.address && (
                    <li>
                      <MapPin size={13} /> {client.address.split("\n")[0]}
                    </li>
                  )}
                </ul>

                <footer className="client-card__stats">
                  <div>
                    <span className="client-card__stat-value">{stat?.count ?? 0}</span>
                    <span className="client-card__stat-label">Invoices</span>
                  </div>
                  <div>
                    <span className="client-card__stat-value">
                      {money(stat?.outstanding ?? 0, settings.currency)}
                    </span>
                    <span className="client-card__stat-label">Outstanding</span>
                  </div>
                  <div>
                    <span className="client-card__stat-value">
                      {money(stat?.collected ?? 0, settings.currency)}
                    </span>
                    <span className="client-card__stat-label">Collected</span>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <Modal
          title={editing ? "Edit client" : "Add a client"}
          subtitle="Saved clients can be applied to any invoice in one click."
          onClose={closeForm}
          footer={
            <>
              <button type="button" className="btn btn--ghost" onClick={closeForm}>
                Cancel
              </button>
              <button type="button" className="btn btn--primary" onClick={submit}>
                {editing ? "Save client" : "Add client"}
              </button>
            </>
          }
        >
          <div className="form-grid">
            <Field label="Contact name">
              <input
                className="input"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Amara Ndlovu"
              />
            </Field>
            <Field label="Company">
              <input
                className="input"
                value={draft.company}
                onChange={(event) => setDraft({ ...draft, company: event.target.value })}
                placeholder="Aurora & Co."
              />
            </Field>
            <Field label="Email">
              <input
                className="input"
                type="email"
                value={draft.email}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                placeholder="client@company.com"
              />
            </Field>
            <Field label="Phone">
              <input
                className="input"
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                placeholder="+1 555 000 0000"
              />
            </Field>
            <Field label="Billing address" className="field--wide">
              <textarea
                className="textarea"
                rows={3}
                value={draft.address}
                onChange={(event) => setDraft({ ...draft, address: event.target.value })}
                placeholder={"Street address\nCity, postal code\nCountry"}
              />
            </Field>
            <Field label="Tax ID" hint="optional">
              <input
                className="input"
                value={draft.taxId}
                onChange={(event) => setDraft({ ...draft, taxId: event.target.value })}
                placeholder="VAT / GST number"
              />
            </Field>
          </div>
        </Modal>
      )}

      {pendingDelete && (
        <Modal
          title="Remove this client?"
          subtitle={pendingDelete.company || pendingDelete.name}
          onClose={() => setPendingDelete(null)}
          footer={
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setPendingDelete(null)}>
                Keep client
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  removeClient(pendingDelete.id);
                  setPendingDelete(null);
                  notify("Client removed");
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
            </>
          }
        >
          <p className="modal-copy">
            This removes the client from your directory. Existing invoices keep a copy of their
            billing details.
          </p>
        </Modal>
      )}
    </div>
  );
}
