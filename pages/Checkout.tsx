import { useRef, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useCart } from "@/lib/cart";
import {
  getFrame,
  getSize,
  getWork,
  money,
} from "@/data/works";
import { saveOrder, type Order, type OrderItem } from "@/lib/orders";
import { ApiError, postJson } from "@/lib/api";
import { btnPrimary, fieldClass, shell } from "@/lib/styles";

const countries = [
  "Tanzania",
  "Kenya",
  "Uganda",
  "Rwanda",
  "United Kingdom",
  "Germany",
  "France",
  "Portugal",
  "Spain",
  "Netherlands",
  "Italy",
  "Sweden",
  "Denmark",
  "United States",
  "Canada",
  "Australia",
  "Other",
];

export function Checkout() {
  const { lines, subtotal, shipping, total, clear, lineTotal } = useCart();
  const { navigate } = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const orderKey = useRef(crypto.randomUUID());

  if (lines.length === 0) {
    return (
      <main className={`${shell} flex min-h-[50vh] flex-col items-start justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Checkout</p>
        <h1 className="font-display type-page mt-3">Your bag is empty.</h1>
        <p className="mt-4 max-w-md text-base text-muted-foreground">
          Add a print to the bag and it will appear here, ready to be made for
          your wall.
        </p>
        <Link to="/shop" className={`${btnPrimary} mt-8`}>
          Browse the print room
        </Link>
      </main>
    );
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const data = new FormData(event.currentTarget);

    const firstName = String(data.get("firstName") ?? "").trim();
    const lastName = String(data.get("lastName") ?? "").trim();
    const name = `${firstName} ${lastName}`.trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const address = [
      String(data.get("address") ?? "").trim(),
      `${String(data.get("postalCode") ?? "").trim()} ${String(data.get("city") ?? "").trim()}`,
      String(data.get("country") ?? "").trim(),
    ]
      .filter(Boolean)
      .join(", ");

    setSubmitting(true);
    setError("");
    try {
      const result = await postJson("/api/orders", {
        key: orderKey.current,
        name,
        email,
        phone,
        address,
        newsletter: data.get("newsletter") === "on",
        items: lines.map((line) => ({
          slug: line.workId,
          size: line.size,
          frame: line.frame,
          qty: line.qty,
        })),
      });

      if (
        typeof result.number !== "string" ||
        typeof result.placedAt !== "string" ||
        !Array.isArray(result.items) ||
        typeof result.total !== "number"
      ) {
        throw new ApiError("The order response was incomplete.", "invalid_response");
      }

      const order: Order = {
        number: result.number,
        placedAt: result.placedAt,
        name,
        email,
        address,
        items: result.items as OrderItem[],
        subtotal: Number(result.subtotal),
        shipping: Number(result.shipping),
        total: result.total,
        invoiceNumber: typeof result.invoiceNumber === "string" ? result.invoiceNumber : undefined,
      };

      saveOrder(order);
      orderKey.current = crypto.randomUUID();
      clear();
      navigate("/order/confirmation");
    } catch (err) {
      setError((err as ApiError).message || "The order could not be placed.");
      setSubmitting(false);
    }
  };

  return (
    <main className={`${shell} py-10 lg:py-16`}>
      <Link
        to="/shop"
        className="label-caps inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> Continue browsing
      </Link>

      <div className="mt-6 grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-20">
        <form onSubmit={handleSubmit} className="space-y-10">
          <div>
            <h1 className="font-display type-page">Checkout</h1>
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-3.5" />
              Test checkout — no payment is taken and no card details are stored.
            </p>
          </div>

          <fieldset>
            <legend className="label-caps border-b border-border pb-3">1 — Contact</legend>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="email" className="label-caps mb-2 block">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  className={fieldClass}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label htmlFor="phone" className="label-caps mb-2 block">
                  Phone / WhatsApp
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  className={fieldClass}
                  placeholder="+255 …"
                />
              </div>
            </div>
            <label className="mt-4 flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
              <input type="checkbox" name="newsletter" className="mt-0.5 size-4 accent-foreground" />
              Send me occasional offers and new print releases.
            </label>
          </fieldset>

          <fieldset>
            <legend className="label-caps border-b border-border pb-3">2 — Shipping</legend>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className="label-caps mb-2 block">
                  First name
                </label>
                <input
                  id="firstName"
                  name="firstName"
                  required
                  autoComplete="given-name"
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="lastName" className="label-caps mb-2 block">
                  Last name
                </label>
                <input
                  id="lastName"
                  name="lastName"
                  required
                  autoComplete="family-name"
                  className={fieldClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="address" className="label-caps mb-2 block">
                  Address
                </label>
                <input
                  id="address"
                  name="address"
                  required
                  autoComplete="street-address"
                  className={fieldClass}
                  placeholder="Street and number"
                />
              </div>
              <div>
                <label htmlFor="postalCode" className="label-caps mb-2 block">
                  Postal code
                </label>
                <input
                  id="postalCode"
                  name="postalCode"
                  required
                  autoComplete="postal-code"
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="city" className="label-caps mb-2 block">
                  City
                </label>
                <input
                  id="city"
                  name="city"
                  required
                  autoComplete="address-level2"
                  className={fieldClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="country" className="label-caps mb-2 block">
                  Country
                </label>
                <select
                  id="country"
                  name="country"
                  required
                  autoComplete="country-name"
                  className={fieldClass}
                  defaultValue="Tanzania"
                >
                  {countries.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend className="label-caps border-b border-border pb-3">3 — Payment</legend>
            <div className="mt-4 border border-border bg-secondary/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              This checkout runs in test mode while no payment provider is
              connected. Card fields are illustrative — nothing is charged,
              transmitted, or stored.
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="cardNumber" className="label-caps mb-2 block">
                  Card number
                </label>
                <input
                  id="cardNumber"
                  name="cardNumber"
                  required
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="expiry" className="label-caps mb-2 block">
                  Expiry
                </label>
                <input
                  id="expiry"
                  name="expiry"
                  required
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  placeholder="12 / 28"
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="cvc" className="label-caps mb-2 block">
                  CVC
                </label>
                <input
                  id="cvc"
                  name="cvc"
                  required
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  placeholder="123"
                  className={fieldClass}
                />
              </div>
            </div>
          </fieldset>

          <div className="border-t border-border pt-6">
            {error && (
              <p className="mb-4 border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <button type="submit" disabled={submitting} className={`${btnPrimary} h-14 w-full`}>
              {submitting ? "Placing order…" : `Place order — ${money(total)}`}
            </button>
            <p className="mt-3 text-xs text-muted-foreground">
              Test payment — the order is saved for the studio, but no card is
              charged. Your email and phone are stored so James can follow up.
            </p>
          </div>
        </form>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="border border-border">
            <p className="label-caps border-b border-border px-6 py-4">
              Order summary
            </p>
            <ul className="px-6">
              {lines.map((line) => {
                const work = getWork(line.workId)!;
                const size = getSize(line.size);
                const frame = getFrame(line.frame);
                return (
                  <li key={line.key} className="flex gap-4 border-b border-border py-4 last:border-b-0">
                    <img
                      src={work.image}
                      alt=""
                      className="h-20 w-16 shrink-0 object-cover"
                      loading="lazy"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-display text-lg leading-tight">{work.title}</p>
                        <p className="text-sm tabular-nums">{money(lineTotal(line))}</p>
                      </div>
                      <p className="label-caps mt-1 text-muted-foreground">
                        {size.dimensions} · {frame.label} · ×{line.qty}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className="space-y-2 border-t border-border px-6 py-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{money(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Shipping</dt>
                <dd className="tabular-nums">
                  {shipping === 0 ? "Complimentary" : money(shipping)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(total)}</dd>
              </div>
            </dl>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Prints ship within 5–7 working days in rigid archival packaging.
            Free shipping on orders over {money(300)}.
          </p>
        </aside>
      </div>
    </main>
  );
}
