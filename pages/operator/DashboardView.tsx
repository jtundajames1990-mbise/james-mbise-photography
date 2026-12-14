import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CircleDollarSign,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import { loadDashboard, loadNotifications, markNotificationRead } from "@/lib/operator-client";
import type { DashboardData, Notification, Session } from "@/lib/operator-types";
import { StatusPill, btnGhost, btnOutlineLight, EmptyState, SectionHeading, Spinner, Stat } from "@/components/operator/ui";
import { dateRange, money, percent, timeAgo } from "@/lib/operator-format";

export function DashboardView({ session }: { session: Session }) {
  const { navigate } = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [dashboard, notices] = await Promise.all([loadDashboard(), loadNotifications()]);
      setData(dashboard as unknown as DashboardData);
      setNotifications(notices.notifications || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The desk could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unread = notifications.filter((item) => item.status === "ready");
  const currency = data?.currency || session.operator?.settings.currency || "USD";

  if (loading) return <Spinner label="Reading the desk" />;
  if (error) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="The desk could not be loaded"
          body={error}
          action={<button type="button" className={btnOutlineLight} onClick={() => void load()}><RefreshCw className="size-4" /> Try again</button>}
        />
      </div>
    );
  }
  if (!data) return null;

  const counts = data.counts;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="label-caps text-gold-ink">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
          <h1 className="font-display type-page mt-2">Your desk.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {session.operator?.companyName}. Live figures from your itineraries,
            proposals and bookings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => setNotificationsOpen((open) => !open)}>
            <Bell className="size-4" />
            Notices{unread.length ? ` (${unread.length})` : ""}
          </button>
          <Link to="/operator/itineraries" className="inline-flex h-11 items-center gap-2 border border-forest bg-forest px-5 label-caps text-ivory hover:bg-forest-hover">
            <Plus className="size-4" /> New itinerary
          </Link>
        </div>
      </div>

      {notificationsOpen ? (
        <div className="border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="label-caps text-muted-foreground">Desk notices</p>
            <button type="button" className={btnGhost} onClick={() => void loadNotifications().then((result) => setNotifications(result.notifications || []))}>
              <RefreshCw className="size-3.5" /> Refresh
            </button>
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted-foreground">No notices yet. Issued proposals, client replies and payment reminders appear here.</p>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.slice(0, 12).map((notice) => (
                <li key={notice.id} className={`flex flex-wrap items-start justify-between gap-3 px-4 py-4 ${notice.status === "ready" ? "bg-forest/[0.03]" : ""}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{notice.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{notice.body}</p>
                    <p className="label-caps mt-2 text-muted-foreground/70">{timeAgo(notice.createdAt)}</p>
                  </div>
                  <div className="flex gap-2">
                    {notice.referenceType === "itinerary" && notice.referenceId ? (
                      <button type="button" className={btnGhost} onClick={() => { navigate(`/operator/itineraries/${notice.referenceId}`); }}>
                        Open
                      </button>
                    ) : null}
                    {notice.referenceType === "booking" && notice.referenceId ? (
                      <button type="button" className={btnGhost} onClick={() => { navigate(`/operator/bookings?open=${notice.referenceId}`); }}>
                        Booking
                      </button>
                    ) : null}
                    {notice.status === "ready" ? (
                      <button type="button" className={btnGhost} onClick={async () => {
                        await markNotificationRead(notice.id).catch(() => undefined);
                        setNotifications((current) => current.map((item) => item.id === notice.id ? { ...item, status: "read" } : item));
                      }}>
                        Mark read
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Quoted revenue" value={money(counts.quotedRevenue, currency)} detail="Latest issued version per itinerary" accent />
        <Stat label="Confirmed bookings" value={String(counts.confirmedBookings)} detail={`${percent(counts.conversion)} proposal conversion`} />
        <Stat label="Upcoming trips" value={String(counts.upcoming)} detail="Confirmed departures ahead" />
        <Stat label="Proposals sent" value={String(counts.proposalsSent)} detail={`${counts.clientApproved} accepted`} />
        <Stat label="Pending payments" value={String(counts.pendingPayments)} detail="Bookings with a balance due" />
        <Stat label="Itineraries" value={String(counts.itineraries)} detail={`${counts.drafts} draft · ${counts.ready} ready`} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { to: "/operator/itineraries", icon: FileText, title: "Create itinerary", body: "Start a new trip from a blank page." },
          { to: "/operator/itineraries?status=issued", icon: Layers, title: "Sent proposals", body: "Review issued versions and client replies." },
          { to: "/operator/clients", icon: Users, title: "Manage clients", body: "Keep contacts ready for the next proposal." },
          { to: "/operator/bookings", icon: CalendarDays, title: "Bookings", body: "Record deposits and move trips forward." },
        ].map((item) => (
          <Link key={item.title} to={item.to} className="group border border-border bg-white p-5 transition-colors hover:border-forest">
            <item.icon className="size-5 text-gold-ink" strokeWidth={1.4} />
            <p className="font-display mt-4 text-xl text-foreground">{item.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            <span className="label-caps mt-4 inline-flex items-center gap-2 text-forest">
              Open <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>

      <section>
        <SectionHeading
          eyebrow="Recently edited"
          title="The working list"
          action={<Link to="/operator/itineraries" className="label-caps inline-flex items-center gap-2 border-b border-foreground pb-1">All itineraries <ArrowRight className="size-3.5" /></Link>}
        />
        {data.recent.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="No itineraries yet"
              body="Create the first trip and the desk will start counting drafts, proposals and bookings."
              action={<Link to="/operator/itineraries" className="inline-flex h-11 items-center gap-2 border border-forest bg-forest px-5 label-caps text-ivory"><Plus className="size-4" /> Create itinerary</Link>}
            />
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto border border-border bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {["Reference", "Trip", "Client", "Dates", "Value", "Status", ""].map((head) => (
                    <th key={head} className="label-caps px-4 py-3 text-muted-foreground">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recent.map((trip) => (
                  <tr key={trip.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{trip.reference}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{trip.title}</p>
                      <p className="text-xs text-muted-foreground">{trip.destinations.slice(0, 3).join(" · ") || `${trip.daysCount} days`}</p>
                    </td>
                    <td className="px-4 py-3">{trip.clientName || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dateRange(trip.startDate, trip.endDate)}</td>
                    <td className="px-4 py-3 tabular-nums">{money(trip.clientTotal, trip.currency)}</td>
                    <td className="px-4 py-3"><StatusPill status={trip.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/operator/itineraries/${trip.id}`} className="label-caps inline-flex items-center gap-1.5 text-forest">
                        Edit <ArrowRight className="size-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <CircleDollarSign className="size-4 text-gold-ink" />
        Figures come from your own stored records. Quoted revenue counts the latest issued
        version of each itinerary and never includes drafts.
      </div>
    </div>
  );
}
