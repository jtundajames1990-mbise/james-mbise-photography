import { useState } from "react"

import {
  rentalCategories,
  rentalItems,
  type RentalFilter,
  type RentalItem,
} from "@/data/rentals"
import { RentalDialog } from "@/components/site/RentalDialog"
import { btnOutline, shell } from "@/lib/styles"

function GearCard({
  item,
  onReserve,
}: {
  item: RentalItem
  onReserve: (item: RentalItem) => void
}) {
  return (
    <article className="group flex flex-col border border-border bg-background">
      <div className="img-zoom overflow-hidden bg-secondary">
        <img
          src={item.image}
          alt={item.name}
          loading="lazy"
          className="aspect-square w-full object-cover"
        />
      </div>
      <div className="flex flex-1 flex-col p-5 lg:p-6">
        <p className="label-caps text-muted-foreground">{item.category}</p>
        <h3 className="font-display type-card mt-2">{item.name}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{item.spec}</p>
        <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
          <div>
            <p className="text-sm">
              <span className="font-medium">${item.dailyRate}</span>
              <span className="text-muted-foreground"> / day</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              ${item.deposit} refundable deposit
            </p>
          </div>
          <button
            type="button"
            onClick={() => onReserve(item)}
            className="label-caps inline-flex h-10 items-center border border-foreground px-4 transition-colors hover:bg-foreground hover:text-background"
          >
            Reserve
          </button>
        </div>
      </div>
    </article>
  )
}

export function Rentals() {
  const [filter, setFilter] = useState<RentalFilter>("All")
  const [selected, setSelected] = useState<RentalItem | null>(null)

  const items =
    filter === "All" ? rentalItems : rentalItems.filter((item) => item.category === filter)

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <header className="max-w-3xl">
        <p className="label-caps text-muted-foreground">Gear rental</p>
        <h1 className="font-display type-page mt-3">Rentals</h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80">
          The bodies and long lenses I trust in the field, available to borrow
          for your own safari. Everything is cleaned, insured, and checked
          against the dust — pick up at the studio in Arusha or arrange
          delivery to your lodge or camp.
        </p>
      </header>

      <dl className="mt-10 grid gap-6 border-y border-border py-6 sm:grid-cols-3">
        <div>
          <dt className="label-caps text-muted-foreground">Rates</dt>
          <dd className="mt-2 text-sm text-foreground/80">
            Daily — 15% off for 7 days or more
          </dd>
        </div>
        <div>
          <dt className="label-caps text-muted-foreground">Deposit</dt>
          <dd className="mt-2 text-sm text-foreground/80">
            Refundable, returned with the gear
          </dd>
        </div>
        <div>
          <dt className="label-caps text-muted-foreground">Included</dt>
          <dd className="mt-2 text-sm text-foreground/80">
            Insurance, cases, and a field setup
          </dd>
        </div>
      </dl>

      <div className="mt-10 flex flex-wrap items-center gap-2">
        {rentalCategories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFilter(category)}
            aria-pressed={filter === category}
            className={`label-caps inline-flex h-10 items-center border px-4 transition-colors ${
              filter === category
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
        {items.map((item) => (
          <GearCard key={item.slug} item={item} onReserve={setSelected} />
        ))}
      </div>

      <section className="mt-20 border border-border p-8 lg:p-12">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <h2 className="font-display type-section">
              Not sure what to pack for your safari?
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/80">
              Tell me where you are going and what you hope to see, and
              I&rsquo;ll suggest a kit — a body and a zoom for a first safari,
              or the 600mm and a converter for the migration. Long lenses are
              booked early in season, so write ahead.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <a href="mailto:hello@jamesmbise.photo" className={btnOutline}>
              Ask about a kit
            </a>
          </div>
        </div>
      </section>

      {selected && (
        <RentalDialog item={selected} onClose={() => setSelected(null)} />
      )}
    </main>
  )
}
