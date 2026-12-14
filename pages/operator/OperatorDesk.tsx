import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CalendarCheck,
  Compass,
  FileText,
  LayoutDashboard,
  LayoutTemplate,
  Library,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { firebaseSignOut } from "@/lib/firebase";
import { ApiError } from "@/lib/api";
import { loadNotifications, readSession } from "@/lib/operator-client";
import type { Session } from "@/lib/operator-types";
import { OperatorAccess, WorkspaceSetup } from "@/pages/operator/Access";
import { DashboardView } from "@/pages/operator/DashboardView";
import { ItinerariesView } from "@/pages/operator/ItinerariesView";
import { BuilderView } from "@/pages/operator/BuilderView";
import { ClientsView } from "@/pages/operator/ClientsView";
import { LibraryView } from "@/pages/operator/LibraryView";
import { TemplatesView } from "@/pages/operator/TemplatesView";
import { BookingsView } from "@/pages/operator/BookingsView";
import { SettingsView } from "@/pages/operator/SettingsView";
import { TeamView } from "@/pages/operator/TeamView";
import { AuditView } from "@/pages/operator/AuditView";
import { NotificationsView } from "@/pages/operator/NotificationsView";
import { Notice, btnOutlineLight } from "@/components/operator/ui";
import { labelize } from "@/lib/operator-format";

type NavItem = { to: string; label: string; icon: typeof FileText; show: boolean };

