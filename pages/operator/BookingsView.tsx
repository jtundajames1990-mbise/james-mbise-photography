import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  CircleDollarSign,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Undo2,
} from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import {
  createPaymentLink,
  loadBooking,
  loadBookings,
  recordPayment,
  updateBookingStatus,
  voidPayment,
} from "@/lib/operator-client";
import type { Booking, Itinerary, Payment, Session } from "@/lib/operator-types";
import {
  Field,
  Modal,
  Notice,
  Spinner,
  StatusPill,
  btnForest,
  btnGhost,
  btnOutlineLight,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/operator/ui";
import { dateRange, labelize, money, shortDate, timeAgo } from "@/lib/operator-format";
import { BOOKING_STATUSES } from "@/lib/operator-engine";

const METHODS: Array<[string, string]> = [
  ["bank_transfer", "Bank transfer"],
  ["card_terminal", "Card terminal"],
  ["mobile_money", "Mobile money"],
  ["cash", "Cash"],
  ["online_gateway", "Online gateway"],
  ["other", "Other"],
];

type ActionKind = "confirmed" | "cancelled" | "completed";

export function BookingsView({ session }: { session: Session }) {
  const { search: routeSearch } = useRouter();
  const canManage = session.permissions?.manageMoney === true;
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Booking[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() => new URLSearchParams(routeSearch).get("open") || "");
  const [detail, setDetail] = useState<{ booking: Booking; payments: Payment[]; itinerary: Itinerary | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [linkNotice, setLinkNotice] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState("");
  const [payForm, setPayForm] = useState({ amount: "", method: "bank_transfer", reference: "", note: "", paidAt: new Date().toISOString().slice(0, 10) });
  const [action, setAction] = useState<{ kind: ActionKind; note: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidBusy, setVoidBusy] = useState(false);
  const [voidError, setVoidError] = useState("");

  const loadList = useCallback(async (nextStatus = status) => {
    setLoading(true);
    setError("");
    try {
      const data = await loadBookings(nextStatus);
      setRows(data.bookings || []);
      if (!selectedId && data.bookings?.length) setSelectedId(data.bookings[0].id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Bookings could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [status, selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const data = await loadBooking(id);
      setDetail({ booking: data.booking, payments: data.payments || [], itinerary: data.itinerary });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The booking detail could not be loaded.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((booking) =>
      [booking.reference, booking.clientName, booking.clientEmail, booking.itinerary?.title]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)));
  }, [rows, query]);

  const booking = detail?.booking || null;
  const currency = booking?.currency || session.operator?.settings.currency || "USD";
  const paid = booking?.paidTotal || 0;
  const depositRemaining = booking ? Math.max(0, Number(booking.deposit || 0) - paid) : 0;
  const depositMet = !booking || booking.status !== "pending" || !session.operator?.settings.requireDepositToConfirm || paid >= Number(booking.deposit || 0);

  const openPayment = () => {
    if (!booking) return;
    setPayForm({
      amount: String(Math.max(0, Number(booking.balance || 0)) || ""),
      method: "bank_transfer",
      reference: "",
      note: "",
      paidAt: new Date().toISOString().slice(0, 10),
    });
    setPayError("");
    setPayOpen(true);
  };

  const submitPayment = async () => {
    if (!booking) return;
    const amount = Number(payForm.amount);
    if (!(amount > 0)) {
      setPayError("Enter a payment amount greater than zero.");
      return;
    }
    setPayBusy(true);
    setPayError("");
    try {
      await recordPayment(booking.id, {
        amount,
        method: payForm.method,
        reference: payForm.reference.trim() || undefined,
        note: payForm.note.trim() || undefined,
        paidAt: payForm.paidAt || undefined,
      });
      setPayOpen(false);
      setNotice(`${money(amount, currency)} recorded for ${booking.reference || booking.clientName}.`);
      await Promise.all([loadDetail(booking.id), loadList()]);
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : "The payment could not be recorded.");
    } finally {
      setPayBusy(false);
    }
  };

  const submitAction = async () => {
    if (!booking || !action) return;
    if (action.kind === "cancelled" && action.note.trim().length < 2) {
      setActionError("Add a short reason for cancelling.");
      return;
    }
    setActionBusy(true);
    setActionError("");
    try {
      await updateBookingStatus(booking.id, {
        status: action.kind,
        note: action.kind !== "cancelled" ? action.note.trim() || undefined : undefined,
        reason: action.kind === "cancelled" ? action.note.trim() : undefined,
      });
      setNotice(`Booking ${labelize(action.kind).toLowerCase()}.`);
      setAction(null);
      await Promise.all([loadDetail(booking.id), loadList()]);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "The booking status could not be changed.");
    } finally {
      setActionBusy(false);
    }
  };

  const submitVoid = async () => {
    if (!booking || !voidTarget) return;
    if (voidReason.trim().length < 2) {
      setVoidError("Add a reason for voiding this payment.");
      return;
    }
    setVoidBusy(true);
    setVoidError("");
    try {
      await voidPayment(booking.id, voidTarget.id, voidReason.trim());
      setVoidTarget(null);
      setVoidReason("");
      setNotice("Payment voided. The balance has been recalculated.");
      await Promise.all([loadDetail(booking.id), loadList()]);
    } catch (err) {
      setVoidError(err instanceof ApiError ? err.message : "The payment could not be voided.");
    } finally {
      setVoidBusy(false);
    }
  };

  const paymentLink = async () => {
    if (!booking) return;
    setLinkNotice("");
    try {
      await createPaymentLink(booking.id);
      setNotice("Payment link created.");
    } catch (err) {
      setLinkNotice(err instanceof ApiError ? err.message : "No card payment provider is connected.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-gold-ink">Bookings</p>
          <h1 className="font-display type-page mt-2">From yes to departure.</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Deposits, balances and status for accepted proposals. Payments are recorded,
            never simulated, and card details are never stored.
          </p>
        </div>
        <Link to="/operator/itineraries" className="inline-flex h-11 items-center gap-2 border border-border bg-white px-4 label-caps text-charcoal hover:border-forest">
          <ArrowRight className="size-4" /> Proposals
        </Link>
      </div>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void loadList()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {!canManage ? (
        <Notice tone="info">
          Your role can view bookings but not record payments or change their status.
          Ask the workspace owner for the money permission.
        </Notice>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[390px_1fr]">
        <section className="min-w-0 space-y-3">
          <div className="border border-border bg-white p-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input className={`${inputClass} pl-9`} placeholder="Search reference, client or trip" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="mt-2 flex items-center gap-2">
              <select className={`${selectClass} w-auto flex-1`} value={status} onChange={(event) => { setStatus(event.target.value); setSelectedId(""); }}>
                <option value="">All statuses</option>
                {BOOKING_STATUSES.map((item) => <option key={item} value={item}>{labelize(item)}</option>)}
              </select>
              <span className="label-caps shrink-0 text-muted-foreground">{filtered.length}</span>
            </div>
          </div>

          {loading ? (
            <Spinner label="Loading bookings" />
          ) : filtered.length === 0 ? (
            <div className="border border-dashed border-border bg-white px-5 py-12 text-center">
              <CalendarCheck className="mx-auto size-6 text-gold-ink" strokeWidth={1.4} />
              <p className="font-display mt-3 text-xl text-foreground">{rows.length ? "No bookings match" : "No bookings yet"}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {rows.length ? "Try another status or search." : "When a client accepts an issued proposal, the booking appears here."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border border border-border bg-white">
              {filtered.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${selectedId === item.id ? "bg-forest/[0.06]" : "hover:bg-secondary/40"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[0.68rem] text-muted-foreground">{item.reference || item.id.slice(0, 8)}</p>
                        <p className="mt-0.5 truncate font-semibold text-foreground">{item.clientName || "Unnamed client"}</p>
                        <p className="truncate text-xs text-muted-foreground">{item.itinerary?.title || "Trip"}</p>
                      </div>
                      <StatusPill status={item.status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{dateRange(item.startDate, item.endDate)}</span>
                      <span className="tabular-nums">{money(item.total, item.currency)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0">
          {detailLoading && !detail ? <Spinner label="Opening booking" /> : !booking ? (
            <div className="border border-dashed border-border bg-white px-6 py-16 text-center">
              <p className="font-display text-2xl text-foreground">Choose a booking</p>
              <p className="mt-2 text-sm text-muted-foreground">Its payments, history and next actions will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-border bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="label-caps text-gold-ink">{booking.reference || "Booking"}</p>
                    <h2 className="font-display mt-1 text-3xl text-forest">{booking.clientName || "Unnamed client"}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{dateRange(booking.startDate, booking.endDate)} · {booking.clientEmail || "no email"}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <StatusPill status={booking.status} />
                    <StatusPill status={booking.paymentStatus} label={labelize(booking.paymentStatus)} />
                  </div>
                </div>

                <dl className="mt-5 grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div><dt className="label-caps text-muted-foreground">Total</dt><dd className="mt-1 font-semibold tabular-nums">{money(booking.total, currency)}</dd></div>
                  <div><dt className="label-caps text-muted-foreground">Deposit</dt><dd className="mt-1 tabular-nums">{money(booking.deposit, currency)}<span className="block text-xs text-muted-foreground">{booking.depositDueDate ? `Due ${shortDate(booking.depositDueDate)}` : "No date set"}</span></dd></div>
                  <div><dt className="label-caps text-muted-foreground">Paid</dt><dd className="mt-1 tabular-nums">{money(paid, currency)}</dd></div>
                  <div><dt className="label-caps text-muted-foreground">Balance</dt><dd className="mt-1 font-semibold tabular-nums">{money(booking.balance, currency)}<span className="block text-xs text-muted-foreground">{booking.balanceDueDate ? `Due ${shortDate(booking.balanceDueDate)}` : "No date set"}</span></dd></div>
                </dl>

                {booking.cancelReason ? <p className="mt-4 border-l-2 border-red-900/40 pl-3 text-sm text-red-900">Cancelled: {booking.cancelReason}</p> : null}

                <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                  {canManage && booking.status === "pending" ? (
                    <button type="button" className={btnForest} onClick={() => { setAction({ kind: "confirmed", note: "" }); setActionError(""); }} disabled={!depositMet}>
                      Confirm booking
                    </button>
                  ) : null}
                  {canManage && booking.status === "confirmed" ? (
                    <button type="button" className={btnForest} onClick={() => { setAction({ kind: "completed", note: "" }); setActionError(""); }}>Mark completed</button>
                  ) : null}
                  {canManage && booking.status !== "cancelled" && booking.status !== "completed" ? (
                    <button type="button" className={btnOutlineLight} onClick={() => { setAction({ kind: "cancelled", note: "" }); setActionError(""); }}>Cancel booking</button>
                  ) : null}
                  {canManage && booking.balance > 0 && booking.status !== "cancelled" ? (
                    <button type="button" className={btnOutlineLight} onClick={openPayment}><Banknote className="size-4" /> Record payment</button>
                  ) : null}
                  {canManage && booking.balance > 0 && booking.status !== "cancelled" ? (
                    <button type="button" className={btnGhost} onClick={() => void paymentLink()}>Create payment link</button>
                  ) : null}
                  {detail?.itinerary ? (
                    <Link to={`/operator/itineraries/${detail.itinerary.id}`} className={btnGhost}><ExternalLink className="size-3.5" /> Open itinerary</Link>
                  ) : null}
                </div>
                {canManage && booking.status === "pending" && !depositMet ? (
                  <p className="mt-2 text-xs leading-relaxed text-amber-900">
                    This workspace requires the deposit before confirming. Record the
                    deposit, or change the rule in Settings.
                  </p>
                ) : null}
                {linkNotice ? <div className="mt-3"><Notice tone="warning">{linkNotice} Record the payment manually when it arrives.</Notice></div> : null}
              </div>

              <div className="border border-border bg-white">
                <div className="flex items-center justify-between border-b border-border px-5 py-3">
                  <p className="label-caps text-muted-foreground">Payments</p>
                  <p className="text-xs text-muted-foreground">{detail?.payments.length || 0} recorded</p>
                </div>
                {!detail?.payments.length ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground">No payments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          {["Date", "Amount", "Method", "Reference", "Status", ""].map((head) => <th key={head} className="label-caps px-4 py-2.5 text-muted-foreground">{head}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {detail.payments.map((payment) => (
                          <tr key={payment.id} className={payment.status === "void" ? "opacity-60" : ""}>
                            <td className="px-4 py-3 text-muted-foreground">{shortDate(payment.paidAt)}</td>
                            <td className="px-4 py-3 tabular-nums">{money(payment.amount, payment.currency)}</td>
                            <td className="px-4 py-3">{labelize(payment.method)}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{payment.reference || payment.note || "—"}</td>
                            <td className="px-4 py-3">
                              {payment.status === "void" ? <span className="text-xs font-semibold uppercase tracking-[0.1em] text-red-900">Void</span> : <span className="text-xs font-semibold uppercase tracking-[0.1em] text-forest">Recorded</span>}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {canManage && payment.status === "recorded" ? (
                                <button type="button" className={btnGhost} onClick={() => { setVoidTarget(payment); setVoidReason(""); setVoidError(""); }}>
                                  <Undo2 className="size-3.5" /> Void
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border border-border bg-white">
                <div className="border-b border-border px-5 py-3"><p className="label-caps text-muted-foreground">History</p></div>
                <ul className="divide-y divide-border">
                  {(booking.history || []).slice().reverse().map((entry, index) => (
                    <li key={`${entry.at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                      <span>
                        <span className="font-semibold text-foreground">{labelize(entry.status)}</span>
                        <span className="text-muted-foreground"> · {entry.by}{entry.note ? ` — ${entry.note}` : ""}</span>
                      </span>
                      <span className="text-xs text-muted-foreground" title={entry.at}>{timeAgo(entry.at)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-gold-ink" />
                Amounts are operator records. No card is charged by this page and no
                gateway credential is stored in the browser.
              </p>
            </div>
          )}
        </section>
      </div>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record a payment">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount" hint={`Outstanding balance ${money(booking?.balance || 0, currency)}.`}>
            <input className={inputClass} type="number" min="0" step="0.01" value={payForm.amount} onChange={(event) => setPayForm({ ...payForm, amount: event.target.value })} />
          </Field>
          <Field label="Method">
            <select className={selectClass} value={payForm.method} onChange={(event) => setPayForm({ ...payForm, method: event.target.value })}>
              {METHODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Received on">
            <input className={inputClass} type="date" value={payForm.paidAt} onChange={(event) => setPayForm({ ...payForm, paidAt: event.target.value })} />
          </Field>
          <Field label="Reference">
            <input className={inputClass} value={payForm.reference} onChange={(event) => setPayForm({ ...payForm, reference: event.target.value })} placeholder="Bank ref, receipt number" />
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <textarea className={textareaClass} rows={2} value={payForm.note} onChange={(event) => setPayForm({ ...payForm, note: event.target.value })} />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {depositRemaining > 0 ? (
            <button type="button" className={btnGhost} onClick={() => setPayForm({ ...payForm, amount: String(depositRemaining) })}>
              <CircleDollarSign className="size-3.5" /> Deposit remaining {money(depositRemaining, currency)}
            </button>
          ) : null}
          {booking && booking.balance > 0 ? (
            <button type="button" className={btnGhost} onClick={() => setPayForm({ ...payForm, amount: String(booking.balance) })}>Full balance {money(booking.balance, currency)}</button>
          ) : null}
        </div>
        {payError ? <div className="mt-4"><Notice tone="error">{payError}</Notice></div> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={btnOutlineLight} onClick={() => setPayOpen(false)}>Cancel</button>
          <button type="button" className={btnForest} onClick={() => void submitPayment()} disabled={payBusy}>
            <Plus className="size-4" /> {payBusy ? "Recording…" : "Record payment"}
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(action)}
        onClose={() => setAction(null)}
        title={action ? `${{ confirmed: "Confirm", cancelled: "Cancel", completed: "Complete" }[action.kind]} booking` : "Booking"}
      >
        {action ? (
          <>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {action.kind === "confirmed"
                ? `Confirm ${booking?.reference || "this booking"}? The client is not emailed automatically from this desk.`
                : action.kind === "completed"
                  ? "Mark this journey as completed. This closes the booking record."
                  : "Cancelling keeps the record and its payments. Add the reason the client should see in your notes."}
            </p>
            <Field label={action.kind === "cancelled" ? "Cancellation reason" : "Note (optional)"} className="mt-4">
              <textarea className={textareaClass} rows={3} value={action.note} onChange={(event) => setAction({ ...action, note: event.target.value })} />
            </Field>
            {actionError ? <div className="mt-4"><Notice tone="error">{actionError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setAction(null)}>Keep as is</button>
              <button type="button" className={action.kind === "cancelled" ? "inline-flex h-11 items-center border border-red-900/30 bg-white px-5 label-caps text-red-900 hover:bg-red-50" : btnForest} onClick={() => void submitAction()} disabled={actionBusy}>
                {actionBusy ? "Saving…" : action.kind === "confirmed" ? "Confirm booking" : action.kind === "completed" ? "Mark completed" : "Cancel booking"}
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={Boolean(voidTarget)} onClose={() => setVoidTarget(null)} title="Void a payment">
        {voidTarget ? (
          <>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Voiding {money(voidTarget.amount, voidTarget.currency)} recorded on {shortDate(voidTarget.paidAt)} restores the balance.
              The payment stays in the record with your reason.
            </p>
            <Field label="Reason" className="mt-4">
              <textarea className={textareaClass} rows={3} value={voidReason} onChange={(event) => setVoidReason(event.target.value)} />
            </Field>
            {voidError ? <div className="mt-4"><Notice tone="error">{voidError}</Notice></div> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={btnOutlineLight} onClick={() => setVoidTarget(null)}>Keep payment</button>
              <button type="button" className="inline-flex h-11 items-center border border-red-900/30 bg-white px-5 label-caps text-red-900 hover:bg-red-50" onClick={() => void submitVoid()} disabled={voidBusy}>
                {voidBusy ? "Voiding…" : "Void payment"}
              </button>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
