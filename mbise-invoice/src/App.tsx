import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  FileText,
  LayoutDashboard,
  Plus,
  Settings2,
  Users,
} from "lucide-react";
import {
  ACCENTS,
  addDaysISO,
  loadWorkspace,
  navigate,
  persistWorkspace,
  resetWorkspace as freshWorkspace,
  suggestNumber,
  todayISO,
  uid,
  WorkspaceContext,
  type Client,
  type Invoice,
  type Settings,
  type Workspace,
  type WorkspaceApi,
} from "./store";
import { BrandLockup } from "./ui";
import { Overview } from "./views/Overview";
import { InvoiceList } from "./views/InvoiceList";
import { Editor } from "./views/Editor";
import { Clients } from "./views/Clients";
import { SettingsView } from "./views/Settings";
import { Welcome } from "./views/Welcome";

function readRoute(): string {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw) return "/overview";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function useRoute(): string {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

const NAV = [
  { key: "overview", label: "Overview", path: "/overview", icon: LayoutDashboard },
  { key: "invoices", label: "Invoices", path: "/invoices", icon: FileText, match: "/invoices" },
  { key: "clients", label: "Clients", path: "/clients", icon: Users },
  { key: "settings", label: "Brand & settings", path: "/settings", icon: Settings2 },
];

function Sidebar({ route }: { route: string }) {
  const active = (item: (typeof NAV)[number]) => {
    if (item.key === "invoices") return route.startsWith("/invoices");
    return route === item.path || (item.key === "overview" && route === "/");
  };
  return (
    <aside className="sidebar">
      <div className="sidebar__top">
        <BrandLockup />
        <button type="button" className="btn btn--primary btn--sm sidebar__cta" onClick={() => navigate("/invoices/new")}>
          <Plus size={15} /> New invoice
        </button>
      </div>
      <nav className="nav" aria-label="Primary">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              className={`nav__item ${active(item) ? "nav__item--active" : ""}`}
              onClick={() => navigate(item.path)}
              aria-current={active(item) ? "page" : undefined}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="sidebar__foot">
        <p className="sidebar__note-title">Private by design</p>
        <p className="sidebar__note">
          Your ledger lives in this browser. Export a backup from Brand &amp; settings at any time.
        </p>
      </div>
    </aside>
  );
}

function Toast({ message }: { message: string }) {
  return (
    <div className="toast" role="status">
      <span className="toast__dot" aria-hidden="true" />
      {message}
    </div>
  );
}

function RoutedPage({ route }: { route: string }) {
  if (route === "/" || route === "/overview") return <Overview />;
  if (route === "/invoices") return <InvoiceList />;
  if (route === "/invoices/new") return <Editor key="new" />;
  if (route.startsWith("/invoices/edit/")) {
    const id = decodeURIComponent(route.slice("/invoices/edit/".length));
    return <Editor key={id} invoiceId={id} />;
  }
  if (route === "/clients") return <Clients />;
  if (route === "/settings") return <SettingsView />;
  return <Overview />;
}

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>(() => loadWorkspace());
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const route = useRoute();

  useEffect(() => {
    persistWorkspace(workspace);
  }, [workspace]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [route]);

  useEffect(() => {
    document.title = `${workspace.settings.businessName || "MBISE INVOICE"} — MBISE INVOICE`;
  }, [workspace.settings.businessName]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    setWorkspace((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  }, []);

  const saveInvoice = useCallback((invoice: Invoice) => {
    setWorkspace((current) => {
      const exists = current.invoices.some((entry) => entry.id === invoice.id);
      const invoices = exists
        ? current.invoices.map((entry) => (entry.id === invoice.id ? invoice : entry))
        : [...current.invoices, invoice];
      const digits = invoice.number.replace(/\D+/g, "");
      const numeric = digits ? Number(digits) : 0;
      const nextNumber = Number.isFinite(numeric)
        ? Math.max(current.settings.nextNumber, numeric + 1)
        : current.settings.nextNumber;
      return {
        ...current,
        invoices,
        settings: { ...current.settings, nextNumber },
      };
    });
  }, []);

  const removeInvoice = useCallback((id: string) => {
    setWorkspace((current) => ({
      ...current,
      invoices: current.invoices.filter((invoice) => invoice.id !== id),
    }));
  }, []);

  const duplicateInvoice = useCallback(
    (id: string): Invoice | null => {
      const source = workspace.invoices.find((invoice) => invoice.id === id);
      if (!source) return null;
      const now = new Date().toISOString();
      const issued = todayISO();
      const copy: Invoice = {
        ...JSON.parse(JSON.stringify(source)),
        id: uid("inv"),
        number: suggestNumber(workspace.settings, workspace.invoices),
        reference: "",
        status: "draft",
        issuedAt: issued,
        dueAt: addDaysISO(issued, workspace.settings.defaultTermsDays || 14),
        createdAt: now,
        updatedAt: now,
        paidAt: null,
      };
      copy.items = copy.items.map((item) => ({ ...item, id: uid("item") }));
      setWorkspace((current) => ({ ...current, invoices: [...current.invoices, copy] }));
      return copy;
    },
    [workspace],
  );

  const saveClient = useCallback((client: Client) => {
    setWorkspace((current) => {
      const exists = current.clients.some((entry) => entry.id === client.id);
      return {
        ...current,
        clients: exists
          ? current.clients.map((entry) => (entry.id === client.id ? client : entry))
          : [...current.clients, client],
      };
    });
  }, []);

  const removeClient = useCallback((id: string) => {
    setWorkspace((current) => ({
      ...current,
      clients: current.clients.filter((client) => client.id !== id),
    }));
  }, []);

  const replaceWorkspace = useCallback((next: Workspace) => {
    setWorkspace(next);
  }, []);

  const resetWorkspace = useCallback(() => {
    const fresh = freshWorkspace();
    fresh.settings.onboarded = true;
    setWorkspace(fresh);
  }, []);

  const api = useMemo<WorkspaceApi>(
    () => ({
      workspace,
      settings: workspace.settings,
      invoices: workspace.invoices,
      clients: workspace.clients,
      notify,
      saveSettings,
      saveInvoice,
      removeInvoice,
      duplicateInvoice,
      saveClient,
      removeClient,
      replaceWorkspace,
      resetWorkspace,
    }),
    [
      workspace,
      notify,
      saveSettings,
      saveInvoice,
      removeInvoice,
      duplicateInvoice,
      saveClient,
      removeClient,
      replaceWorkspace,
      resetWorkspace,
    ],
  );

  const accent = ACCENTS[workspace.settings.accent] ?? ACCENTS.forest;
  const themeStyle = {
    "--ui-accent": accent.ui,
    "--doc-accent": accent.doc,
    "--doc-accent-soft": accent.docSoft,
  } as CSSProperties;

  return (
    <WorkspaceContext.Provider value={api}>
      <div className="app" style={themeStyle}>
        <Sidebar route={route} />
        <main className="main" id="main-content">
          <RoutedPage route={route} />
        </main>
      </div>
      {!workspace.settings.onboarded && <Welcome />}
      {toast && <Toast key={toast.id} message={toast.message} />}
    </WorkspaceContext.Provider>
  );
}
