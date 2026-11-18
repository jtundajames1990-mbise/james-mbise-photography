import { useEffect, useState } from "react";
import { ArrowRight, MapPin } from "lucide-react";
import { Link } from "@/lib/router";
import { ApiError, requestJson } from "@/lib/api";
import { formatRange, type SafariGroup } from "@/lib/content";
import { money } from "@/data/works";
import { btnOnImage, btnOutlineOnImage, shell } from "@/lib/styles";

export function Safaris() {
  const [groups, setGroups] = useState<SafariGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await requestJson("/api/safari-groups");
        setGroups(Array.isArray(data.groups) ? (data.groups as SafariGroup[]) : []);
        setError("");
      } catch (err) {
        setError((err as ApiError).message || "Departures could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  return (
    <main>
      <section className="relative overflow-hidden bg-[#0b1710]">
        <img
          src="/photos/james-north-ridge.jpg"
          alt="The Rift Wall at first light"
          className="absolute inset-0 h-full w-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b1710] via-[#0b1710]/30 to-[#0b1710]/10" />
        <div className={`${shell} relative flex min-h-[62vh] flex-col justify-end pb-14 pt-28 lg:min-h-[68vh] lg:pb-20`}>
          <p className="label-caps text-[#f6f1e4]/65">Safari groups · Northern Tanzania</p>
          <h1 className="font-display type-hero mt-4 max-w-4xl text-[#f6f1e4]">
            Travel with me.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#f6f1e4]/80">
            A few small-group departures each season, built around light, patience,
            and the places I return to. Join a scheduled safari or ask about a
            private one.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#departures" className={btnOnImage}>
              See departures <ArrowRight className="size-4" />
            </a>
            <Link to="/contact" className={btnOutlineOnImage}>
              Ask a question
            </Link>
          </div>
        </div>
      </section>

      <section className={`${shell} py-14 lg:py-20`}>
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <p className="label-caps text-muted-foreground">How it works</p>
            <h2 className="font-display type-section mt-3">
              Small groups, real field time.
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            <div className="border-t border-border pt-4">
              <p className="font-display text-xl">01 — Choose a departure</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Dates, group size and the per-person price are listed on every trip.
              </p>
            </div>
            <div className="border-t border-border pt-4">
              <p className="font-display text-xl">02 — Request your place</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Send your details and party size. James confirms availability
                directly with you.
              </p>
            </div>
            <div className="border-t border-border pt-4">
              <p className="font-display text-xl">03 — Plan the details</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Flights, lodging and the daily route are arranged before the trip.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="departures" className="border-t border-border">
        <div className={`${shell} py-16 lg:py-24`}>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
            <div>
              <p className="label-caps text-muted-foreground">Departures</p>
              <h2 className="font-display type-section mt-3">The next groups.</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Places are confirmed by the studio after your request. No payment
              is taken on this website.
            </p>
          </div>

          {loading && <p className="label-caps mt-8 text-muted-foreground">Loading departures…</p>}
          {error && <p className="mt-8 text-sm text-muted-foreground">{error}</p>}

          {!loading && !error && groups.length === 0 && (
            <div className="mt-8 grid gap-6 border border-border bg-secondary/40 px-6 py-12 lg:grid-cols-[1.2fr_0.8fr] lg:px-10">
              <div>
                <p className="label-caps text-muted-foreground">Next season</p>
                <h3 className="font-display type-section mt-3">The next departures are being planned.</h3>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
                  New group safaris will be posted here. If you already know when
                  you are travelling, write to the studio and James will suggest
                  a route.
                </p>
              </div>
              <Link to="/contact" className="label-caps inline-flex items-center gap-2 self-end border-b border-foreground pb-1 hover:gap-3">
                Plan a trip <ArrowRight className="size-3.5" />
              </Link>
            </div>
          )}

          <div className="mt-8 space-y-5">
            {groups.map((group) => {
              const remaining = Math.max(group.seats - group.seatsTaken, 0);
              return (
                <Link
                  key={group.id}
                  to={`/safaris/${group.slug}`}
                  className="group grid gap-6 border border-border transition-colors hover:bg-secondary/40 md:grid-cols-[240px_1fr_auto] md:items-center"
                >
                  <div className="img-zoom h-full overflow-hidden bg-secondary">
                    {group.image ? (
                      <img
                        src={group.image}
                        alt=""
                        className="h-48 w-full object-cover md:h-full"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-48 items-end bg-[#14452c] p-5 md:h-full">
                        <MapPin className="size-6 text-[#f6f1e4]/70" strokeWidth={1.4} />
                      </div>
                    )}
                  </div>
                  <div className="px-5 pb-5 md:px-0 md:py-6">
                    <p className="label-caps text-muted-foreground">
                      {formatRange(group.start_date, group.end_date)} · {group.destination}
                    </p>
                    <h3 className="font-display type-section mt-2">
                      {group.title}
                    </h3>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      {group.description}
                    </p>
                    <p className="label-caps mt-4 text-muted-foreground">
                      {remaining === 0 ? "Group full" : `${remaining} of ${group.seats} places open`}
                    </p>
                  </div>
                  <div className="flex items-end justify-between gap-4 px-5 pb-6 md:flex-col md:items-end md:pr-6 md:py-6">
                    <div className="md:text-right">
                      <p className="font-display text-3xl tabular-nums">{money(group.price)}</p>
                      <p className="label-caps text-muted-foreground">per person</p>
                    </div>
                    <span className="label-caps inline-flex items-center gap-2 border-b border-foreground pb-1 transition-all group-hover:gap-3">
                      Details <ArrowRight className="size-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}