import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Inbox,
  LogIn,
  Mail,
  Map,
  MessageSquare,
  Newspaper,
  Package,
  Pencil,
  Receipt,
  RefreshCw,
  Send,
  ShoppingBag,
  Users,
} from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, postJson, requestJson } from "@/lib/api";
import { money } from "@/data/works";
import { btnPrimary, fieldClass, shell } from "@/lib/styles";
import { StorePanel } from "@/components/admin/StorePanel";

type Me = {
  name: string;
  picture: string;
  isAdmin: boolean;
  claimed: boolean;
  email: string;
  whatsapp: string;
};

type OrderItem = {
  title: string;
  sizeDimensions: string;
  frameLabel: string;
  qty: number;
  unitPrice: number;
};

type OrderRow = {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  address: string;
  notes: string | null;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  created_at: string;
  invoice: InvoiceRow | null;
  notice: {
    id: string;
    order_id: string;
    order_number: string;
    email: string;
    phone: string | null;
    subject: string;
    body: string;
    status: string;
    created_at: string;
  } | null;
};

type ChatRow = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  unread_for_owner: number;
  last_message_at: string;
};

type Message = {
  id: string;
  sender: "customer" | "owner";
  body: string;
  created_at: string;
};

type ContactRow = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  source: string;
  topic: string | null;
  message: string | null;
  marketing_opt_in: boolean;
  created_at: string;
};

type CampaignRow = {
  id: string;
  subject: string;
  body: string;
  recipient_count: number;
  sent_count: number;
  status: string;
  created_at: string;
};

type AlertRow = {
  id: string;
  kind: string;
  subject: string;
  body: string;
  created_at: string;
};

type InvoiceRow = {
  id: string;
  order_id: string;
  invoice_number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  address: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  status: string;
  notes: string | null;
  issued_at: string;
  updated_at: string;
};

type PostRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  image: string | null;
  category: string;
  published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type GroupRow = {
  id: string;
  slug: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  price: number;
  deposit: number | null;
  seats: number;
  seatsTaken: number;
  description: string;
  itinerary: string | null;
  image: string | null;
  status: string;
  created_at: string;
  updated_at: string;
};

type SafariRequestRow = {
  id: string;
  group_id: string;
  name: string;
  email: string;
  phone: string;
  party_size: number;
  message: string | null;
  status: string;
  created_at: string;
};

type Overview = {
  counts: {
    orders: number;
    contacts: number;
    conversations: number;
    campaigns: number;
    posts: number;
    groups: number;
    requests: number;
    invoices: number;
    newOrders: number;
    newRequests: number;
  };
  recentOrders: OrderRow[];
  recentChats: ChatRow[];
  alerts: AlertRow[];
};

type TabKey = "overview" | "orders" | "invoices" | "messages" | "contacts" | "journal" | "safaris" | "news" | "store" | "alerts";

const IMAGE_CHOICES = [
  "/photos/james-still-water.jpg",
  "/photos/james-north-ridge.jpg",
  "/photos/james-the-crossing.jpg",
  "/photos/james-atlas.jpg",
  "/photos/james-undertow.jpg",
  "/photos/james-chiaroscuro.jpg",
  "/photos/james-dunes.jpg",
  "/photos/james-ascent.jpg",
  "/photos/james-harvest.jpg",
  "/photos/james-silence.jpg",
];

const ORDER_STATUSES = ["new", "confirmed", "shipped", "completed", "cancelled"];

