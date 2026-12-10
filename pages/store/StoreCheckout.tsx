import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useStoreCart } from "@/lib/store-cart";
import { getShipping, placeStoreOrder, validateDiscount } from "@/lib/store-client";
import { saveStoreOrder } from "@/lib/store-orders";
import { usePageMeta } from "@/lib/meta";
import { fieldClass, shell } from "@/lib/styles";
import {
  PAYMENT_METHODS,
  paymentMethodLabels,
  tzs,
  type StoreZone,
} from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { imageSources } from "@/lib/images";

type Form = {
  name: string;
  email: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  address: string;
  notes: string;
  zoneId: string;
  paymentMethod: string;
  newsletter: boolean;
};

const EMPTY: Form = {
  name: "",
  email: "",
  phone: "",
  country: "Tanzania",
  region: "",
  city: "",
  address: "",
  notes: "",
  zoneId: "",
  paymentMethod: "mpesa",
  newsletter: false,
};

export function StoreCheckoutPage() {
  const { navigate } = useRouter();
  const { lines, subtotal, count, clear } = useStoreCart();
  const [form, setForm] = useState<Form>(EMPTY);
  const [zones, setZones] = useState<StoreZone[]>([]);
  const [shippingLoading, setShippingLoading] = useState(true);
  const [shippingError, setShippingError] = useState("");
  const [shippingRetry, setShippingRetry] = useState(0);
  const [countries, setCountries] = useState<string[]>(["Tanzania"]);
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState<{ code: string; discount: number; kind: string; amount: number } | null>(null);
  const [discountError, setDiscountError] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const idempotency = useRef<string>(crypto.randomUUID());

  usePageMeta({
    title: "Checkout — Safari Store — James Mbise",
    description: "Checkout for the Safari Store by James Mbise. Test mode until live payments are connected.",
    path: "/safari-store/checkout",
  });

  useEffect(() => {
    const controller = new AbortController();
    setShippingLoading(true);
    setShippingError("");
    getShipping(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setZones(data.zones);
        if (data.countries.length) setCountries(data.countries);
        setShippingLoading(false);
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted) return;
        setShippingError(cause.message);
        setShippingLoading(false);
      });
    return () => controller.abort();
  }, [shippingRetry]);

  const availableZones = useMemo(
    () =>
      zones.filter((zone) =>
        zone.countries.some((entry) => entry.toLowerCase() === form.country.trim().toLowerCase()),
      ),
    [zones, form.country],
  );

  useEffect(() => {
    if (!availableZones.length) return;
    if (!availableZones.some((zone) => zone.id === form.zoneId)) {
      setForm((current) => ({ ...current, zoneId: availableZones[0].id }));
    }
  }, [availableZones, form.zoneId]);

  const zone = availableZones.find((entry) => entry.id === form.zoneId) ?? null;
  const merchandise = Math.max(0, subtotal - (discount?.discount ?? 0));
  const shipping =
    zone && zone.freeOver !== null && merchandise >= zone.freeOver ? 0 : zone?.fee ?? 0;
  const total = merchandise + shipping;

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function applyCode() {
    const trimmed = code.trim();
    if (!trimmed) return;
    setCheckingCode(true);
    setDiscountError("");
    try {
      const result = await validateDiscount(trimmed, subtotal);
      setDiscount(result.discount > 0 ? result : null);
      if (result.discount <= 0) setDiscountError("That code does not apply to this order.");
      else setCode(result.code);
    } catch (cause) {
      setDiscount(null);
      setDiscountError(cause instanceof Error ? cause.message : "That code is not valid.");
    } finally {
      setCheckingCode(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting || lines.length === 0) return;
    setError("");
    setSubmitting(true);
    try {
      if (!zone) {
        throw new Error("Shipping is not configured for that destination yet. Write to the studio and we will arrange it.");
      }
      const response = await placeStoreOrder({
        key: idempotency.current,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        country: form.country.trim(),
        region: form.region.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        notes: form.notes.trim(),
        shippingZoneId: zone.id,
        paymentMethod: form.paymentMethod,
        discountCode: discount?.code,
        newsletter: form.newsletter,
        items: lines.map((line) => ({ slug: line.slug, selections: line.selections, qty: line.qty })),
      });
      saveStoreOrder(response.order);
      clear();
      navigate("/safari-store/order-confirmation");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The order could not be placed. Please try again.");
      setSubmitting(false);
    }
  }

  if (lines.length === 0) {
    return (
      <StoreLayout>
        <main className={`${shell} flex min-h-[55vh] flex-col items-start justify-center py-16`}>
          <p className="label-caps text-muted-foreground">Checkout</p>
          <h1 className="font-display type-page mt-3">There is nothing to check out.</h1>
          <p className="mt-4 max-w-md text-base text-muted-foreground">
            Add a piece to the store bag first and the checkout will open here.
          </p>
          <Link
            to="/safari-store/collections"
            className="label-caps mt-8 inline-flex h-12 items-center border border-forest bg-forest px-6 text-ivory hover:border-forest-hover hover:bg-forest-hover"
          >
            Shop collections
          </Link>
        </main>
      </StoreLayout>
    );
  }

  return (
    <StoreLayout>
      <div className={`${shell} py-10 lg:py-14`}>
        <Link
          to="/safari-store/cart"
          className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Back to the bag
        </Link>
        <h1 className="font-display type-page mt-4">Checkout</h1>
        <p className="mt-3 max-w-2xl border border-store-gold/40 bg-store-sand/20 px-4 py-3 text-sm leading-relaxed">
          <strong className="font-medium">Test mode.</strong> No payment provider is connected yet,
          so no money is taken and nothing ships. Your order is saved for the studio as awaiting
          payment, and James will confirm payment and delivery with you directly.
        </p>

        <form onSubmit={submit} className="mt-8 grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
          <div className="space-y-8">
            <section>
              <h2 className="label-caps border-b border-border pb-3">Contact</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="label-caps text-muted-foreground">Full name</span>
                  <input
                    required
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) => set("name", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Email</span>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(event) => set("email", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Phone</span>
                  <input
                    required
                    type="tel"
                    autoComplete="tel"
                    placeholder="+255 …"
                    value={form.phone}
                    onChange={(event) => set("phone", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
              </div>
            </section>

            <section>
              <h2 className="label-caps border-b border-border pb-3">Delivery address</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label-caps text-muted-foreground">Country</span>
                  <select
                    value={form.country}
                    onChange={(event) => set("country", event.target.value)}
                    disabled={shippingLoading || !!shippingError}
                    className={`${fieldClass} mt-2 disabled:opacity-60`}
                  >
                    {countries.map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">Region or state</span>
                  <input
                    autoComplete="address-level1"
                    value={form.region}
                    onChange={(event) => set("region", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block">
                  <span className="label-caps text-muted-foreground">City or town</span>
                  <input
                    required
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(event) => set("city", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="label-caps text-muted-foreground">Delivery address</span>
                  <input
                    required
                    autoComplete="street-address"
                    placeholder="Street, building, landmark"
                    value={form.address}
                    onChange={(event) => set("address", event.target.value)}
                    className={`${fieldClass} mt-2`}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="label-caps text-muted-foreground">Order notes (optional)</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(event) => set("notes", event.target.value)}
                    placeholder="Gate code, delivery timing, gift note…"
                    className="mt-2 w-full border border-border bg-transparent px-4 py-3 text-base focus:border-foreground focus:outline-none"
                  />
                </label>
              </div>
            </section>

            <section>
              <h2 className="label-caps border-b border-border pb-3">Shipping method</h2>
              {shippingLoading ? (
                <p className="mt-4 text-sm text-muted-foreground" role="status">Checking delivery options…</p>
              ) : shippingError ? (
                <div role="alert" className="mt-4 border border-destructive/40 px-4 py-4 text-sm leading-relaxed">
                  <p className="text-destructive">Shipping options could not be loaded. {shippingError}</p>
                  <button
                    type="button"
                    onClick={() => setShippingRetry((value) => value + 1)}
                    className="label-caps mt-3 underline underline-offset-4"
                  >
                    Try shipping again
                  </button>
                </div>
              ) : availableZones.length === 0 ? (
                <p className="mt-4 border border-border bg-secondary/50 px-4 py-4 text-sm leading-relaxed">
                  Shipping to {form.country || "that destination"} has not been configured yet.
                  Write to{" "}
                  <a href="mailto:hello@jamesmbise.photo" className="underline underline-offset-2">
                    hello@jamesmbise.photo
                  </a>{" "}
                  and the studio will arrange it.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {availableZones.map((entry) => (
                    <label
                      key={entry.id}
                      className={`flex cursor-pointer items-start gap-3 border px-4 py-3.5 text-sm ${
                        form.zoneId === entry.id ? "border-foreground" : "border-border"
                      }`}
                    >
                      <input
                        type="radio"
                        name="zone"
                        checked={form.zoneId === entry.id}
                        onChange={() => set("zoneId", entry.id)}
                        className="mt-1 size-4 accent-foreground"
                      />
                      <span className="flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-medium">{entry.name}</span>
                          <span className="tabular-nums">{tzs(entry.fee)}</span>
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {entry.estimate}
                          {entry.freeOver !== null ? ` · free over ${tzs(entry.freeOver)}` : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="label-caps border-b border-border pb-3">Payment method</h2>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {PAYMENT_METHODS.map((method) => (
                  <label
                    key={method}
                    className={`flex cursor-pointer items-center gap-3 border px-4 py-3.5 text-sm ${
                      form.paymentMethod === method ? "border-foreground" : "border-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={form.paymentMethod === method}
                      onChange={() => set("paymentMethod", method)}
                      className="size-4 accent-foreground"
                    />
                    {paymentMethodLabels[method] ?? method}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                These methods are listed so the studio can quote the right channel. No provider is
                connected yet — an order placed today is recorded as awaiting payment.
              </p>
            </section>

            <label className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={form.newsletter}
                onChange={(event) => set("newsletter", event.target.checked)}
                className="mt-0.5 size-4 accent-store-gold"
              />
              <span>
                Email me occasionally about new wildlife designs and store releases. Optional —
                your order is placed either way.
              </span>
            </label>
          </div>

          <aside className="lg:sticky lg:top-36 lg:self-start">
            <div className="border border-border">
              <p className="label-caps border-b border-border px-5 py-3.5">
                Your order ({count})
              </p>
              <ul className="max-h-72 overflow-auto px-5">
                {lines.map((line) => (
                  <li key={line.key} className="flex gap-3 border-b border-border py-3.5 last:border-b-0">
                    <img
                      src={line.image}
                      {...imageSources(line.image, "48px")}
                      alt=""
                      width={48}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="h-16 w-12 shrink-0 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-tight">{line.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {line.variantLabel ? `${line.variantLabel} · ` : ""}×{line.qty}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm tabular-nums">{tzs(line.price * line.qty)}</p>
                  </li>
                ))}
              </ul>

              <div className="border-t border-border px-5 py-4">
                <details className="group">
                  <summary className="label-caps flex cursor-pointer list-none items-center justify-between gap-3 text-muted-foreground marker:content-none hover:text-foreground">
                    <span>Have a discount code?</span>
                    <span className="text-[11px] normal-case tracking-normal">Optional</span>
                  </summary>
                  <div className="mt-3 flex">
                    <input
                      value={code}
                      onChange={(event) => setCode(event.target.value.toUpperCase())}
                      placeholder="Enter code"
                      aria-label="Discount code (optional)"
                      className="h-10 min-w-0 flex-1 border border-border bg-transparent px-3 text-sm uppercase tracking-wide focus:border-foreground focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={applyCode}
                      disabled={checkingCode || !code.trim()}
                      className="label-caps h-10 border border-l-0 border-border px-4 hover:bg-foreground hover:text-background disabled:opacity-40"
                    >
                      {checkingCode ? "…" : "Apply"}
                    </button>
                  </div>
                  {discountError && <p role="alert" className="mt-2 text-xs text-destructive">{discountError}</p>}
                </details>
                {discount && (
                  <p className="mt-2 text-xs text-forest">
                    {discount.code} applied — {tzs(discount.discount)} off.
                  </p>
                )}
              </div>

              <dl className="space-y-2 border-t border-border px-5 py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="tabular-nums">{tzs(subtotal)}</dd>
                </div>
                {discount && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Discount</dt>
                    <dd className="tabular-nums">−{tzs(discount.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd className="tabular-nums">
                    {zone ? (shipping === 0 ? "Free" : tzs(shipping)) : "—"}
                  </dd>
                </div>
                {zone && <p className="text-xs text-muted-foreground">{zone.estimate}</p>}
                <div className="flex justify-between border-t border-border pt-3 text-base">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{tzs(total)}</dd>
                </div>
              </dl>

              <div className="border-t border-border p-5">
                <button
                  type="submit"
                  disabled={submitting || shippingLoading || !!shippingError || !zone || availableZones.length === 0}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 border border-forest bg-forest label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover disabled:pointer-events-none disabled:opacity-40"
                >
                  <Lock className="size-3.5" strokeWidth={1.75} />
                  {submitting ? "Placing order…" : "Place order"}
                </button>
                {error && (
                  <p role="alert" className="mt-3 border border-destructive/40 px-3 py-2 text-xs leading-relaxed text-destructive">
                    {error}
                  </p>
                )}
                <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                  Prices, stock, shipping and discounts are re-checked by the store server when you
                  place the order. Test mode — no card or mobile-money payment is processed.
                </p>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </StoreLayout>
  );
}
