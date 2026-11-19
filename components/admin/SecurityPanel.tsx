import { useCallback, useEffect, useState } from "react";
import { Ban, EyeOff, Gauge, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { ApiError, requestJson, studioPost } from "@/lib/api";
import { fieldClass } from "@/lib/styles";

type SecurityEvent = {
  id: string;
  kind: string;
  route: string;
  method: string;
  ip: string | null;
  ua: string;
  detail: string;
  severity: string;
  createdAt: string;
};

type BlockRow = {
  id: string;
  ip: string;
  note: string;
  createdAt: string;
  expiresAt: string;
  active: boolean;
};

type Settings = {
  overlay_enabled: boolean;
  overlay_text: string;
  overlay_opacity: number;
  rate_limit_enabled: boolean;
  log_retention_days: number;
};

type SecurityData = {
  ready: boolean;
  lastError: string | null;
  summary: {
    events24h: number;
    rateLimited24h: number;
    blocked24h: number;
    botLike24h: number;
    unique24h: number;
    pruned: number;
  };
  topRoutes: { route: string; count: number }[];
  events: SecurityEvent[];
  blocks: BlockRow[];
  settings: Settings;
  photos: { count: number; totalBytes: number; maxEdge: number };
};

const kindTone: Record<string, string> = {
  rate_limited: "border-amber-500/50 text-amber-700",
  blocked: "border-red-500/50 text-red-700",
  bot_like: "border-border text-muted-foreground",
  admin_action: "border-champagne/60 text-champagne",
};

function when(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function mb(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SecurityPanel() {
  const [data, setData] = useState<SecurityData | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [block, setBlock] = useState({ ip: "", hours: "24", note: "" });

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = (await requestJson("/api/admin/security")) as unknown as SecurityData;
      setData(payload);
      setSettings(payload.settings);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Security data could not load.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSettings() {
    if (!settings) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await studioPost("/api/admin/security/settings", settings);
      setMessage("Security settings saved.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Settings could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function createBlock() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await studioPost("/api/admin/security/blocks", {
        ip: block.ip,
        hours: Number.parseInt(block.hours, 10) || 24,
        note: block.note,
      });
      setMessage(`Network blocked for ${block.hours} hours.`);
      setBlock({ ip: "", hours: "24", note: "" });
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "The network could not be blocked.");
    } finally {
      setBusy(false);
    }
  }

  async function removeBlock(id: string) {
    setBusy(true);
    try {
      await studioPost("/api/admin/security/blocks/remove", { id });
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "The block could not be lifted.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div className="border border-border px-6 py-8">
        <p className="text-sm text-muted-foreground">{error || "Loading security data…"}</p>
        {error && (
          <button type="button" onClick={() => void load()} className="label-caps mt-4 border border-border px-4 py-2">
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!data.ready && (
        <div className="border border-amber-500/50 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <p className="label-caps">Migration pending</p>
          <p className="mt-2 leading-relaxed">
            The security tables are not in the database yet ({data.lastError || "no response"}). The site keeps
            working and the protection falls back to allow-all. Apply <code>schema/security.sql</code> through
            the Sites migration, deploy the Function and reload this page.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void load()}
          className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 hover:bg-secondary"
        >
          <RefreshCw className="size-3.5" strokeWidth={1.5} /> Refresh
        </button>
        {message && <span className="text-sm text-forest">{message}</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Events 24h", value: data.summary.events24h, icon: ShieldCheck },
          { label: "Rate limited", value: data.summary.rateLimited24h, icon: Gauge },
          { label: "Blocked hits", value: data.summary.blocked24h, icon: Ban },
          { label: "Automated UA", value: data.summary.botLike24h, icon: ShieldAlert },
          { label: "Networks 24h", value: data.summary.unique24h, icon: EyeOff },
          { label: "Protected images", value: data.photos.count, icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="border border-border px-4 py-4">
              <Icon className="size-4 text-muted-foreground" strokeWidth={1.5} />
              <p className="mt-3 font-display text-2xl tabular-nums">{item.value}</p>
              <p className="label-caps mt-1 text-muted-foreground">{item.label}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="border border-border p-5">
          <h2 className="font-display type-card">Image delivery</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {data.photos.count} previews are published, totalling {mb(data.photos.totalBytes)}, capped at{" "}
            {data.photos.maxEdge} px on the long edge. Each carries a tiled visible watermark and copyright
            metadata. The clean master files are not part of the website build.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Static previews cannot be gated on this host; protection relies on the baked watermark, the size
            cap and these API controls. A private bucket with short-lived signed URLs needs the Sites Storage
            capability.
          </p>
        </section>

        <section className="border border-border p-5">
          <h2 className="font-display type-card">Watermark & retention</h2>
          {settings && (
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void saveSettings();
              }}
            >
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={settings.overlay_enabled}
                  onChange={(event) => setSettings({ ...settings, overlay_enabled: event.target.checked })}
                  className="mt-1"
                />
                <span>
                  Show an extra translucent mark over the enlarged gallery view. The baked watermark on every
                  preview stays on regardless.
                </span>
              </label>
              <label className="block text-sm">
                <span className="label-caps text-muted-foreground">Overlay text</span>
                <input
                  className={`${fieldClass} mt-2`}
                  value={settings.overlay_text}
                  maxLength={120}
                  onChange={(event) => setSettings({ ...settings, overlay_text: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-sm">
                  <span className="label-caps text-muted-foreground">Opacity %</span>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    className={`${fieldClass} mt-2`}
                    value={settings.overlay_opacity}
                    onChange={(event) =>
                      setSettings({ ...settings, overlay_opacity: Number.parseInt(event.target.value, 10) || 16 })
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="label-caps text-muted-foreground">Log retention (days)</span>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    className={`${fieldClass} mt-2`}
                    value={settings.log_retention_days}
                    onChange={(event) =>
                      setSettings({ ...settings, log_retention_days: Number.parseInt(event.target.value, 10) || 30 })
                    }
                  />
                </label>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={settings.rate_limit_enabled}
                  onChange={(event) => setSettings({ ...settings, rate_limit_enabled: event.target.checked })}
                  className="mt-1"
                />
                <span>Enforce API rate limits and network blocks.</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="label-caps border border-forest bg-forest px-5 py-2.5 text-ivory hover:bg-forest-hover disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save settings"}
              </button>
            </form>
          )}
        </section>
      </div>

      <section className="border border-border p-5">
        <h2 className="font-display type-card">Blocked networks</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Addresses are hashed before storage; the studio never keeps raw visitor addresses. Blocks expire
          automatically and a signed-in studio session always bypasses them. Never block private ranges.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1.2fr_0.5fr_1.3fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            void createBlock();
          }}
        >
          <input
            className={fieldClass}
            placeholder="Visitor IP address"
            value={block.ip}
            onChange={(event) => setBlock({ ...block, ip: event.target.value })}
            required
          />
          <input
            className={fieldClass}
            type="number"
            min={1}
            max={720}
            value={block.hours}
            onChange={(event) => setBlock({ ...block, hours: event.target.value })}
            aria-label="Hours"
          />
          <input
            className={fieldClass}
            placeholder="Note (optional)"
            maxLength={120}
            value={block.note}
            onChange={(event) => setBlock({ ...block, note: event.target.value })}
          />
          <button
            type="submit"
            disabled={busy || !block.ip}
            className="label-caps border border-forest bg-forest px-5 py-2.5 text-ivory hover:bg-forest-hover disabled:opacity-50"
          >
            Block
          </button>
        </form>
        {data.blocks.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No networks are blocked.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {data.blocks.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span className="font-mono text-xs">{row.ip}</span>
                <span className="text-muted-foreground">
                  {row.note || "No note"} · {row.active ? "until" : "expired"} {when(row.expiresAt)}
                </span>
                <button
                  type="button"
                  onClick={() => void removeBlock(row.id)}
                  disabled={busy}
                  className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-1.5 hover:bg-secondary disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.5} /> Lift
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <section className="border border-border p-5">
          <h2 className="font-display type-card">Most requested routes</h2>
          {data.topRoutes.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No flagged traffic in the last 24 hours.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {data.topRoutes.map((row) => (
                <li key={row.route} className="flex items-center justify-between gap-3 border-b border-border pb-2">
                  <span className="truncate font-mono text-xs">{row.route}</span>
                  <span className="tabular-nums text-muted-foreground">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-border p-5">
          <h2 className="font-display type-card">Recent security events</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Kept for {data.settings.log_retention_days} days. Only the route, time, a short browser string and a
            hashed network address are recorded.
          </p>
          {data.events.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Nothing has been flagged yet.</p>
          ) : (
            <div className="mt-4 max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="pb-2 font-normal">When</th>
                    <th className="pb-2 font-normal">Type</th>
                    <th className="pb-2 font-normal">Route</th>
                    <th className="pb-2 font-normal">Network</th>
                    <th className="pb-2 font-normal">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((row) => (
                    <tr key={row.id} className="border-t border-border align-top">
                      <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">{when(row.createdAt)}</td>
                      <td className="py-2 pr-3">
                        <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wide ${kindTone[row.kind] || "border-border text-muted-foreground"}`}>
                          {row.kind.replace("_", " ")}
                        </span>
                      </td>
                      <td className="max-w-[16rem] truncate py-2 pr-3 font-mono">{row.method} {row.route}</td>
                      <td className="py-2 pr-3 font-mono text-muted-foreground">{row.ip || "—"}</td>
                      <td className="max-w-[18rem] py-2 text-muted-foreground">
                        {row.detail || row.ua || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
