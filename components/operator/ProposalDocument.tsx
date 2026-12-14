import { Compass, MapPin } from "lucide-react";
import type { PublicSnapshot } from "@/lib/operator-types";
import { dateRange, labelize, money, shortDate } from "@/lib/operator-format";

function SectionTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="border-b border-forest/15 pb-3">
      <h2 className="font-display text-3xl text-forest">{children}</h2>
      {note ? <p className="mt-1 text-xs leading-relaxed text-charcoal/60">{note}</p> : null}
    </div>
  );
}

function mealList(meals: PublicSnapshot["days"][number]["meals"]) {
  return [
    meals.breakfast ? "Breakfast" : "",
    meals.lunch ? "Lunch" : "",
    meals.dinner ? "Dinner" : "",
    meals.packedLunch ? "Packed lunch" : "",
  ].filter(Boolean);
}

export function ProposalDocument({ snapshot, mode = "public" }: { snapshot: PublicSnapshot; mode?: "public" | "preview" }) {
  const { pricing, operator } = snapshot;
  const hasPolicies = Object.values(snapshot.policies).some((value) => String(value || "").trim());
  const policyEntries: Array<[string, string]> = [
    ["Booking conditions", snapshot.policies.bookingConditions],
    ["Payment schedule", snapshot.policies.paymentSchedule],
    ["Cancellation policy", snapshot.policies.cancellationPolicy],
    ["Child policy", snapshot.policies.childPolicy],
    ["Luggage", snapshot.policies.luggageGuidance],
    ["Clothing", snapshot.policies.clothingGuidance],
    ["Health preparation", snapshot.policies.healthPreparation],
    ["Important notes", snapshot.policies.importantNotes],
    ["Emergency contact", snapshot.policies.emergencyContact],
  ];

  return (
    <article className="proposal-document bg-ivory text-charcoal">
      {mode === "preview" ? (
        <div className="border-b border-champagne/40 bg-champagne/10 px-6 py-2 text-center text-[0.66rem] font-semibold uppercase tracking-[0.2em] text-gold-ink">
          Issued snapshot preview · version {snapshot.version} · figures frozen at issue
        </div>
      ) : null}

      <header className="relative isolate overflow-hidden bg-forest text-ivory">
        {snapshot.heroImage ? (
          <img src={snapshot.heroImage} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-45" />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest via-forest/70 to-forest/35" />
        <div className="mx-auto flex max-w-5xl flex-col justify-between gap-12 px-6 pb-12 pt-8 sm:px-10 sm:pb-16 sm:pt-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {operator.logoUrl ? (
                <img src={operator.logoUrl} alt={operator.companyName} className="h-11 w-11 border border-ivory/30 object-cover" />
              ) : (
                <span className="grid size-11 place-items-center border border-ivory/30"><Compass className="size-5" strokeWidth={1.3} /></span>
              )}
              <div>
                <p className="label-caps text-ivory/60">Proposal</p>
                <p className="font-display text-xl leading-tight">{operator.companyName}</p>
              </div>
            </div>
            <div className="text-right text-xs text-ivory/65">
              <p className="font-mono">{snapshot.reference}</p>
              <p className="mt-1">Version {snapshot.version}</p>
              <p>Issued {shortDate(snapshot.issuedAt)}</p>
            </div>
          </div>

          <div className="max-w-3xl">
            <p className="label-caps text-champagne">{labelize(snapshot.travelStyle)} · {snapshot.country}</p>
            <h1 className="font-display mt-4 text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.95]">{snapshot.title}</h1>
            {snapshot.introduction ? <p className="mt-5 max-w-2xl text-sm leading-relaxed text-ivory/80 sm:text-base">{snapshot.introduction}</p> : null}
            <div className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <div><p className="label-caps text-ivory/50">Prepared for</p><p className="mt-1 font-display text-xl">{snapshot.client.name || "Our guest"}</p></div>
              <div><p className="label-caps text-ivory/50">Travel dates</p><p className="mt-1">{dateRange(snapshot.startDate, snapshot.endDate)}</p></div>
              <div><p className="label-caps text-ivory/50">Journey</p><p className="mt-1">{snapshot.daysCount} days · {snapshot.nightsCount} nights</p></div>
              <div><p className="label-caps text-ivory/50">Travellers</p><p className="mt-1">{snapshot.adults} adults{snapshot.children ? ` · ${snapshot.children} children` : ""}</p></div>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-12 px-6 py-12 sm:px-10 sm:py-16">
        {snapshot.highlights.length ? (
          <section>
            <SectionTitle note="The moments that give this journey its shape.">A journey in brief</SectionTitle>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {snapshot.highlights.map((highlight) => (
                <li key={highlight} className="flex items-start gap-3 border-l border-champagne pl-4 text-sm leading-relaxed">
                  {highlight}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <SectionTitle note="Distances, properties and timings are those confirmed by the operator.">The days</SectionTitle>
          <ol className="mt-6 space-y-8">
            {snapshot.days.map((day, index) => {
              const meals = mealList(day.meals);
              const hasTransport = day.transport.vehicle || day.transport.guide || day.transport.distanceKm > 0 || day.transport.durationMin > 0 || day.transport.notes;
              return (
                <li key={`${day.date}-${index}`} className="grid gap-4 border-b border-forest/10 pb-8 last:border-none last:pb-0 sm:grid-cols-[110px_1fr]">
                  <div className="sm:border-r sm:border-forest/10 sm:pr-5">
                    <p className="font-display text-3xl leading-none text-forest">{String(index + 1).padStart(2, "0")}</p>
                    <p className="mt-2 label-caps text-charcoal/55">{shortDate(day.date)}</p>
                    <p className="mt-1 text-[0.68rem] uppercase tracking-[0.14em] text-gold-ink">{labelize(day.kind)}</p>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl leading-tight text-charcoal">{day.title || `Day ${index + 1}`}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-charcoal/55">
                      {day.destination ? <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> {day.destination}</span> : null}
                      {day.from || day.to ? <span>{[day.from, day.to].filter(Boolean).join(" → ")}</span> : null}
                      {day.startTime ? <span>Starts {day.startTime}</span> : null}
                    </p>
                    {day.description ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-charcoal/80">{day.description}</p> : null}

                    {day.activities.length ? (
                      <div className="mt-4">
                        <p className="label-caps text-charcoal/50">Included</p>
                        <ul className="mt-1.5 space-y-1.5">
                          {day.activities.filter((activity) => activity.title).map((activity, activityIndex) => (
                            <li key={`${activity.title}-${activityIndex}`} className="text-sm leading-relaxed">
                              <span className="font-semibold">{activity.title}</span>
                              {activity.startTime ? <span className="text-charcoal/55"> · {activity.startTime}</span> : null}
                              {activity.durationMin ? <span className="text-charcoal/55"> · {activity.durationMin} min</span> : null}
                              {activity.description ? <span className="block text-charcoal/70">{activity.description}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {day.optionalActivities.filter((activity) => activity.title).length ? (
                      <div className="mt-4">
                        <p className="label-caps text-charcoal/50">Optional</p>
                        <ul className="mt-1.5 space-y-1.5">
                          {day.optionalActivities.filter((activity) => activity.title).map((activity, activityIndex) => (
                            <li key={`${activity.title}-${activityIndex}`} className="text-sm leading-relaxed">
                              <span className="font-semibold">{activity.title}</span>
                              {activity.description ? <span className="block text-charcoal/70">{activity.description}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {day.images.length ? (
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {day.images.slice(0, 2).map((image) => <img key={image} src={image} alt="" className="aspect-[4/3] w-full border border-forest/10 object-cover" loading="lazy" />)}
                      </div>
                    ) : null}

                    <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-forest/10 pt-3 text-xs sm:grid-cols-2">
                      {day.accommodation.name ? (
                        <div className="sm:col-span-2">
                          <dt className="label-caps text-charcoal/45">Overnight</dt>
                          <dd className="mt-0.5 text-sm">
                            {day.accommodation.name}
                            {[day.accommodation.type, day.accommodation.roomType, day.accommodation.mealPlan].filter(Boolean).length
                              ? <span className="text-charcoal/60"> · {[day.accommodation.type, day.accommodation.roomType, day.accommodation.mealPlan].filter(Boolean).join(" · ")}</span>
                              : null}
                          </dd>
                        </div>
                      ) : null}
                      {meals.length ? <div><dt className="label-caps text-charcoal/45">Meals</dt><dd className="mt-0.5">{meals.join(" · ")}</dd></div> : null}
                      {hasTransport ? (
                        <div>
                          <dt className="label-caps text-charcoal/45">Transport</dt>
                          <dd className="mt-0.5">
                            {[day.transport.vehicle, day.transport.guide ? `Guide ${day.transport.guide}` : ""].filter(Boolean).join(" · ") || "Guided transfer"}
                            {day.transport.distanceKm ? <span className="block text-charcoal/55">{day.transport.distanceKm} km{day.transport.durationMin ? ` · approx. ${Math.floor(day.transport.durationMin / 60)}h ${day.transport.durationMin % 60}m` : ""}</span> : null}
                            {day.transport.notes ? <span className="block text-charcoal/55">{day.transport.notes}</span> : null}
                          </dd>
                        </div>
                      ) : null}
                      {day.parkVisits.length ? <div><dt className="label-caps text-charcoal/45">Parks</dt><dd className="mt-0.5">{day.parkVisits.join(" · ")}</dd></div> : null}
                      {day.included.length ? <div><dt className="label-caps text-charcoal/45">Day inclusions</dt><dd className="mt-0.5">{day.included.join(" · ")}</dd></div> : null}
                      {day.excluded.length ? <div><dt className="label-caps text-charcoal/45">Day exclusions</dt><dd className="mt-0.5">{day.excluded.join(" · ")}</dd></div> : null}
                    </dl>
                    {day.travelerNotes ? <p className="mt-3 border-l-2 border-champagne pl-3 text-xs leading-relaxed text-charcoal/65">{day.travelerNotes}</p> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {snapshot.optionalActivities.filter((activity) => activity.title).length ? (
          <section>
            <SectionTitle note="Available on request. These are not included in the journey price unless shown in the quotation.">Optional experiences</SectionTitle>
            <ul className="mt-5 divide-y divide-forest/10">
              {snapshot.optionalActivities.filter((activity) => activity.title).map((activity, index) => (
                <li key={`${activity.title}-${index}`} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="max-w-2xl">
                    <p className="font-semibold">{activity.title}</p>
                    {activity.description ? <p className="mt-0.5 text-sm leading-relaxed text-charcoal/70">{activity.description}</p> : null}
                  </div>
                  {activity.price ? <p className="text-sm tabular-nums">{money(activity.price, pricing.currency)}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <SectionTitle>What is included</SectionTitle>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="label-caps text-forest">Included</p>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
                {snapshot.inclusions.included.map((item) => <li key={item} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-champagne" />{item}</li>)}
                {snapshot.inclusions.included.length === 0 ? <li className="text-charcoal/55">See the day-by-day inclusions above.</li> : null}
              </ul>
            </div>
            <div>
              <p className="label-caps text-charcoal/60">Not included</p>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-charcoal/75">
                {snapshot.inclusions.excluded.map((item) => <li key={item} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-charcoal/30" />{item}</li>)}
                {snapshot.inclusions.excluded.length === 0 ? <li className="text-charcoal/55">Nothing recorded.</li> : null}
              </ul>
            </div>
            {([
              ["Accommodation", snapshot.inclusions.accommodation],
              ["Transport", snapshot.inclusions.transport],
              ["Park fees", snapshot.inclusions.parkFees],
              ["Activities", snapshot.inclusions.activities],
            ] as Array<[string, string]>).filter(([, value]) => value.trim()).map(([label, value]) => (
              <div key={label} className="border border-forest/10 bg-white/50 p-4">
                <p className="label-caps text-charcoal/45">{label}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-charcoal/75">{value}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-forest/15 bg-white/60">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
            <div className="border-b border-forest/15 p-6 sm:p-8 lg:border-b-0 lg:border-r">
              <p className="label-caps text-gold-ink">Your quotation</p>
              <p className="font-display mt-3 text-5xl leading-none text-forest">{money(pricing.total, pricing.currency)}</p>
              <p className="mt-2 text-sm text-charcoal/60">Total for {snapshot.adults + snapshot.children} travellers · {money(pricing.perPerson, pricing.currency)} per traveller</p>
              <dl className="mt-6 space-y-2 border-t border-forest/10 pt-4 text-sm">
                {pricing.taxes.filter((tax) => tax.amount > 0).map((tax) => (
                  <div key={tax.id} className="flex justify-between gap-3">
                    <dt className="text-charcoal/65">{tax.label}{pricing.taxMode === "inclusive" ? " (included)" : ""}</dt>
                    <dd className="tabular-nums">{money(tax.amount, pricing.currency)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-forest/10 pt-2">
                  <dt className="font-semibold">Deposit</dt>
                  <dd className="font-semibold tabular-nums">{money(pricing.deposit, pricing.currency)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/65">Balance</dt>
                  <dd className="tabular-nums">{money(pricing.balance, pricing.currency)}</dd>
                </div>
                {pricing.conversion ? (
                  <p className="pt-2 text-xs text-charcoal/55">
                    Reference conversion: {money(pricing.conversion.total, pricing.conversion.to)} at {pricing.conversion.rate} ({pricing.conversion.from} to {pricing.conversion.to}{pricing.conversion.asOf ? `, ${shortDate(pricing.conversion.asOf)}` : ""}). Charged in {pricing.currency}.
                  </p>
                ) : null}
              </dl>
            </div>
            <div className="p-6 sm:p-8">
              <p className="label-caps text-charcoal/55">Payment schedule</p>
              <ol className="mt-3 space-y-3">
                {pricing.schedule.map((entry) => (
                  <li key={entry.label} className="flex items-start justify-between gap-3 border-b border-forest/10 pb-3 text-sm last:border-none last:pb-0">
                    <div>
                      <p className="font-semibold">{entry.label}</p>
                      <p className="text-xs text-charcoal/55">Due {shortDate(entry.dueDate)}</p>
                    </div>
                    <p className="tabular-nums">{money(entry.amount, pricing.currency)}</p>
                  </li>
                ))}
              </ol>
              {pricing.optionalServices.length ? (
                <div className="mt-5 border-t border-forest/10 pt-4">
                  <p className="label-caps text-charcoal/55">Optional add-ons</p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {pricing.optionalServices.map((service) => (
                      <li key={service.id} className="flex justify-between gap-3">
                        <span>{service.label}</span>
                        <span className="tabular-nums">{money(service.price, pricing.currency)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs text-charcoal/55">Priced separately and not included in the total above.</p>
                </div>
              ) : null}
              <p className="mt-5 text-xs leading-relaxed text-charcoal/50">This proposal is valid until {shortDate(snapshot.expiresAt)}.</p>
            </div>
          </div>
        </section>

        {hasPolicies ? (
          <section>
            <SectionTitle note="Terms supplied by the operator for this journey.">Conditions</SectionTitle>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {policyEntries.filter(([, value]) => value.trim()).map(([label, value]) => (
                <div key={label}>
                  <p className="label-caps text-charcoal/50">{label}</p>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-charcoal/75">{value}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <footer className="border-t border-forest/15 pt-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="font-display text-2xl text-forest">{operator.companyName}</p>
              <div className="mt-2 space-y-0.5 text-sm text-charcoal/65">
                {operator.email ? <p>{operator.email}</p> : null}
                {operator.phone ? <p>{operator.phone}</p> : null}
                {operator.website ? <p>{operator.website}</p> : null}
                {operator.address ? <p>{operator.address}</p> : null}
              </div>
            </div>
            <div className="max-w-sm text-right text-xs leading-relaxed text-charcoal/50">
              <p className="font-mono">{snapshot.reference} · version {snapshot.version}</p>
              {operator.footerNote ? <p className="mt-2 whitespace-pre-line">{operator.footerNote}</p> : null}
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
