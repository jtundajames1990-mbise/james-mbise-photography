import { useEffect, useState } from "react";
import { ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { Link } from "@/lib/router";
import { MAX_STORE_QTY, useStoreCart } from "@/lib/store-cart";
import { getShipping } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { shell } from "@/lib/styles";
import { tzs, type StoreZone } from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { imageSources } from "@/lib/images";

export function StoreCartPage() {
  const { lines, subtotal, count, setQty, remove, clear } = useStoreCart();
  const [zones, setZones] = useState<StoreZone[]>([]);
  const [shippingLoading, setShippingLoading] = useState(true);
  const [shippingError, setShippingError] = useState("");
  const [retry, setRetry] = useState(0);

  usePageMeta({
    title: "Your bag — Safari Store — James Mbise",
    description: "Review the pieces in your Safari Store bag before checkout.",
    path: "/safari-store/cart",
  });

  useEffect(() => {
    const controller = new AbortController();
    setShippingLoading(true);
    setShippingError("");
    getShipping(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setZones(data.zones);
        setShippingLoading(false);
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted) return;
        setShippingError(cause.message);
        setShippingLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const lowestFee = zones.length ? Math.min(...zones.map((zone) => zone.fee)) : null;
  const demoLines = lines.filter((line) => line.demo).length;

  if (lines.length === 0) {
    return (
      <StoreLayout>
        <main className={`${shell} flex min-h-[55vh] flex-col items-start justify-center py-16`}>
          <p className="label-caps text-muted-foreground">Your bag</p>
          <h1 className="font-display type-page mt-3">Empty, for now.</h1>
          <p className="mt-4 max-w-md text-base text-muted-foreground">
            Nothing is in the store bag yet. Field clothing, camera carry and
            photography merchandise are waiting in the collections.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/safari-store/collections"
              className="label-caps inline-flex h-12 items-center border border-forest bg-forest px-6 text-ivory hover:border-forest-hover hover:bg-forest-hover"
            >
              Shop collections
            </Link>
            <Link
              to="/shop"
              className="label-caps inline-flex h-12 items-center border border-foreground/40 px-6 hover:border-foreground"
            >
              Browse prints
            </Link>
          </div>
        </main>
      </StoreLayout>
    );
  }

  return (
    <StoreLayout>
      <div className={`${shell} py-12 lg:py-16`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-caps text-muted-foreground">Your bag</p>
            <h1 className="font-display type-page mt-3">
              {count} {count === 1 ? "piece" : "pieces"}
            </h1>
          </div>
          <button
            type="button"
            onClick={clear}
            className="label-caps text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Empty the bag
          </button>
        </div>

        {demoLines > 0 && (
          <p className="mt-6 border border-store-gold/40 bg-store-sand/20 px-4 py-3 text-xs leading-relaxed">
            {demoLines === 1 ? "One piece in" : `${demoLines} pieces in`} this bag {demoLines === 1 ? "is" : "are"}{" "}
            from the demo catalogue. Checkout runs in test mode — no payment is taken and nothing
            ships.
          </p>
        )}

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
          <ul className="divide-y divide-border border-y border-border">
            {lines.map((line) => (
              <li key={line.key} className="flex gap-4 py-5 sm:gap-6">
                <Link to={`/safari-store/product/${line.slug}`} className="shrink-0">
                  <img
                    src={line.image}
                    {...imageSources(line.image, "112px")}
                    alt={line.name}
                    width={112}
                    height={144}
                    loading="lazy"
                    decoding="async"
                    className="h-32 w-24 object-cover sm:h-36 sm:w-28"
                  />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-display text-lg leading-tight">{line.name}</p>
                      {line.variantLabel && (
                        <p className="label-caps mt-1.5 text-muted-foreground">{line.variantLabel}</p>
                      )}
                      {line.demo && <p className="mt-1 text-xs text-store-gold">Demo product</p>}
                    </div>
                    <p className="shrink-0 text-sm tabular-nums">{tzs(line.price * line.qty)}</p>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-4 pt-4">
                    <div className="flex h-11 items-center border border-border">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${line.name}`}
                        onClick={() => setQty(line.key, line.qty - 1)}
                        className="grid size-11 place-items-center hover:bg-foreground/5"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-9 text-center text-sm tabular-nums">{line.qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${line.name}`}
                        onClick={() => setQty(line.key, line.qty + 1)}
                        disabled={line.qty >= MAX_STORE_QTY}
                        className="grid size-11 place-items-center hover:bg-foreground/5 disabled:opacity-30"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-4">
                      <p className="hidden text-xs text-muted-foreground sm:block">
                        {tzs(line.price)} each
                      </p>
                      <button
                        type="button"
                        aria-label={`Remove ${line.name}`}
                        onClick={() => remove(line.key)}
                        className="grid size-11 place-items-center border border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                      >
                        <Trash2 className="size-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="lg:sticky lg:top-36 lg:self-start">
            <div className="border border-border p-6">
              <p className="label-caps border-b border-border pb-3">Order summary</p>
              <dl className="space-y-2.5 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    Subtotal ({count} {count === 1 ? "piece" : "pieces"})
                  </dt>
                  <dd className="tabular-nums">{tzs(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd className="text-right text-muted-foreground">
                    {shippingLoading
                      ? "Checking…"
                      : shippingError
                        ? "Unavailable"
                        : lowestFee !== null
                          ? `From ${tzs(lowestFee)}`
                          : "At checkout"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Discounts</dt>
                  <dd className="text-muted-foreground">At checkout</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base">
                  <dt>Estimated total</dt>
                  <dd className="tabular-nums">{tzs(subtotal)}</dd>
                </div>
              </dl>
              {shippingError && (
                <div role="alert" className="mt-4 border border-destructive/40 px-3 py-3 text-xs leading-relaxed">
                  <p className="text-destructive">Shipping options could not be loaded. {shippingError}</p>
                  <button
                    type="button"
                    onClick={() => setRetry((value) => value + 1)}
                    className="label-caps mt-2 underline underline-offset-4"
                  >
                    Try shipping again
                  </button>
                </div>
              )}
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Shipping and any discount are confirmed on the server when the order is placed.
                Stock is checked again before the order is accepted.
              </p>
              <Link
                to="/safari-store/checkout"
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 border border-forest bg-forest label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover"
              >
                Continue to checkout <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/safari-store/collections"
                className="label-caps mt-4 block text-center text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Keep shopping
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </StoreLayout>
  );
}
