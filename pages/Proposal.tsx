import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Loader2,
  MessageSquare,
  Plus,
  Printer,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { loadPublicProposal, publicProposalAction } from "@/lib/operator-client";
import type { PublicProposal } from "@/lib/operator-types";
import { ProposalDocument } from "@/components/operator/ProposalDocument";
import {
  Field,
  Notice,
  StatusPill,
  btnForest,
  btnOutlineLight,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/operator/ui";
import { dateRange, money, shortDate, timeAgo } from "@/lib/operator-format";

type ResponseMode = "accept" | "changes" | "question" | "decline";

const MODE_LABELS: Record<ResponseMode, string> = {
  accept: "Accept proposal",
  changes: "Request changes",
  question: "Ask a question",
  decline: "Decline",
};

const EVENT_LABELS: Record<string, string> = {
  comment: "Question",
  change_requested: "Change requested",
  accepted: "Accepted",
  declined: "Declined",
};

function BrandLockup({ company, note }: { company?: string; note?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 place-items-center border border-forest/25 text-forest">
        <Compass className="size-5" strokeWidth={1.4} />
      </span>
      <div>
        <p className="label-caps text-muted-foreground">{note || "Travel proposal"}</p>
        <p className="font-display text-lg leading-tight text-forest">{company || "Things to do and safaris"}</p>
      </div>
    </div>
  );
}

function StandaloneMessage({
  title,
  body,
  company,
}: {
  title: string;
  body: string;
  company?: string;
}) {
  return (
    <main className="flex min-h-dvh flex-col bg-ivory px-5 py-16 sm:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <BrandLockup company={company} />
        <div className="mt-12 border border-forest/15 bg-white p-7 sm:p-10">
          <p className="label-caps text-gold-ink">Proposal link</p>
          <h1 className="font-display type-page mt-3 text-forest">{title}</h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{body}</p>
          <p className="mt-8 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
            For your security this page does not display any proposal until a current,
            valid link is opened. Ask the operator who sent it for a fresh link.
          </p>
        </div>
      </div>
    </main>
  );
}

type TravelerDraft = {
  name: string;
  type: "adult" | "child";
  age: string;
  nationality: string;
  notes: string;
};

function emptyTraveler(): TravelerDraft {
  return { name: "", type: "adult", age: "", nationality: "", notes: "" };
}

function TravelerPanel({
  token,
  data,
  onReload,
}: {
  token: string;
  data: PublicProposal;
  onReload: () => Promise<void>;
}) {
  const [contactName, setContactName] = useState(data.proposal.client.name || "");
  const [contactEmail, setContactEmail] = useState("");
  const [travelers, setTravelers] = useState<TravelerDraft[]>([emptyTraveler()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const update = (index: number, patch: Partial<TravelerDraft>) => {
    setTravelers((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = travelers
      .map((row) => ({
        name: row.name.trim(),
        type: row.type,
        age: row.type === "child" ? Number(row.age) : null,
        nationality: row.nationality.trim(),
        notes: row.notes.trim(),
      }))
      .filter((row) => row.name);
    if (!clean.length) {
      setError("Add at least one traveller with a name.");
      return;
    }
    if (clean.some((row) => row.type === "child" && (!Number.isFinite(row.age) || row.age === null || row.age < 0 || row.age > 17))) {
      setError("Enter an age between 0 and 17 for each child.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await publicProposalAction(token, "travelers", {
        name: contactName.trim() || undefined,
        email: contactEmail.trim() || undefined,
        travelers: clean,
      });
      await onReload();
      setNotice("Traveller details received. The operator will use them to prepare your documents.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The traveller details could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="no-print mx-auto w-full max-w-5xl px-6 pb-6 sm:px-10">
      <div className="border border-forest/15 bg-white">
        <header className="border-b border-forest/10 p-6 sm:p-8">
          <p className="label-caps text-gold-ink">Traveller details</p>
          <h2 className="font-display mt-2 text-3xl text-forest">Who is travelling?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            The operator asked for the names, ages and nationalities of everyone on this
            journey so the booking documents and permits can be prepared correctly.
          </p>
        </header>

        {data.travelerInfoSubmitted ? (
          <div className="p-6 sm:p-8">
            <Notice tone="success">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4" /> Traveller details have been submitted for this proposal.
              </span>
            </Notice>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-6 p-6 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Submitted by">
                <input className={inputClass} value={contactName} onChange={(event) => setContactName(event.target.value)} autoComplete="name" placeholder="Lead traveller" />
              </Field>
              <Field label="Your email" hint="Optional. Used only if the operator needs to clarify a detail.">
                <input className={inputClass} type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} autoComplete="email" placeholder="you@email.com" />
              </Field>
            </div>

            <div className="space-y-4">
              {travelers.map((row, index) => (
                <div key={index} className="border border-border bg-secondary/30 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="label-caps text-muted-foreground">Traveller {index + 1}</p>
                    {travelers.length > 1 ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground hover:text-red-900"
                        onClick={() => setTravelers((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                      >
                        <Trash2 className="size-3.5" /> Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Full name" className="lg:col-span-2">
                      <input
                        className={inputClass}
                        required
                        value={row.name}
                        onChange={(event) => update(index, { name: event.target.value })}
                        placeholder="As printed on the passport"
                      />
                    </Field>
                    <Field label="Type">
                      <select
                        className={selectClass}
                        value={row.type}
                        onChange={(event) => update(index, { type: event.target.value === "child" ? "child" : "adult" })}
                      >
                        <option value="adult">Adult</option>
                        <option value="child">Child</option>
                      </select>
                    </Field>
                    {row.type === "child" ? (
                      <Field label="Age" hint="0–17">
                        <input
                          className={inputClass}
                          type="number"
                          min={0}
                          max={17}
                          required
                          value={row.age}
                          onChange={(event) => update(index, { age: event.target.value })}
                        />
                      </Field>
                    ) : null}
                    <Field label="Nationality">
                      <input className={inputClass} value={row.nationality} onChange={(event) => update(index, { nationality: event.target.value })} placeholder="Tanzanian" />
                    </Field>
                    <Field label="Notes" className="sm:col-span-2 lg:col-span-3">
                      <input className={inputClass} value={row.notes} onChange={(event) => update(index, { notes: event.target.value })} placeholder="Dietary needs, medical notes, passport name differences" />
                    </Field>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className={btnOutlineLight}
              onClick={() => setTravelers((current) => [...current, emptyTraveler()])}
              disabled={travelers.length >= 30}
            >
              <Plus className="size-4" /> Add traveller
            </button>

            {error ? <Notice tone="error">{error}</Notice> : null}
            {notice ? <Notice tone="success">{notice}</Notice> : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <button type="submit" className={btnForest} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <UserRound className="size-4" />}
                {busy ? "Sending…" : "Send traveller details"}
              </button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Names are shared only with this operator for this journey.
              </p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function ResponsePanel({
  token,
  data,
  onReload,
}: {
  token: string;
  data: PublicProposal;
  onReload: () => Promise<void>;
}) {
  const [mode, setMode] = useState<ResponseMode>("accept");
  const [name, setName] = useState(data.proposal.client.name || "");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const expired = data.state === "active" && Date.parse(data.expiresAt) < Date.now();
  const pricing = data.proposal.pricing;
  const booking = data.booking;

  const changeMode = (next: ResponseMode) => {
    setMode(next);
    setError("");
    setNotice("");
    setConfirm(false);
    setMessage("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Add your name.");
      return;
    }
    if (mode !== "question" && !email.trim()) {
      setError("Add your email address.");
      return;
    }
    if ((mode === "changes" || mode === "question") && message.trim().length < 5) {
      setError("Write a little more so the operator can help.");
      return;
    }
    if ((mode === "accept" || mode === "decline") && !confirm) {
      setError(mode === "accept" ? "Confirm that you accept this proposal." : "Confirm that you want to decline.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "accept") {
        await publicProposalAction(token, "accept", {
          name: name.trim(),
          email: email.trim(),
          confirm: true,
          message: message.trim() || undefined,
        });
        await onReload();
      } else if (mode === "decline") {
        await publicProposalAction(token, "decline", {
          name: name.trim(),
          email: email.trim(),
          message: message.trim() || undefined,
        });
        await onReload();
      } else if (mode === "changes") {
        await publicProposalAction(token, "change-request", {
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
        });
        await onReload();
        setConfirm(false);
        setMessage("");
        setNotice("Your change request has been sent. The operator keeps this version on record and will issue a revised proposal.");
      } else {
        await publicProposalAction(token, "comment", {
          name: name.trim() || undefined,
          email: email.trim() || undefined,
          message: message.trim(),
        });
        await onReload();
        setMessage("");
        setNotice("Your question has been sent to the operator.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (data.state === "accepted") {
    return (
      <section className="no-print mx-auto w-full max-w-5xl px-6 pb-16 sm:px-10">
        <div className="border border-forest/25 bg-forest/[0.04] p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 size-6 shrink-0 text-forest" />
            <div className="min-w-0">
              <p className="label-caps text-gold-ink">Accepted {data.acceptedAt ? shortDate(data.acceptedAt) : ""}</p>
              <h2 className="font-display mt-2 text-3xl text-forest">Thank you — your acceptance is recorded.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-charcoal/75">
                {booking && booking.status === "confirmed"
                  ? "The operator has confirmed this booking using their configured booking rules."
                  : "This recorded your acceptance of the proposal. It is not a confirmed booking until the operator confirms it."}
              </p>
            </div>
          </div>
          {booking ? (
            <dl className="mt-6 grid gap-4 border-t border-forest/15 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="label-caps text-charcoal/50">Booking</dt>
                <dd className="mt-1"><StatusPill status={booking.status} /></dd>
              </div>
              <div>
                <dt className="label-caps text-charcoal/50">Total</dt>
                <dd className="mt-1 font-semibold tabular-nums">{money(booking.total, booking.currency)}</dd>
              </div>
              <div>
                <dt className="label-caps text-charcoal/50">Deposit</dt>
                <dd className="mt-1 tabular-nums">{money(booking.deposit, booking.currency)}{booking.depositDueDate ? <span className="block text-xs text-charcoal/55">Due {shortDate(booking.depositDueDate)}</span> : null}</dd>
              </div>
              <div>
                <dt className="label-caps text-charcoal/50">Balance</dt>
                <dd className="mt-1 tabular-nums">{money(booking.balance, booking.currency)}{booking.balanceDueDate ? <span className="block text-xs text-charcoal/55">Due {shortDate(booking.balanceDueDate)}</span> : null}</dd>
              </div>
            </dl>
          ) : null}
          <p className="mt-5 border-t border-forest/15 pt-4 text-xs leading-relaxed text-charcoal/60">
            The operator will be in touch about payment. This page never takes card details
            and no payment has been simulated.
          </p>
        </div>
      </section>
    );
  }

  if (data.state === "declined") {
    return (
      <section className="no-print mx-auto w-full max-w-5xl px-6 pb-16 sm:px-10">
        <div className="border border-border bg-white p-6 sm:p-8">
          <p className="label-caps text-muted-foreground">Declined {data.declinedAt ? shortDate(data.declinedAt) : ""}</p>
          <h2 className="font-display mt-2 text-3xl text-forest">This proposal was declined.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            The operator has been notified and can still prepare a new proposal for you.
            If this was a mistake, contact them directly.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="no-print mx-auto w-full max-w-5xl px-6 pb-16 sm:px-10">
      <div className="border border-forest/15 bg-white">
        <header className="border-b border-forest/10 p-6 sm:p-8">
          <p className="label-caps text-gold-ink">Your response</p>
          <h2 className="font-display mt-2 text-3xl text-forest">How would you like to proceed?</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Prepared for {data.proposal.client.name || "you"} · {dateRange(data.proposal.startDate, data.proposal.endDate)} ·{" "}
            {money(pricing.total, pricing.currency)} total
          </p>
        </header>

        {expired ? (
          <div className="p-6 sm:p-8">
            <Notice tone="warning">
              This link expired on {shortDate(data.expiresAt)}. Ask the operator for a
              fresh link before accepting or requesting changes.
            </Notice>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[250px_1fr]">
            <nav className="flex gap-1 overflow-x-auto border-b border-forest/10 p-3 lg:flex-col lg:border-b-0 lg:border-r lg:p-4" aria-label="Response options">
              {(Object.keys(MODE_LABELS) as ResponseMode[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => changeMode(option)}
                  className={`whitespace-nowrap border px-3 py-2.5 text-left text-sm font-semibold transition-colors lg:w-full ${
                    mode === option
                      ? "border-forest bg-forest text-ivory"
                      : "border-transparent text-charcoal/70 hover:border-border hover:bg-secondary/50"
                  }`}
                  aria-current={mode === option ? "true" : undefined}
                >
                  {MODE_LABELS[option]}
                </button>
              ))}
            </nav>

            <form onSubmit={submit} className="space-y-5 p-6 sm:p-8">
              {mode === "accept" ? (
                <div className="border border-forest/15 bg-secondary/40 p-4 text-sm leading-relaxed text-charcoal/75">
                  <p className="font-semibold text-forest">Accepting records your formal acceptance of version {data.version}.</p>
                  <p className="mt-1">
                    Total {money(pricing.total, pricing.currency)}
                    {pricing.deposit > 0 ? ` · deposit ${money(pricing.deposit, pricing.currency)}` : ""}
                    {pricing.balance > 0 ? ` · balance ${money(pricing.balance, pricing.currency)}` : ""}.
                  </p>
                  <p className="mt-1">A booking is created as pending. It only becomes confirmed when the operator's configured booking and deposit rules are met.</p>
                </div>
              ) : null}
              {mode === "changes" ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tell the operator what you would like changed — dates, pace,
                  accommodation, activities or budget. They will issue a revised
                  version with a fresh link.
                </p>
              ) : null}
              {mode === "question" ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Ask anything about the itinerary, lodges, transport or payment
                  schedule. Your message is sent directly to the operator.
                </p>
              ) : null}
              {mode === "decline" ? (
                <Notice tone="warning">
                  Declining closes this version of the proposal. If the operator already
                  opened a pending booking, it will be cancelled.
                </Notice>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name">
                  <input className={inputClass} required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
                </Field>
                <Field label={mode === "question" ? "Your email (optional)" : "Your email"}>
                  <input
                    className={inputClass}
                    type="email"
                    required={mode !== "question"}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                  />
                </Field>
              </div>

              <Field
                label={mode === "accept" ? "A note for the operator (optional)" : mode === "decline" ? "Reason (optional)" : "Your message"}
                hint={mode === "changes" ? "At least a sentence. Specific dates or lodges help." : undefined}
              >
                <textarea
                  className={textareaClass}
                  required={mode === "changes" || mode === "question"}
                  minLength={mode === "changes" || mode === "question" ? 5 : undefined}
                  maxLength={mode === "changes" ? 4000 : 2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={4}
                />
              </Field>

              {mode === "accept" || mode === "decline" ? (
                <label className="flex cursor-pointer items-start gap-3 border border-border bg-secondary/30 px-3.5 py-3">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[#173d32]" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
                  <span className="text-sm leading-relaxed text-charcoal/80">
                    {mode === "accept"
                      ? `I accept version ${data.version} of this proposal and the quotation shown. I understand the booking still requires operator confirmation.`
                      : `I confirm I want to decline version ${data.version} of this proposal.`}
                  </span>
                </label>
              ) : null}

              {error ? <Notice tone="error">{error}</Notice> : null}
              {notice ? <Notice tone="success">{notice}</Notice> : null}

              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
                <button type="submit" className={mode === "decline" ? "inline-flex h-11 items-center justify-center gap-2 border border-red-900/30 bg-white px-5 label-caps text-red-900 transition-colors hover:bg-red-50 disabled:opacity-40" : btnForest} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : mode === "accept" ? <CheckCircle2 className="size-4" /> : mode === "question" ? <MessageSquare className="size-4" /> : <Send className="size-4" />}
                  {busy ? "Sending…" : mode === "accept" ? "Accept proposal" : mode === "changes" ? "Send change request" : mode === "question" ? "Send question" : "Decline proposal"}
                </button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Your name and email are shared only with this operator.
                </p>
              </div>
            </form>
          </div>
        )}

        {data.events.length ? (
          <div className="border-t border-forest/10 p-6 sm:p-8">
            <p className="label-caps text-muted-foreground">On this link</p>
            <ul className="mt-3 space-y-3">
              {data.events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold text-charcoal">{EVENT_LABELS[event.type] || event.type}</span>
                    <span className="text-muted-foreground"> · {event.actorName}</span>
                    {event.message ? <span className="block text-charcoal/70">{event.message}</span> : null}
                  </span>
                  <span className="label-caps shrink-0 text-muted-foreground/70">{timeAgo(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ProposalPage({ token }: { token: string }) {
  const [data, setData] = useState<PublicProposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const pinged = useRef(false);

  const load = useCallback(async () => {
    try {
      const proposal = await loadPublicProposal(token);
      setData(proposal as unknown as PublicProposal);
      setError("");
      setErrorCode("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError("This proposal could not be loaded. Check your connection and try again.");
        setErrorCode("request_failed");
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  const reload = useCallback(async () => {
    const proposal = await loadPublicProposal(token);
    setData(proposal as unknown as PublicProposal);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!data || data.state !== "active" || pinged.current) return;
    pinged.current = true;
    void publicProposalAction(token, "view", {}).catch(() => undefined);
  }, [data, token]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [token]);

  if (loading) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-ivory px-5" aria-busy="true">
        <span className="size-6 animate-spin rounded-full border-2 border-champagne border-t-transparent" />
        <p className="label-caps mt-4 text-muted-foreground">Opening your proposal</p>
      </main>
    );
  }

  if (error || !data) {
    const title = errorCode === "proposal_expired" ? "This link has expired." : "This proposal link is not available.";
    const body = errorCode === "proposal_superseded"
      ? "A newer version of this proposal has been issued. Open the latest link the operator sent."
      : errorCode === "proposal_expired"
        ? "For your security an expired link no longer opens. Ask the operator for a fresh link and they will send one."
        : error || "The link may have been revoked or replaced.";
    return <StandaloneMessage title={title} body={body} />;
  }

  if (data.state === "superseded") {
    return (
      <StandaloneMessage
        title="A newer version has been issued."
        body="This version is no longer current, so it is not displayed. Open the latest proposal link from the operator to review the current itinerary and quotation."
        company={data.proposal.operator.companyName}
      />
    );
  }

  return (
    <div className="proposal-page min-h-dvh bg-ivory">
      <div className="no-print border-b border-forest/10 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-10">
          <BrandLockup company={data.proposal.operator.companyName} note={`Proposal ${data.proposal.reference}`} />
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>Issued {shortDate(data.proposal.issuedAt)} · valid to {shortDate(data.proposal.expiresAt)}</span>
            <button type="button" className={btnOutlineLight} onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </button>
            <a
              href="#your-response"
              className="inline-flex h-11 items-center gap-2 border border-forest bg-forest px-5 label-caps text-ivory hover:bg-forest-hover"
            >
              Respond <ArrowRight className="size-4" />
            </a>
          </div>
        </div>
      </div>

      <ProposalDocument snapshot={data.proposal} />

      <div id="your-response" className="pt-10">
        {data.requiresTravelerInfo && data.state === "active" ? (
          <TravelerPanel token={token} data={data} onReload={reload} />
        ) : null}
        <ResponsePanel key={`${data.state}-${data.travelerInfoSubmitted}`} token={token} data={data} onReload={reload} />
      </div>

      <footer className="no-print border-t border-forest/10 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-muted-foreground sm:px-10">
          <span>
            {data.proposal.operator.companyName} · {data.proposal.operator.email || "contact the operator directly"}
          </span>
          <span>This link is private. Do not forward it.</span>
        </div>
      </footer>
    </div>
  );
}