function fmtDate(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fmtTime(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function digits(phone: string | null) {
  return (phone || "").replace(/\D/g, "");
}

function waLink(phone: string, text: string) {
  return `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text.slice(0, 1500))}`;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function Admin() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState<ApiError | null>(null);
  const [claimEmail, setClaimEmail] = useState("hello@jamesmbise.photo");
  const [claimError, setClaimError] = useState("");
  const [claiming, setClaiming] = useState(false);

  const loadMe = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/me");
      setMe({
        name: String(data.name ?? ""),
        picture: String(data.picture ?? ""),
        isAdmin: data.isAdmin === true,
        claimed: data.claimed === true,
        email: String(data.email ?? ""),
        whatsapp: String(data.whatsapp ?? "255747534320"),
      });
      setDenied(null);
    } catch (err) {
      setDenied(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const claim = async (event: React.FormEvent) => {
    event.preventDefault();
    setClaiming(true);
    setClaimError("");
    try {
      await postJson("/api/admin/claim", { email: claimEmail });
      await loadMe();
    } catch (err) {
      setClaimError((err as ApiError).message || "The dashboard could not be claimed.");
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <main className={`${shell} flex min-h-[50vh] items-center justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Opening the studio desk…</p>
      </main>
    );
  }

  if (denied) {
    return (
      <main className={`${shell} flex min-h-[60vh] max-w-xl flex-col justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Studio desk</p>
        <h1 className="font-display type-page mt-3">Sign in to continue.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Orders, chats and contacts are private to the studio. Sign in with the
          account that owns this site.
        </p>
        {denied.status === 401 || denied.status === 403 ? (
          <a
            href={`/__qoder_auth/start?return_path=${encodeURIComponent("/admin")}`}
            className={`${btnPrimary} mt-8 inline-flex items-center gap-2`}
          >
            <LogIn className="size-4" strokeWidth={1.5} /> Sign in
          </a>
        ) : (
          <button type="button" onClick={() => void loadMe()} className={`${btnPrimary} mt-8`}>
            Try again
          </button>
        )}
      </main>
    );
  }

  if (!me?.isAdmin) {
    return (
      <main className={`${shell} max-w-xl py-20`}>
        <p className="label-caps text-muted-foreground">Studio desk</p>
        <h1 className="font-display type-page mt-3 leading-tight">
          {me?.claimed ? "This desk belongs to another account." : "Claim the studio desk."}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          {me?.claimed
            ? "The dashboard has already been linked to a signed-in account. Sign in with that account to manage orders, chats and contacts."
            : "This connects the signed-in site account to the studio dashboard. Only do this once, as the owner — the first account to claim becomes the studio admin."}
        </p>
        {!me?.claimed && (
          <form onSubmit={claim} className="mt-8 border border-border p-6">
            <label htmlFor="claim-email" className="label-caps mb-2 block">
              Alert email
            </label>
            <input
              id="claim-email"
              type="email"
              required
              value={claimEmail}
              onChange={(event) => setClaimEmail(event.target.value)}
              className={fieldClass}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              New-order and new-message alerts can be forwarded here or to
              WhatsApp +255 747 534 320 with one tap.
            </p>
            {claimError && <p className="mt-3 text-sm text-destructive">{claimError}</p>}
            <button type="submit" disabled={claiming} className={`${btnPrimary} mt-5 w-full`}>
              {claiming ? "Claiming…" : "Claim studio access"}
            </button>
          </form>
        )}
      </main>
    );
  }

  return <StudioDesk me={me} />;
}

function StudioDesk({ me }: { me: Me }) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadOverview = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/overview");
      setOverview({
        counts: (data.counts ?? {}) as Overview["counts"],
        recentOrders: asArray<OrderRow>(data.recentOrders),
        recentChats: asArray<ChatRow>(data.recentChats),
        alerts: asArray<AlertRow>(data.alerts),
      });
    } catch {
      // Panels keep their own error states; the overview is best-effort.
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, refreshKey]);

  const tabs = [
    { key: "overview" as const, label: "Overview", icon: Inbox },
    { key: "orders" as const, label: "Orders", icon: Package },
    { key: "invoices" as const, label: "Invoices", icon: Receipt },
    { key: "messages" as const, label: "Messages", icon: MessageSquare },
    { key: "contacts" as const, label: "Contacts", icon: Users },
    { key: "journal" as const, label: "Journal", icon: BookOpen },
    { key: "safaris" as const, label: "Safaris", icon: Map },
    { key: "news" as const, label: "Offers & news", icon: Newspaper },
    { key: "store" as const, label: "Safari Store", icon: ShoppingBag },
    { key: "alerts" as const, label: "Alerts", icon: Bell },
  ];

  return (
    <main className={`${shell} py-10 lg:py-14`}>
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-6">
        <div>
          <p className="label-caps text-muted-foreground">Studio desk</p>
          <h1 className="font-display type-section mt-2">
            The studio, in order.
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Signed in as {me.name || "studio owner"} · alerts to {me.email}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary"
          >
            <RefreshCw className="size-3.5" strokeWidth={1.5} /> Refresh
          </button>
          <Link to="/" className="label-caps border border-border px-4 py-2.5 hover:bg-secondary">
            View site
          </Link>
        </div>
      </header>

      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="New orders" value={overview.counts.newOrders} />
          <Stat label="Orders" value={overview.counts.orders} />
          <Stat label="Invoices" value={overview.counts.invoices} />
          <Stat label="Journal posts" value={overview.counts.posts} />
          <Stat label="Conversations" value={overview.counts.conversations} />
          <Stat label="Contacts" value={overview.counts.contacts} />
          <Stat label="Safari groups" value={overview.counts.groups} />
          <Stat label="Trip requests" value={overview.counts.newRequests} />
        </div>
      )}

      <nav className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-border" aria-label="Studio sections">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`label-caps inline-flex items-center gap-2 border-b-2 pb-3 transition-colors ${
                tab === item.key
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" strokeWidth={1.5} /> {item.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-8">
        {tab === "overview" && (
          <OverviewPanel me={me} overview={overview} onGoTo={setTab} />
        )}
        {tab === "orders" && <OrdersPanel />}
        {tab === "invoices" && <InvoicesPanel />}
        {tab === "messages" && <ChatsPanel />}
        {tab === "contacts" && <ContactsPanel />}
        {tab === "journal" && <JournalPanel />}
        {tab === "safaris" && <SafarisPanel />}
        {tab === "news" && <NewsPanel />}
        {tab === "store" && <StorePanel />}
        {tab === "alerts" && <AlertsPanel me={me} />}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-border px-4 py-4">
      <p className="font-display text-3xl tabular-nums">{value ?? 0}</p>
      <p className="label-caps mt-1 text-muted-foreground">{label}</p>
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-display text-2xl">{title}</h2>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function OverviewPanel({
  me,
  overview,
  onGoTo,
}: {
  me: Me;
  overview: Overview | null;
  onGoTo: (tab: TabKey) => void;
}) {
  if (!overview) {
    return <p className="label-caps text-muted-foreground">Loading the latest activity…</p>;
  }
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <SectionTitle title="Latest orders" hint={`${overview.counts.orders} total`} />
        <ul className="border border-border">
          {overview.recentOrders.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No orders yet.</li>
          )}
          {overview.recentOrders.map((order) => (
            <li key={order.id} className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0">
              <div>
                <p className="font-display text-lg leading-tight">{order.order_number}</p>
                <p className="text-xs text-muted-foreground">
                  {order.customer_name} · {fmtDate(order.created_at)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm tabular-nums">{money(order.total)}</p>
                <p className="label-caps text-muted-foreground">{order.status}</p>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("orders")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          Manage orders
        </button>
      </section>

      <section>
        <SectionTitle title="Latest conversations" hint={`${overview.counts.conversations} total`} />
        <ul className="border border-border">
          {overview.recentChats.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No chat messages yet.</li>
          )}
          {overview.recentChats.map((chat) => (
            <li key={chat.id} className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0">
              <div>
                <p className="font-display text-lg leading-tight">{chat.name || "Website visitor"}</p>
                <p className="text-xs text-muted-foreground">
                  {chat.email || chat.phone || "No contact details"} · {fmtTime(chat.last_message_at)}
                </p>
              </div>
              {chat.unread_for_owner > 0 && (
                <span className="label-caps bg-foreground px-2 py-1 text-background">
                  {chat.unread_for_owner} new
                </span>
              )}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("messages")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          Open messages
        </button>
      </section>

      <section className="lg:col-span-2">
        <SectionTitle
          title="Alerts"
          hint={`Forward any alert to ${me.email} or WhatsApp +255 747 534 320`}
        />
        <ul className="border border-border">
          {overview.alerts.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">No alerts yet.</li>
          )}
          {overview.alerts.map((alert) => (
            <li key={alert.id} className="border-b border-border px-4 py-3 last:border-b-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{alert.subject}</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {alert.body.slice(0, 280)}
                  </p>
                </div>
                <div className="flex gap-3">
                  <a
                    href={waLink(me.whatsapp, `${alert.subject}\n\n${alert.body}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    WhatsApp
                  </a>
                  <a
                    href={`mailto:${me.email}?subject=${encodeURIComponent(alert.subject)}&body=${encodeURIComponent(alert.body)}`}
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    Email
                  </a>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onGoTo("alerts")} className="label-caps mt-3 underline underline-offset-4 text-muted-foreground hover:text-foreground">
          All alerts
        </button>
      </section>
    </div>
  );
}

function OrdersPanel() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [busyAction, setBusyAction] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/orders");
      setOrders(asArray<OrderRow>(data.orders));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      await requestJson(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setOrders((current) => current.map((order) => (order.id === id ? { ...order, status } : order)));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyId("");
    }
  };

  const createInvoice = async (orderId: string) => {
    setBusyAction(`invoice-${orderId}`);
    try {
      await postJson("/api/admin/invoices", { orderId });
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyAction("");
    }
  };

  const markNoticeSent = async (noticeId: string) => {
    setBusyAction(`notice-${noticeId}`);
    try {
      await requestJson(`/api/admin/notices/${noticeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "sent" }),
      });
      setOrders((current) => current.map((order) =>
        order.notice?.id === noticeId
          ? { ...order, notice: { ...order.notice, status: "sent" } }
          : order,
      ));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyAction("");
    }
  };

  return (
    <section>
      <SectionTitle title="Orders" hint={`${orders.length} most recent`} />
      {loading && <p className="label-caps text-muted-foreground">Loading orders…</p>}
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {!loading && orders.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No orders yet. Orders placed through the checkout appear here.
        </p>
      )}
      <div className="space-y-3">
        {orders.map((order) => (
          <details key={order.id} className="group border border-border">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-4 marker:content-none">
              <div>
                <p className="font-display text-xl leading-tight">{order.order_number}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {order.customer_name} · {fmtDate(order.created_at)} · {order.email}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm tabular-nums">{money(order.total)}</span>
                <select
                  value={order.status}
                  disabled={busyId === order.id}
                  onChange={(event) => void setStatus(order.id, event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  className="border border-border bg-background px-2 py-1.5 text-xs"
                  aria-label={`Status for ${order.order_number}`}
                >
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
            </summary>
            <div className="grid gap-6 border-t border-border px-4 py-4 md:grid-cols-2">
              <div>
                <p className="label-caps text-muted-foreground">Ship to</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                  {order.customer_name}
                  {"\n"}
                  {order.address}
                  {"\n"}
                  {order.phone}
                  {"\n"}
                  {order.email}
                </p>
                {order.notes && (
                  <p className="mt-3 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
                    {order.notes}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-3">
                  <a
                    href={`mailto:${order.email}?subject=${encodeURIComponent(`Your order ${order.order_number}`)}`}
                    className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    Email customer
                  </a>
                  {order.phone && (
                    <a
                      href={waLink(order.phone, `Hello ${order.customer_name}, about your order ${order.order_number}…`)}
                      target="_blank"
                      rel="noreferrer"
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      WhatsApp customer
                    </a>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <p className="label-caps text-muted-foreground">Invoice</p>
                  {order.invoice ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                      <Link
                        to={`/invoice/${order.invoice.invoice_number}`}
                        className="font-medium underline underline-offset-4 hover:text-muted-foreground"
                      >
                        {order.invoice.invoice_number}
                      </Link>
                      <span className="label-caps text-muted-foreground">{order.invoice.status}</span>
                      <Link
                        to={`/invoice/${order.invoice.invoice_number}`}
                        className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        Open <ExternalLink className="size-3" />
                      </Link>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void createInvoice(order.id)}
                      disabled={busyAction === `invoice-${order.id}`}
                      className="label-caps mt-2 inline-flex items-center gap-2 border border-border px-3 py-2 hover:bg-secondary"
                    >
                      <Receipt className="size-3.5" strokeWidth={1.5} />
                      {busyAction === `invoice-${order.id}` ? "Preparing…" : "Create invoice"}
                    </button>
                  )}
                </div>

                <div className="mt-5 border-t border-border pt-4">
                  <p className="label-caps text-muted-foreground">Customer acknowledgement</p>
                  {order.notice ? (
                    <>
                      <p className="mt-2 text-sm">
                        {order.notice.status === "sent" ? "Sent to the customer" : "Prepared — ready to send"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <a
                          href={`mailto:${order.email}?subject=${encodeURIComponent(order.notice.subject)}&body=${encodeURIComponent(order.notice.body)}`}
                          className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
                        >
                          <Mail className="size-3.5" strokeWidth={1.5} /> Email receipt
                        </a>
                        {order.phone && (
                          <a
                            href={waLink(order.phone, order.notice.body)}
                            target="_blank"
                            rel="noreferrer"
                            className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 hover:bg-secondary"
                          >
                            <MessageSquare className="size-3.5" strokeWidth={1.5} /> WhatsApp
                          </a>
                        )}
                        {order.notice.status !== "sent" && (
                          <button
                            type="button"
                            onClick={() => void markNoticeSent(order.notice!.id)}
                            disabled={busyAction === `notice-${order.notice.id}`}
                            className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                          >
                            Mark sent
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      The acknowledgement is created automatically when an order is placed.
                    </p>
                  )}
                </div>
              </div>
              <div>
                <p className="label-caps text-muted-foreground">Prints</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {(order.items || []).map((item, index) => (
                    <li key={`${order.id}-${index}`} className="flex justify-between gap-3">
                      <span>
                        {item.title} · {item.sizeDimensions} · {item.frameLabel} · ×{item.qty}
                      </span>
                      <span className="tabular-nums">{money(item.unitPrice * item.qty)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shipping === 0 ? "Complimentary" : money(order.shipping)}</dd></div>
                  <div className="flex justify-between font-medium"><dt>Total</dt><dd>{money(order.total)}</dd></div>
                </dl>
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function ChatsPanel() {
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [activeId, setActiveId] = useState("");
  const [thread, setThread] = useState<Message[]>([]);
  const [activeChat, setActiveChat] = useState<ChatRow | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const loadChats = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/chats");
      const list = asArray<ChatRow>(data.chats);
      setChats(list);
      setActiveId((current) => current || list[0]?.id || "");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  const loadThread = useCallback(async (id: string) => {
    try {
      const data = await requestJson(`/api/admin/chats/${id}`);
      setThread(asArray<Message>(data.messages));
      setActiveChat((data.chat as ChatRow) || null);
      setChats((current) =>
        current.map((chat) => (chat.id === id ? { ...chat, unread_for_owner: 0 } : chat)),
      );
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  useEffect(() => {
    if (!activeId) return;
    void loadThread(activeId);
    const timer = window.setInterval(() => void loadThread(activeId), 8000);
    return () => window.clearInterval(timer);
  }, [activeId, loadThread]);

  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = reply.trim();
    if (!body || !activeId) return;
    setSending(true);
    setError("");
    try {
      await postJson(`/api/admin/chats/${activeId}/reply`, { body });
      setReply("");
      await loadThread(activeId);
      await loadChats();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <SectionTitle title="Messages" hint="Replies appear in the visitor's chat window" />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {chats.length === 0 ? (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No conversations yet. Messages from the site chat appear here.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <ul className="max-h-[560px] overflow-y-auto border border-border">
            {chats.map((chat) => (
              <li key={chat.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => setActiveId(chat.id)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    chat.id === activeId ? "bg-secondary" : "hover:bg-secondary/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-lg leading-tight">{chat.name || "Website visitor"}</p>
                    {chat.unread_for_owner > 0 && (
                      <span className="label-caps bg-foreground px-1.5 py-0.5 text-background">
                        {chat.unread_for_owner}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {chat.email || chat.phone || "No contact details"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{fmtTime(chat.last_message_at)}</p>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex min-h-[420px] flex-col border border-border">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <p className="font-display text-xl leading-tight">{activeChat?.name || "Conversation"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeChat?.email || "No email"} · {activeChat?.phone || "No phone"}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {activeChat?.email && (
                  <a
                    href={`mailto:${activeChat.email}?subject=${encodeURIComponent("Your message to James Mbise")}`}
                    className="label-caps inline-flex items-center gap-1.5 underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    <Mail className="size-3.5" /> Email
                  </a>
                )}
                {activeChat?.phone && (
                  <a
                    href={waLink(activeChat.phone, "Hello from James Mbise Studio —")}
                    target="_blank"
                    rel="noreferrer"
                    className="label-caps inline-flex items-center gap-1.5 underline underline-offset-4 text-muted-foreground hover:text-foreground"
                  >
                    <MessageSquare className="size-3.5" /> WhatsApp
                  </a>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4" style={{ maxHeight: 380 }}>
              {thread.length === 0 && (
                <p className="text-sm text-muted-foreground">No messages in this thread yet.</p>
              )}
              {thread.map((message) => (
                <div
                  key={message.id}
                  className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed ${
                    message.sender === "owner"
                      ? "ml-auto bg-foreground text-background"
                      : "mr-auto border border-border bg-secondary"
                  }`}
                >
                  <p className="whitespace-pre-line">{message.body}</p>
                  <p className={`mt-1 text-[11px] ${message.sender === "owner" ? "text-background/60" : "text-muted-foreground"}`}>
                    {message.sender === "owner" ? "You" : activeChat?.name || "Visitor"} · {fmtTime(message.created_at)}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={sendReply} className="flex items-end gap-2 border-t border-border p-3">
              <textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Reply in chat…"
                aria-label="Reply"
                className={`${fieldClass} h-auto resize-none py-2`}
              />
              <button
                type="submit"
                disabled={sending || !reply.trim()}
                className="grid size-11 shrink-0 place-items-center bg-foreground text-background disabled:opacity-40"
                aria-label="Send reply"
              >
                <Send className="size-4" strokeWidth={1.5} />
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function ContactsPanel() {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/admin/contacts");
        setContacts(asArray<ContactRow>(data.contacts));
      } catch (err) {
        setError((err as ApiError).message);
      }
    };
    void load();
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return contacts;
    return contacts.filter((contact) =>
      [contact.name, contact.email, contact.phone, contact.topic]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  }, [contacts, query]);

  const optedIn = contacts.filter((contact) => contact.marketing_opt_in);

  const copyEmails = async () => {
    const list = optedIn.map((contact) => contact.email).join(", ");
    try {
      await navigator.clipboard.writeText(list);
      setCopied("Copied opted-in emails");
    } catch {
      setCopied("Copy failed — select the list below");
    }
  };

  return (
    <section>
      <SectionTitle
        title="Contacts"
        hint={`${contacts.length} collected · ${optedIn.length} opted in to offers`}
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, email or phone"
          aria-label="Search contacts"
          className={`${fieldClass} max-w-xs`}
        />
        <button type="button" onClick={() => void copyEmails()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-3 hover:bg-secondary">
          <Copy className="size-3.5" strokeWidth={1.5} /> Copy opted-in emails
        </button>
        {copied && <span className="text-xs text-muted-foreground">{copied}</span>}
      </div>

      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-secondary/60">
            <tr className="label-caps text-muted-foreground">
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Offers</th>
              <th className="px-4 py-3">Added</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-muted-foreground">
                  No contacts yet. Checkout, chat and the contact form collect them here.
                </td>
              </tr>
            )}
            {filtered.map((contact) => (
              <tr key={contact.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{contact.name || "—"}</p>
                  <p className="text-xs text-muted-foreground">{contact.email}</p>
                  {contact.message && (
                    <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground">
                      {contact.topic ? `${contact.topic}: ` : ""}{contact.message}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">{contact.phone || "—"}</td>
                <td className="px-4 py-3 label-caps text-muted-foreground">{contact.source}</td>
                <td className="px-4 py-3">
                  {contact.marketing_opt_in ? (
                    <span className="inline-flex items-center gap-1 text-xs"><Check className="size-3.5" /> Yes</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{fmtDate(contact.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-3">
                    <a href={`mailto:${contact.email}`} className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground">
                      Email
                    </a>
                    {contact.phone && (
                      <a
                        href={waLink(contact.phone, "Hello from James Mbise Studio —")}
                        target="_blank"
                        rel="noreferrer"
                        className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ImageField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="label-caps mb-2 block">Lead image</label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
        placeholder="/photos/james-atlas.jpg or https://…"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {IMAGE_CHOICES.map((src) => (
          <button
            key={src}
            type="button"
            onClick={() => onChange(src)}
            className={`size-11 overflow-hidden border ${value === src ? "border-foreground" : "border-border"}`}
            aria-label={`Use ${src.split("/").pop()}`}
          >
            <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}

function JournalPanel() {
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Field notes");
  const [excerpt, setExcerpt] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [published, setPublished] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/posts");
      setPosts(asArray<PostRow>(data.posts));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditingId("");
    setTitle("");
    setSlug("");
    setCategory("Field notes");
    setExcerpt("");
    setBody("");
    setImage("");
    setPublished(false);
  };

  const edit = (post: PostRow) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setExcerpt(post.excerpt || "");
    setBody(post.body);
    setImage(post.image || "");
    setPublished(post.published);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = { title, slug, category, excerpt, body, image, published };
    try {
      if (editingId) {
        await requestJson(`/api/admin/posts/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/posts", payload);
      }
      reset();
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (post: PostRow) => {
    try {
      await requestJson(`/api/admin/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !post.published }),
      });
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    }
  };

  return (
    <section>
      <SectionTitle
        title="Journal"
        hint="Field notes written here appear on the public journal"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <form onSubmit={save} className="border border-border p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="label-caps text-muted-foreground">
              {editingId ? "Editing entry" : "New entry"}
            </p>
            {editingId && (
              <button type="button" onClick={reset} className="label-caps underline underline-offset-4 text-muted-foreground">
                Cancel
              </button>
            )}
          </div>
          <label htmlFor="post-title" className="label-caps mb-2 mt-4 block">Title</label>
          <input
            id="post-title"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClass}
            placeholder="The long wait at Silale"
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="post-category" className="label-caps mb-2 block">Category</label>
              <input
                id="post-category"
                maxLength={60}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="post-slug" className="label-caps mb-2 block">URL slug</label>
              <input
                id="post-slug"
                maxLength={120}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className={fieldClass}
                placeholder="auto from title"
              />
            </div>
          </div>
          <label htmlFor="post-excerpt" className="label-caps mb-2 mt-4 block">Standfirst</label>
          <textarea
            id="post-excerpt"
            rows={2}
            maxLength={400}
            value={excerpt}
            onChange={(event) => setExcerpt(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="One or two lines shown on the journal index."
          />
          <label htmlFor="post-body" className="label-caps mb-2 mt-4 block">Story</label>
          <textarea
            id="post-body"
            required
            rows={12}
            maxLength={20000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder={"Write the field note…\n\nUse ## for a section heading and > for a pull quote."}
          />
          <div className="mt-4">
            <ImageField id="post-image" value={image} onChange={setImage} />
          </div>
          <label className="mt-5 flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={published}
              onChange={(event) => setPublished(event.target.checked)}
              className="size-4 accent-foreground"
            />
            Publish on the website immediately
          </label>
          <button type="submit" disabled={saving} className={`${btnPrimary} mt-5 w-full`}>
            {saving ? "Saving…" : editingId ? "Save changes" : published ? "Publish entry" : "Save draft"}
          </button>
        </form>

        <div>
          <p className="label-caps text-muted-foreground">Entries</p>
          {loading && <p className="mt-3 label-caps text-muted-foreground">Loading…</p>}
          <ul className="mt-2 border border-border">
            {!loading && posts.length === 0 && (
              <li className="px-4 py-8 text-sm text-muted-foreground">
                No entries yet. Write the first field note on the left.
              </li>
            )}
            {posts.map((post) => (
              <li key={post.id} className="border-b border-border px-4 py-4 last:border-b-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="max-w-sm">
                    <p className="font-display text-xl leading-tight">{post.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {post.category} · {fmtDate(post.published_at || post.created_at)} ·{" "}
                      {post.published ? "published" : "draft"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {post.published && (
                      <Link
                        to={`/journal/${post.slug}`}
                        className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        View <ExternalLink className="size-3" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => edit(post)}
                      className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePublished(post)}
                      className="label-caps text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      {post.published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function SafarisPanel() {
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [requests, setRequests] = useState<SafariRequestRow[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [price, setPrice] = useState("0");
  const [deposit, setDeposit] = useState("");
  const [seats, setSeats] = useState("8");
  const [status, setStatus] = useState("open");
  const [description, setDescription] = useState("");
  const [itinerary, setItinerary] = useState("");
  const [image, setImage] = useState("");
  const [busyRequest, setBusyRequest] = useState("");

  const load = useCallback(async () => {
    try {
      const [groupData, requestData] = await Promise.all([
        requestJson("/api/admin/safari-groups"),
        requestJson("/api/admin/safari-requests"),
      ]);
      setGroups(asArray<GroupRow>(groupData.groups));
      setRequests(asArray<SafariRequestRow>(requestData.requests));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditingId("");
    setTitle("");
    setSlug("");
    setDestination("");
    setStartDate("");
    setEndDate("");
    setPrice("0");
    setDeposit("");
    setSeats("8");
    setStatus("open");
    setDescription("");
    setItinerary("");
    setImage("");
  };

  const edit = (group: GroupRow) => {
    setEditingId(group.id);
    setTitle(group.title);
    setSlug(group.slug);
    setDestination(group.destination);
    setStartDate(group.start_date);
    setEndDate(group.end_date);
    setPrice(String(group.price));
    setDeposit(group.deposit === null ? "" : String(group.deposit));
    setSeats(String(group.seats));
    setStatus(group.status);
    setDescription(group.description);
    setItinerary(group.itinerary || "");
    setImage(group.image || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      title, slug, destination,
      start_date: startDate,
      end_date: endDate,
      price: Number(price),
      deposit: deposit === "" ? null : Number(deposit),
      seats: Number(seats),
      status, description, itinerary, image,
    };
    try {
      if (editingId) {
        await requestJson(`/api/admin/safari-groups/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/safari-groups", payload);
      }
      reset();
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const setRequestStatus = async (id: string, next: string) => {
    setBusyRequest(id);
    try {
      await requestJson(`/api/admin/safari-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      setRequests((current) => current.map((request) => (request.id === id ? { ...request, status: next } : request)));
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyRequest("");
    }
  };

  const groupTitle = (id: string) => groups.find((group) => group.id === id)?.title || "Safari group";

  return (
    <section>
      <SectionTitle
        title="Safari groups"
        hint="Post departures and confirm the people who request a place"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <div className="grid gap-8 xl:grid-cols-[1fr_0.9fr]">
        <form onSubmit={save} className="border border-border p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="label-caps text-muted-foreground">{editingId ? "Editing departure" : "New departure"}</p>
            {editingId && (
              <button type="button" onClick={reset} className="label-caps underline underline-offset-4 text-muted-foreground">
                Cancel
              </button>
            )}
          </div>
          <label htmlFor="group-title" className="label-caps mb-2 mt-4 block">Title</label>
          <input
            id="group-title"
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClass}
            placeholder="Tarangire in the dry season"
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="group-destination" className="label-caps mb-2 block">Destination</label>
              <input
                id="group-destination"
                required
                maxLength={120}
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                className={fieldClass}
                placeholder="Tarangire National Park"
              />
            </div>
            <div>
              <label htmlFor="group-slug" className="label-caps mb-2 block">URL slug</label>
              <input
                id="group-slug"
                maxLength={120}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className={fieldClass}
                placeholder="auto from title"
              />
            </div>
            <div>
              <label htmlFor="group-start" className="label-caps mb-2 block">Starts</label>
              <input id="group-start" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-end" className="label-caps mb-2 block">Ends</label>
              <input id="group-end" type="date" required value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-price" className="label-caps mb-2 block">Price per person (USD)</label>
              <input id="group-price" type="number" min={0} required value={price} onChange={(event) => setPrice(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-deposit" className="label-caps mb-2 block">Deposit (USD)</label>
              <input id="group-deposit" type="number" min={0} value={deposit} onChange={(event) => setDeposit(event.target.value)} className={fieldClass} placeholder="optional" />
            </div>
            <div>
              <label htmlFor="group-seats" className="label-caps mb-2 block">Places</label>
              <input id="group-seats" type="number" min={1} max={40} required value={seats} onChange={(event) => setSeats(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="group-status" className="label-caps mb-2 block">Status</label>
              <select id="group-status" value={status} onChange={(event) => setStatus(event.target.value)} className={fieldClass}>
                <option value="open">Open for requests</option>
                <option value="full">Full</option>
                <option value="closed">Closed / hidden</option>
              </select>
            </div>
          </div>
          <label htmlFor="group-description" className="label-caps mb-2 mt-4 block">Description</label>
          <textarea
            id="group-description"
            required
            rows={5}
            maxLength={4000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="What the trip is, who it suits, what is included."
          />
          <label htmlFor="group-itinerary" className="label-caps mb-2 mt-4 block">Itinerary</label>
          <textarea
            id="group-itinerary"
            rows={5}
            maxLength={8000}
            value={itinerary}
            onChange={(event) => setItinerary(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder={"One stop per line, e.g.\nDay 1 | Arusha to Tarangire | Afternoon game drive…"}
          />
          <div className="mt-4">
            <ImageField id="group-image" value={image} onChange={setImage} />
          </div>
          <button type="submit" disabled={saving} className={`${btnPrimary} mt-5 w-full`}>
            {saving ? "Saving…" : editingId ? "Save departure" : "Post departure"}
          </button>
        </form>

        <div className="space-y-8">
          <div>
            <p className="label-caps text-muted-foreground">Departures</p>
            <ul className="mt-2 border border-border">
              {groups.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">No departures yet.</li>
              )}
              {groups.map((group) => (
                <li key={group.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0">
                  <div>
                    <p className="font-display text-lg leading-tight">{group.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {group.start_date} → {group.end_date} · {group.status} ·{" "}
                      {group.seatsTaken}/{group.seats} taken
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <Link
                      to={`/safaris/${group.slug}`}
                      className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      View <ExternalLink className="size-3" />
                    </Link>
                    <button type="button" onClick={() => edit(group)} className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                      <Pencil className="size-3" /> Edit
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="label-caps text-muted-foreground">Place requests</p>
            <ul className="mt-2 border border-border">
              {requests.length === 0 && (
                <li className="px-4 py-6 text-sm text-muted-foreground">No requests yet.</li>
              )}
              {requests.map((request) => (
                <li key={request.id} className="border-b border-border px-4 py-4 last:border-b-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-lg leading-tight">{request.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {groupTitle(request.group_id)} · {request.party_size} guest{request.party_size === 1 ? "" : "s"} · {fmtDate(request.created_at)}
                      </p>
                    </div>
                    <select
                      value={request.status}
                      disabled={busyRequest === request.id}
                      onChange={(event) => void setRequestStatus(request.id, event.target.value)}
                      className="border border-border bg-background px-2 py-1.5 text-xs"
                      aria-label={`Status for ${request.name}`}
                    >
                      <option value="new">New</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="declined">Declined</option>
                    </select>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {request.email} · {request.phone}
                  </p>
                  {request.message && (
                    <p className="mt-2 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
                      {request.message}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-3">
                    <a
                      href={`mailto:${request.email}?subject=${encodeURIComponent(`Your safari request — ${groupTitle(request.group_id)}`)}`}
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      Email
                    </a>
                    <a
                      href={waLink(request.phone, `Hello ${request.name}, about your safari request for ${groupTitle(request.group_id)}…`)}
                      target="_blank"
                      rel="noreferrer"
                      className="label-caps underline underline-offset-4 text-muted-foreground hover:text-foreground"
                    >
                      WhatsApp
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function InvoicesPanel() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/invoices");
      setInvoices(asArray<InvoiceRow>(data.invoices));
      setError("");
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    setBusyId(id);
    try {
      await requestJson(`/api/admin/invoices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setInvoices((current) => current.map((invoice) => (invoice.id === id ? { ...invoice, status } : invoice)));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusyId("");
    }
  };

  return (
    <section>
      <SectionTitle
        title="Invoices"
        hint="Every order receives an invoice automatically"
      />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {invoices.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">
          No invoices yet. They are issued automatically when an order is placed.
        </p>
      )}
      <div className="overflow-x-auto border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="label-caps px-4 py-3 text-muted-foreground">Invoice</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Customer</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Issued</th>
              <th className="label-caps px-4 py-3 text-right text-muted-foreground">Total</th>
              <th className="label-caps px-4 py-3 text-muted-foreground">Status</th>
              <th className="label-caps px-4 py-3 text-right text-muted-foreground">Open</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id} className="border-b border-border last:border-b-0">
                <td className="px-4 py-3 font-medium">{invoice.invoice_number}</td>
                <td className="px-4 py-3">
                  <p>{invoice.customer_name}</p>
                  <p className="text-xs text-muted-foreground">{invoice.email}</p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{fmtDate(invoice.issued_at)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.total)}</td>
                <td className="px-4 py-3">
                  <select
                    value={invoice.status}
                    disabled={busyId === invoice.id}
                    onChange={(event) => void setStatus(invoice.id, event.target.value)}
                    className="border border-border bg-background px-2 py-1.5 text-xs"
                    aria-label={`Status for ${invoice.invoice_number}`}
                  >
                    {["issued", "sent", "paid", "void"].map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/invoice/${invoice.invoice_number}`}
                    className="label-caps inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                  >
                    View <ExternalLink className="size-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function NewsPanel() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [sent, setSent] = useState<{ recipients: string[]; count: number; subject: string; body: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/campaigns");
      setCampaigns(asArray<CampaignRow>(data.campaigns));
      setOwnerEmail(String(data.ownerEmail ?? ""));
    } catch (err) {
      setError((err as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSent(null);
    try {
      const data = await postJson("/api/admin/campaigns", { subject, body: message });
      const recipients = asArray<string>(data.recipients);
      const campaign = data.campaign as CampaignRow | null;
      setSent({
        recipients,
        count: campaign?.recipient_count ?? recipients.length,
        subject,
        body: message,
      });
      setSubject("");
      setMessage("");
      await load();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const mailto = sent && sent.recipients.length
    ? `mailto:${ownerEmail}?bcc=${encodeURIComponent(sent.recipients.join(","))}&subject=${encodeURIComponent(sent.subject)}&body=${encodeURIComponent(sent.body)}`
    : "";

  return (
    <section>
      <SectionTitle
        title="Offers & news"
        hint="Write once, then send to contacts who opted in"
      />
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <form onSubmit={create} className="border border-border p-5">
          <label htmlFor="news-subject" className="label-caps mb-2 block">Subject</label>
          <input
            id="news-subject"
            required
            maxLength={200}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className={fieldClass}
            placeholder="New prints from Tarangire — and a lens offer"
          />
          <label htmlFor="news-body" className="label-caps mb-2 mt-5 block">Message</label>
          <textarea
            id="news-body"
            required
            rows={8}
            maxLength={5000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className={`${fieldClass} h-auto resize-y py-3`}
            placeholder="Write the offer or news for your contacts…"
          />
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full`}>
            {busy ? "Preparing…" : "Prepare mailing"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Only contacts who ticked the offers box are included. Delivery opens
            your email app with the opted-in addresses in BCC, so nothing is sent
            without you pressing send.
          </p>
        </form>

        <div>
          {sent && (
            <div className="mb-6 border border-border bg-secondary/60 p-5">
              <p className="label-caps text-foreground">Mailing ready</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {sent.count === 0
                  ? "No contacts have opted in yet, so there is nothing to send."
                  : `${sent.count} opted-in contact${sent.count === 1 ? "" : "s"} in this mailing.`}
              </p>
              {sent.count > 0 && (
                <>
                  {mailto && (
                    <a href={mailto} className={`${btnPrimary} mt-4 inline-flex`}>
                      Open email draft
                    </a>
                  )}
                  <p className="mt-3 break-words text-xs leading-relaxed text-muted-foreground">
                    BCC: {sent.recipients.join(", ")}
                    {sent.count > sent.recipients.length ? ` +${sent.count - sent.recipients.length} more` : ""}
                  </p>
                </>
              )}
            </div>
          )}

          <p className="label-caps text-muted-foreground">Previously prepared</p>
          <ul className="mt-2 border border-border">
            {campaigns.length === 0 && (
              <li className="px-4 py-6 text-sm text-muted-foreground">No mailings prepared yet.</li>
            )}
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="border-b border-border px-4 py-3 last:border-b-0">
                <p className="text-sm font-medium">{campaign.subject}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmtDate(campaign.created_at)} · {campaign.recipient_count} recipients · {campaign.status.replaceAll("_", " ")}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function AlertsPanel({ me }: { me: Me }) {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [ownerEmail, setOwnerEmail] = useState(me.email);
  const [whatsapp, setWhatsapp] = useState(me.whatsapp);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/admin/alerts");
        setAlerts(asArray<AlertRow>(data.alerts));
        setOwnerEmail(String(data.ownerEmail ?? me.email));
        setWhatsapp(String(data.whatsapp ?? me.whatsapp));
      } catch (err) {
        setError((err as ApiError).message);
      }
    };
    void load();
  }, [me.email, me.whatsapp]);

  return (
    <section>
      <SectionTitle
        title="Alerts"
        hint={`Push each alert to +${whatsapp} or ${ownerEmail}`}
      />
      <p className="mb-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Every order, inquiry and chat message creates an alert here. Use the
        WhatsApp button to open the message ready to send to the studio number,
        or email it to the alert address.
      </p>
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {alerts.length === 0 && (
        <p className="border border-border px-4 py-8 text-sm text-muted-foreground">No alerts yet.</p>
      )}
      <ul className="border border-border">
        {alerts.map((alert) => (
          <li key={alert.id} className="border-b border-border px-4 py-4 last:border-b-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="label-caps text-muted-foreground">{alert.kind} · {fmtTime(alert.created_at)}</p>
                <p className="mt-1 text-sm font-medium">{alert.subject}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{alert.body}</p>
              </div>
              <div className="flex flex-col gap-2 text-right">
                <a
                  href={waLink(whatsapp, `${alert.subject}\n\n${alert.body}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="label-caps border border-border px-3 py-2 hover:bg-secondary"
                >
                  WhatsApp
                </a>
                <a
                  href={`mailto:${ownerEmail}?subject=${encodeURIComponent(alert.subject)}&body=${encodeURIComponent(alert.body)}`}
                  className="label-caps border border-border px-3 py-2 hover:bg-secondary"
                >
                  Email
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
