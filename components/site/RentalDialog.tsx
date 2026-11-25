import * as React from "react"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { btnPrimary, fieldClass } from "@/lib/styles"
import { ApiError, postJson } from "@/lib/api"
import {
  addDays,
  makeRentalNumber,
  rentalDays,
  rentalQuote,
  toISODate,
  type RentalItem,
} from "@/data/rentals"

type RentalDialogProps = {
  item: RentalItem
  onClose: () => void
}

export function RentalDialog({ item, onClose }: RentalDialogProps) {
  const [start, setStart] = React.useState(() => toISODate(addDays(new Date(), 1)))
  const [end, setEnd] = React.useState(() => toISODate(addDays(new Date(), 3)))
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  const number = React.useRef(makeRentalNumber())
  const [submitted, setSubmitted] = React.useState<{
    number: string
    start: string
    end: string
    days: number
    total: number
  } | null>(null)

  const days = rentalDays(start, end)
  const quote = rentalQuote(item, days)
  const fmt = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await postJson("/api/contact", {
        name,
        email,
        phone,
        topic: "Camera rental",
        message: [
          `Rental request ${number.current} — ${item.name} (${item.category})`,
          `Dates: ${fmt(start)} to ${fmt(end)} · ${days} ${days === 1 ? "day" : "days"}`,
          `Rate: $${item.dailyRate}/day · rental $${quote.rental} · deposit $${quote.deposit} · due at pickup $${quote.total}`,
          phone ? `Phone / WhatsApp: ${phone}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        newsletter: false,
      })
      setSubmitted({
        number: number.current,
        start,
        end,
        days,
        total: quote.total,
      })
      toast.success("Rental request sent")
    } catch (err) {
      setError((err as ApiError).message || "The request could not be sent.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-[min(94vw,960px)] gap-0 overflow-y-auto border-border bg-background p-0 sm:max-w-[min(94vw,960px)] md:overflow-hidden">
        {submitted ? (
          <div className="px-6 py-12 text-center sm:px-12">
            <p className="label-caps text-muted-foreground">Request {submitted.number}</p>
            <DialogTitle className="font-display type-section mt-4">
              Your rental request is received.
            </DialogTitle>
            <DialogDescription className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              {fmt(submitted.start)} to {fmt(submitted.end)} ({submitted.days}{" "}
              {submitted.days === 1 ? "day" : "days"}). The request is saved in
              the studio dashboard. James will check availability and reply by
              email; the dates are not reserved yet. No payment is taken online.
            </DialogDescription>
            <dl className="mx-auto mt-8 max-w-xs border-t border-border text-sm">
              <div className="flex items-center justify-between border-b border-border py-3">
                <dt className="text-muted-foreground">Rental</dt>
                <dd>${quote.rental.toLocaleString()}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-border py-3">
                <dt className="text-muted-foreground">Refundable deposit</dt>
                <dd>${quote.deposit.toLocaleString()}</dd>
              </div>
              <div className="flex items-center justify-between py-3 font-medium">
                <dt>Due at pickup</dt>
                <dd>${submitted.total.toLocaleString()}</dd>
              </div>
            </dl>
            <button type="button" onClick={onClose} className={`${btnPrimary} mt-8`}>
              Back to rentals
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-[0.85fr_1.15fr]">
            <div className="flex items-center justify-center overflow-hidden bg-secondary md:p-8">
              <img
                src={item.image}
                alt={item.name}
                className="h-40 w-full object-cover md:aspect-square md:h-auto md:max-w-sm"
              />
            </div>
            <div className="overflow-y-auto p-6 md:max-h-[85vh] md:p-8">
              <p className="label-caps text-muted-foreground">{item.category}</p>
              <DialogTitle className="font-display type-section mt-3">
                {item.name}
              </DialogTitle>
              <DialogDescription className="mt-2 text-xs text-muted-foreground">
                {item.spec}
              </DialogDescription>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>

              <div className="mt-5 border-t border-border pt-4">
                <p className="label-caps mb-2 text-muted-foreground">In the case</p>
                <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                  {item.includes.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 border-t border-border pt-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label-caps text-muted-foreground">Pickup</span>
                    <input
                      type="date"
                      required
                      value={start}
                      min={toISODate(new Date())}
                      onChange={(event) => {
                        const value = event.target.value
                        setStart(value)
                        if (value && value >= end) {
                          setEnd(toISODate(addDays(new Date(`${value}T00:00:00`), 2)))
                        }
                      }}
                      className={fieldClass}
                    />
                  </label>
                  <label className="block">
                    <span className="label-caps text-muted-foreground">Return</span>
                    <input
                      type="date"
                      required
                      value={end}
                      min={start}
                      onChange={(event) => setEnd(event.target.value)}
                      className={fieldClass}
                    />
                  </label>
                </div>

                <dl className="mt-5 space-y-2 border-y border-border py-4 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">
                      ${item.dailyRate} × {days} {days === 1 ? "day" : "days"}
                    </dt>
                    <dd>${quote.base.toLocaleString()}</dd>
                  </div>
                  {quote.discount > 0 && (
                    <div className="flex items-center justify-between text-[var(--site-brass)]">
                      <dt>Weekly discount (15%)</dt>
                      <dd>−${quote.discount.toLocaleString()}</dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Refundable deposit</dt>
                    <dd>${quote.deposit.toLocaleString()}</dd>
                  </div>
                  <div className="flex items-center justify-between pt-2 text-base font-medium">
                    <dt>Due at pickup</dt>
                    <dd>${quote.total.toLocaleString()}</dd>
                  </div>
                </dl>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label-caps text-muted-foreground">Name</span>
                    <input
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      className={fieldClass}
                    />
                  </label>
                  <label className="block">
                    <span className="label-caps text-muted-foreground">Email</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className={fieldClass}
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="label-caps text-muted-foreground">
                      Phone / WhatsApp
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="+255 …"
                      autoComplete="tel"
                      className={fieldClass}
                    />
                  </label>
                </div>

                {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

                <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full`}>
                  {busy ? "Sending request…" : "Request these dates"}
                </button>
                <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
                  The request goes straight to the studio dashboard. Dates are
                  only held once James confirms — no payment is taken online.
                </p>
              </form>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