function DeskNav({ session, path }: { session: Session; path: string }) {
  const items: NavItem[] = [
    { to: "/operator", label: "Overview", icon: LayoutDashboard, show: true },
    { to: "/operator/itineraries", label: "Itineraries", icon: FileText, show: true },
    { to: "/operator/clients", label: "Clients", icon: Users, show: true },
    { to: "/operator/library", label: "Library", icon: Library, show: true },
    { to: "/operator/templates", label: "Templates", icon: LayoutTemplate, show: true },
    { to: "/operator/bookings", label: "Bookings", icon: CalendarCheck, show: true },
    { to: "/operator/settings", label: "Settings", icon: Settings, show: session.permissions?.manageSettings === true },
    { to: "/operator/team", label: "Team", icon: ShieldCheck, show: session.permissions?.manageTeam === true },
    { to: "/operator/audit", label: "Audit", icon: Search, show: session.permissions?.role === "owner" || session.permissions?.role === "manager" },
  ];
  return (
    <>
      {items.filter((item) => item.show).map((item) => {
        const active = item.to === "/operator" ? path === "/operator" : path.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={`flex items-center gap-3 border-l-2 px-4 py-3 text-sm transition-colors ${
              active
                ? "border-champagne bg-white font-semibold text-forest"
                : "border-transparent text-charcoal/70 hover:bg-white/60 hover:text-forest"
            }`}
          >
            <item.icon className="size-4" strokeWidth={1.6} />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export function OperatorDesk() {
  const { path } = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unread, setUnread] = useState(0);

  const boot = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await readSession();
      setSession(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The operator desk could not be reached. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void boot();
  }, [boot]);

  const refreshUnread = useCallback(async () => {
    if (!session || session.needsSetup) return;
    try {
      const data = await loadNotifications();
      setUnread(data.unread || 0);
    } catch {
      // Notices are supplementary; the desk remains usable.
    }
  }, [session]);

  useEffect(() => {
    void refreshUnread();
  }, [refreshUnread, path]);

  if (loading) {
    return (
      <main className="product-surface flex min-h-dvh items-center justify-center px-5" aria-busy="true">
        <div className="text-center">
          <span className="mx-auto block size-6 animate-spin rounded-full border-2 border-champagne border-t-transparent" />
          <p className="label-caps mt-4 text-muted-foreground">Opening the operator desk</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="product-surface flex min-h-dvh items-center justify-center px-5 py-16">
        <div className="w-full max-w-md border border-border bg-white p-7">
          <p className="label-caps text-gold-ink">Operator desk</p>
          <h1 className="font-display type-page mt-3">Could not open the desk.</h1>
          <div className="mt-5"><Notice tone="error">{error}</Notice></div>
          <div className="mt-6 flex gap-2">
            <button type="button" className={btnOutlineLight} onClick={() => void boot()}>Try again</button>
            <Link to="/" className="inline-flex h-11 items-center px-3 text-sm text-muted-foreground underline underline-offset-4">Back to the gallery</Link>
          </div>
        </div>
      </main>
    );
  }

  if (!session) return <OperatorAccess onReady={setSession} />;

  if (session.needsSetup) return <WorkspaceSetup session={session} onReady={setSession} />;

  const clean = path.replace(/\/+$/, "") || "/operator";
  const builderId = clean.startsWith("/operator/itineraries/") ? clean.slice("/operator/itineraries/".length).split("/")[0] : "";

  let page: React.ReactNode;
  if (clean === "/operator") page = <DashboardView session={session} />;
  else if (builderId) page = <BuilderView session={session} id={builderId} />;
  else if (clean === "/operator/itineraries") page = <ItinerariesView session={session} />;
  else if (clean === "/operator/clients") page = <ClientsView session={session} />;
  else if (clean === "/operator/library") page = <LibraryView session={session} />;
  else if (clean === "/operator/templates") page = <TemplatesView session={session} />;
  else if (clean === "/operator/bookings") page = <BookingsView session={session} />;
  else if (clean === "/operator/settings" && session.permissions?.manageSettings) page = <SettingsView session={session} onSession={setSession} />;
  else if (clean === "/operator/team" && session.permissions?.manageTeam) page = <TeamView session={session} />;
  else if (clean === "/operator/audit" && (session.permissions?.role === "owner" || session.permissions?.role === "manager")) page = <AuditView />;
  else if (clean === "/operator/notifications") page = <NotificationsView onUnreadChange={setUnread} />;
  else {
    page = (
      <div className="border border-dashed border-border bg-white px-6 py-16 text-center">
        <p className="font-display text-3xl text-forest">Nothing here.</p>
        <p className="mt-2 text-sm text-muted-foreground">That desk page does not exist or your role cannot open it.</p>
        <Link to="/operator" className={`${btnOutlineLight} mt-6`}>Back to overview</Link>
      </div>
    );
  }

  return (
    <div className="product-surface flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-ivory/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/operator" className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center border border-forest/30 text-forest">
              <Compass className="size-4.5" strokeWidth={1.4} />
            </span>
            <span className="min-w-0">
              <span className="label-caps block text-muted-foreground">Operator desk</span>
              <span className="font-display block truncate text-lg leading-tight text-forest">
                {session.operator?.companyName || "Your workspace"}
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link to="/operator/notifications" className="relative inline-flex h-10 items-center gap-2 border border-border bg-white px-3 text-xs font-semibold uppercase tracking-[0.12em] text-charcoal/70 hover:border-forest hover:text-forest">
              <Bell className="size-4" />
              <span className="hidden sm:inline">Notices</span>
              {unread ? <span className="grid min-w-5 place-items-center rounded-full bg-forest px-1.5 py-0.5 text-[0.62rem] text-ivory">{unread > 99 ? "99+" : unread}</span> : null}
            </Link>
            <Link to="/" className="hidden h-10 items-center px-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground hover:text-forest sm:inline-flex">
              Gallery
            </Link>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 border border-border bg-white px-3 text-xs font-semibold uppercase tracking-[0.12em] text-charcoal/70 hover:border-forest hover:text-forest"
              onClick={async () => {
                await firebaseSignOut();
                setSession(null);
              }}
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-border bg-secondary/40 lg:block">
          <nav className="sticky top-16 py-4" aria-label="Operator desk">
            <DeskNav session={session} path={clean} />
            <div className="mt-6 border-t border-border px-4 pt-4 text-xs leading-relaxed text-muted-foreground">
              <p className="truncate">{session.identity.email}</p>
              <p className="label-caps mt-1 text-gold-ink">{labelize(session.permissions?.role || "viewer")}</p>
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          <nav className="mb-5 flex gap-1 overflow-x-auto border border-border bg-white p-1 lg:hidden" aria-label="Operator desk">
            <DeskNav session={session} path={clean} />
          </nav>
          {page}
        </main>
      </div>
    </div>
  );
}
