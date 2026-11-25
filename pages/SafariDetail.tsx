import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, MapPin } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, postJson, requestJson } from "@/lib/api";
import { formatRange, parseItinerary, type SafariGroup } from "@/lib/content";
import { money } from "@/data/works";
import { btnPrimary, btnOutline, fieldClass, shell } from "@/lib/styles";
import { usePageMeta } from "@/lib/meta";
import { imageSources } from "@/lib/images";

const OWNER_WHATSAPP = "255747534320";

function excerpt(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= 160) return normalized;
  return `${normalized.slice(0, 160).replace(/\s+\S*$/, "")}…`;
}

export function SafariDetail({ slug }: { slug: string }) {
  const [group, setGroup] = useState<SafariGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [partySize, setPartySize] = useState("1");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  usePageMeta({
    title: group ? `${group.title} — Safari groups — James Mbise` : "Safari group — James Mbise",
    description: group
      ? `${excerpt(group.description.split(/\n{2,}/)[0])} — ${group.destination}, ${formatRange(group.start_date, group.end_date)}.`
      : "Small-group photographic safaris in Tanzania with James Mbise.",
    path: `/safaris/${slug}`,
    image: group?.image ?? null,
  });

  useEffect(() => {
    setLoading(true);
    setGroup(null);
    setMissing(false);
    setLoadError("");
    const load = async () => {
      try {
        const data = await requestJson(`/api/safari-groups/${encodeURIComponent(slug)}`);
        setGroup((data.group as SafariGroup) || null);
      } catch (err) {
        const apiError = err as ApiError;
        if (apiError.status === 404) setMissing(true);
        else setLoadError(apiError.message || "This departure could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [slug]);

  if (loading) {
    return (
      <main className={`${shell} flex min-h-[50vh] items-center py-24`}>
        <p className="label-caps text-muted-foreground">Opening the departure…</p>
      </main>
    );
  }

  if (missing) {
    return (
      <main className={`${shell} flex min-h-[55vh] flex-col items-start justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Safari groups</p>
        <h1 className="font-display type-page mt-3">This departure is closed.</h1>
        <p className="mt-4 max-w-md text-base text-muted-foreground">
          The group may be full or no longer listed. Write to the studio and
          James can suggest the next option.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/safaris" className={btnPrimary}>All departures</Link>
          <Link to="/contact" className={btnOutline}>Contact the studio</Link>
        </div>
      </main>
    );
  }

  if (loadError || !group) {
    return (
      <main className={`${shell} max-w-xl py-24`}>
        <p className="label-caps text-muted-foreground">Safari groups</p>
        <h1 className="font-display mt-3 text-4xl">The departure is out of reach.</h1>
        <p className="mt-4 text-sm text-muted-foreground">{loadError}</p>
        <button type="button" onClick={() => window.location.reload()} className={`${btnOutline} mt-6`}>
          Try again
        </button>
      </main>
    );
  }

  const remaining = Math.max(group.seats - group.seatsTaken, 0);
  const open = group.status === "open" && remaining > 0;
  const itinerary = parseItinerary(group.itinerary);
  const maxParty = Math.min(remaining || 1, 8);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await postJson(`/api/safari-groups/${encodeURIComponent(slug)}/join`, {
        name,
        email,
        phone,
        partySize: Number(partySize),
        message,
      });
      setSent(true);
    } catch (err) {
      setError((err as ApiError).message || "The request could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  const followUp = `Hello James, I have just requested ${partySize} ${partySize === "1" ? "place" : "places"} on "${group.title}" (${formatRange(group.start_date, group.end_date)}). My name is ${name || "…"}.`;

  return (
    <main>
      <div className={`${shell} pt-8`}>
        <Link
          to="/safaris"
          className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> All departures
        </Link>
      </div>

      <section className={`${shell} pb-12 pt-8 lg:pb-16`}>
        <div className="grid gap-8 border-b border-border pb-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
          <div>
            <p className="label-caps text-muted-foreground">
              {formatRange(group.start_date, group.end_date)} · {group.destination}
            </p>
            <h1 className="font-display type-page mt-4 max-w-4xl">
              {group.title}
            </h1>
          </div>
          <div className="flex flex-wrap gap-x-10 gap-y-3 lg:justify-self-end">
            <div>
              <p className="font-display text-3xl tabular-nums">{money(group.price)}</p>
              <p className="label-caps text-muted-foreground">per person</p>
            </div>
            {group.deposit !== null && (
              <div>
                <p className="font-display text-3xl tabular-nums">{money(group.deposit)}</p>
                <p className="label-caps text-muted-foreground">deposit</p>
              </div>
            )}
            <div>
              <p className="font-display text-3xl tabular-nums">{remaining}</p>
              <p className="label-caps text-muted-foreground">places open</p>
            </div>
          </div>
        </div>
      </section>

      <section className={`${shell} pb-20 lg:pb-28`}>
        <div className="grid gap-12 lg:grid-cols-[1.25fr_0.75fr] lg:gap-16">
          <div>
            {group.image && (
              <div className="overflow-hidden bg-secondary">
                <img
                  src={group.image}
                  {...imageSources(group.image, "(max-width: 1023px) 100vw, 60vw")}
                  alt=""
                  decoding="async"
                  className="aspect-[16/10] w-full object-cover"
                  fetchPriority="high"
                />
              </div>
            )}

            <div className="editorial-body mt-9 text-foreground/85">
              {group.description.split(/\n{2,}/).map((paragraph, index) => (
                <p key={index} className="whitespace-pre-line">{paragraph.trim()}</p>
              ))}
            </div>

            {itinerary.length > 0 && (
              <div className="mt-12 border-t border-border pt-8">
                <p className="label-caps text-muted-foreground">The route</p>
                <ol className="mt-5 space-y-5">
                  {itinerary.map((stop, index) => (
                    <li key={index} className="grid gap-2 border-b border-border pb-5 sm:grid-cols-[180px_1fr]">
                      <p className="font-display text-lg leading-tight">{stop.head}</p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{stop.detail}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-6">
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin className="size-4" strokeWidth={1.5} /> {group.destination}
              </p>
              <p className="text-sm text-muted-foreground">Hosted by James Mbise · Arusha</p>
            </div>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="border border-border">
              <p className="label-caps border-b border-border px-5 py-4">
                {sent ? "Request received" : open ? "Request a place" : "Group full"}
              </p>

              {sent ? (
                <div className="px-5 py-6">
                  <p className="inline-flex items-center gap-2 label-caps text-muted-foreground">
                    <span className="grid size-6 place-items-center bg-foreground text-background">
                      <Check className="size-3.5" strokeWidth={2.5} />
                    </span>
                    With the studio
                  </p>
                  <h2 className="font-display mt-3 text-2xl leading-tight">Thank you, {name.split(" ")[0]}.</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Your request for {partySize} {partySize === "1" ? "place" : "places"} is saved.
                    James will confirm availability at {email}.
                  </p>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    No payment has been taken. Places are only held once the
                    studio confirms.
                  </p>
                  <a
                    href={`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(followUp.slice(0, 1500))}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`${btnPrimary} mt-5 w-full`}
                  >
                    Follow up on WhatsApp
                  </a>
                </div>
              ) : open ? (
                <form onSubmit={submit} className="space-y-4 px-5 py-5">
                  <div>
                    <label htmlFor="join-name" className="label-caps mb-2 block">Name</label>
                    <input
                      id="join-name"
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className={fieldClass}
                      autoComplete="name"
                    />
                  </div>
                  <div>
                    <label htmlFor="join-email" className="label-caps mb-2 block">Email</label>
                    <input
                      id="join-email"
                      type="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={fieldClass}
                      autoComplete="email"
                    />
                  </div>
                  <div>
                    <label htmlFor="join-phone" className="label-caps mb-2 block">Phone / WhatsApp</label>
                    <input
                      id="join-phone"
                      required
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      className={fieldClass}
                      autoComplete="tel"
                      placeholder="+255 …"
                    />
                  </div>
                  <div>
                    <label htmlFor="join-party" className="label-caps mb-2 block">Guests</label>
                    <select
                      id="join-party"
                      value={partySize}
                      onChange={(event) => setPartySize(event.target.value)}
                      className={fieldClass}
                    >
                      {Array.from({ length: maxParty }, (_, index) => index + 1).map((size) => (
                        <option key={size} value={size}>
                          {size} {size === 1 ? "guest" : "guests"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="join-message" className="label-caps mb-2 block">Anything to add?</label>
                    <textarea
                      id="join-message"
                      rows={3}
                      maxLength={1200}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      className={`${fieldClass} h-auto resize-y py-3`}
                      placeholder="Travel dates, dietary needs, camera kit…"
                    />
                  </div>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
                    {busy ? "Sending request…" : "Request this place"}
                  </button>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    This is a request, not a confirmed booking. The studio will
                    reply with availability and next steps.
                  </p>
                </form>
              ) : (
                <div className="px-5 py-6">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Every place on this departure is currently held. Write to the
                    studio to join the waiting list or hear about the next group.
                  </p>
                  <Link to="/contact" className={`${btnPrimary} mt-5 w-full`}>
                    Ask about the next trip <ArrowRight className="size-4" />
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}