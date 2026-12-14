import { useEffect, useState } from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import { loadNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/operator-client";
import type { Notification } from "@/lib/operator-types";
import { EmptyState, Notice, Spinner, btnGhost, btnOutlineLight } from "@/components/operator/ui";
import { timeAgo } from "@/lib/operator-format";

export function NotificationsView({ onUnreadChange }: { onUnreadChange: (count: number) => void }) {
  const { navigate } = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadNotifications();
      setNotifications(data.notifications || []);
      onUnreadChange(data.unread || 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Notices could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unread = notifications.filter((item) => item.status === "ready").length;

  const open = (notice: Notification) => {
    if (notice.referenceType === "itinerary" && notice.referenceId) navigate(`/operator/itineraries/${notice.referenceId}`);
    else if (notice.referenceType === "booking" && notice.referenceId) navigate(`/operator/bookings?open=${notice.referenceId}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Notices</p>
          <h1 className="font-display type-page mt-2">What needs attention.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Client replies, accepted proposals, expiring links, deposits and departures
            generated from your own records.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => void load()}><RefreshCw className="size-4" /> Refresh</button>
          {unread ? (
            <button
              type="button"
              className={btnOutlineLight}
              onClick={async () => {
                try {
                  await markAllNotificationsRead();
                  setNotifications((current) => current.map((item) => ({ ...item, status: "read" })));
                  onUnreadChange(0);
                } catch (err) {
                  setError(err instanceof ApiError ? err.message : "Notices could not be marked read.");
                }
              }}
            >
              <CheckCheck className="size-4" /> Mark all read
            </button>
          ) : null}
        </div>
      </div>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}>Retry</button>}>{error}</Notice> : null}

      {loading ? (
        <Spinner label="Loading notices" />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Nothing waiting"
          body="Issued proposals, client replies and payment reminders will appear here as they happen."
        />
      ) : (
        <ul className="divide-y divide-border border border-border bg-white">
          {notifications.map((notice) => (
            <li key={notice.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 ${notice.status === "ready" ? "bg-forest/[0.03]" : ""}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Bell className={`size-4 ${notice.status === "ready" ? "text-gold-ink" : "text-muted-foreground/60"}`} strokeWidth={1.5} />
                  <p className="text-sm font-semibold text-foreground">{notice.title}</p>
                  {notice.status === "ready" ? <span className="size-1.5 rounded-full bg-gold-ink" aria-label="Unread" /> : null}
                </div>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{notice.body}</p>
                <p className="label-caps mt-2 text-muted-foreground/70">{timeAgo(notice.createdAt)}</p>
              </div>
              <div className="flex gap-1">
                {notice.referenceId && (notice.referenceType === "itinerary" || notice.referenceType === "booking") ? (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={async () => {
                      open(notice);
                      if (notice.status === "ready") {
                        await markNotificationRead(notice.id).catch(() => undefined);
                        setNotifications((current) => current.map((item) => item.id === notice.id ? { ...item, status: "read" } : item));
                        onUnreadChange(Math.max(0, unread - 1));
                      }
                    }}
                  >
                    Open
                  </button>
                ) : null}
                {notice.status === "ready" ? (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={async () => {
                      await markNotificationRead(notice.id).catch(() => undefined);
                      setNotifications((current) => current.map((item) => item.id === notice.id ? { ...item, status: "read" } : item));
                      onUnreadChange(Math.max(0, unread - 1));
                    }}
                  >
                    Mark read
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
