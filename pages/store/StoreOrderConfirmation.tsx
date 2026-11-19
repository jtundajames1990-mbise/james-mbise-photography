import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Link } from "@/lib/router";
import { readStoreOrder } from "@/lib/store-orders";
import { lookupStoreOrder } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { fieldClass, btnPrimary, shell } from "@/lib/styles";
import {
  orderStatusLabels,
  paymentMethodLabels,
  paymentStatusLabels,
  tzs,
  type StoreOrder,
} from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";

function OrderSummary({ order }: { order: StoreOrder }) {
  const placed = new Date(order.placedAt);
  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <div>
        <p className="inline-flex items-center gap-2 label-caps text-muted-foreground">
          <span className="grid size-6 place-items-center bg-store-forest text-store-paper">
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>
          Order received
        </p>
        <h1 className="font-display type-page mt-4">
          Thank you, {order.customer.name.split(" ")[0] || "there"}.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-foreground/80">
          Order <span className="font-medium text-foreground">{order.number}</span> is saved with the
          studio. A copy of the details goes to {order.customer.email}.
        </p>

        <p className="mt-5 max-w-lg border border-store-gold/40 bg-store-sand/20 px-4 py-3 text-sm leading-relaxed">
          <strong className="font-medium">Test mode.</strong> No payment has been taken. The order is
          held as <span className="font-medium">{orderStatusLabels[order.status] ?? order.status}</span> until
          James confirms the payment channel ({paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod})
          with you and marks it paid.
        </p>

        <dl className="mt-8 grid gap-x-8 gap-y-4 border-y border-border py-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="label-caps text-muted-foreground">Placed</dt>
            <dd className="mt-1">
              {placed.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
            </dd>
          </div>
          <div>
            <dt className="label-caps text-muted-foreground">Order status</dt>
            <dd className="mt-1">{orderStatusLabels[order.status] ?? order.status}</dd>
          </div>
          <div>
            <dt className="label-caps text-muted-foreground">Payment</dt>
            <dd className="mt-1">
              {paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod} ·{" "}
              {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus}
            </dd>
          </div>
          <div>
            <dt className="label-caps text-muted-foreground">Shipping</dt>
            <dd className="mt-1">
              {order.shippingZone}
              {order.shippingEstimate ? ` · ${order.shippingEstimate}` : ""}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="label-caps text-muted-foreground">Deliver to</dt>
            <dd className="mt-1 leading-relaxed">
              {order.customer.name}
              <br />
              {order.customer.address}
              <br />
              {[order.customer.city, order.customer.region, order.customer.country].filter(Boolean).join(", ")}
              <br />
              {order.customer.phone}
            </dd>
          </div>
          {order.customer.notes && (
            <div className="sm:col-span-2">
              <dt className="label-caps text-muted-foreground">Notes</dt>
              <dd className="mt-1 leading-relaxed">{order.customer.notes}</dd>
            </div>
          )}
        </dl>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/safari-store/collections" className={btnPrimary}>
            Keep exploring the store
          </Link>
          <Link
            to="/contact"
            className="label-caps inline-flex h-12 items-center border border-foreground/40 px-6 hover:border-foreground"
          >
            Contact the studio
          </Link>
        </div>
      </div>

      <aside>
        <div className="border border-border">
          <p className="label-caps border-b border-border px-5 py-3.5">
            Your pieces ({order.items.reduce((sum, item) => sum + item.qty, 0)})
          </p>
          <ul className="px-5">
            {order.items.map((item) => (
              <li key={`${item.slug}-${item.variantLabel}`} className="flex gap-4 border-b border-border py-4 last:border-b-0">
                <img src={item.image} alt="" className="h-24 w-20 shrink-0 object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-lg leading-tight">{item.name}</p>
                    <p className="shrink-0 text-sm tabular-nums">{tzs(item.price * item.qty)}</p>
                  </div>
                  <p className="label-caps mt-1 text-muted-foreground">
                    {item.variantLabel ? `${item.variantLabel} · ` : ""}×{item.qty}
                  </p>
                  {item.demo && <p className="mt-1 text-xs text-store-gold">Demo product</p>}
                </div>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-border px-5 py-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{tzs(order.subtotal)}</dd>
            </div>
            {order.discountTotal > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  Discount{order.discountCode ? ` (${order.discountCode})` : ""}
                </dt>
                <dd className="tabular-nums">−{tzs(order.discountTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd className="tabular-nums">{order.shipping === 0 ? "Free" : tzs(order.shipping)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base">
              <dt>Total</dt>
              <dd className="tabular-nums">{tzs(order.total)}</dd>
            </div>
          </dl>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Keep this order number: <span className="font-medium text-foreground">{order.number}</span>. The
          studio can find your order with it and the email used at checkout.
        </p>
      </aside>
    </div>
  );
}

export function StoreOrderConfirmationPage() {
  const [order, setOrder] = useState<StoreOrder | null>(readStoreOrder);
  const [number, setNumber] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  usePageMeta({
    title: order ? `Order ${order.number} — Safari Store` : "Order lookup — Safari Store",
    description: "Safari Store order confirmation and order lookup.",
    path: "/safari-store/order-confirmation",
  });

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const found = await lookupStoreOrder(number.trim().toUpperCase(), email.trim());
      setOrder(found);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That order could not be found.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <StoreLayout>
      <div className={`${shell} py-12 lg:py-16`}>
        {order ? (
          <OrderSummary order={order} />
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
            <div>
              <p className="label-caps text-muted-foreground">Order lookup</p>
              <h1 className="font-display type-page mt-3">Find your order.</h1>
              <p className="mt-4 max-w-md text-base leading-relaxed text-foreground/80">
                Enter the order number from your confirmation email and the email address used at
                checkout.
              </p>
            </div>
            <form onSubmit={lookup} className="max-w-md space-y-4">
              <label className="block">
                <span className="label-caps text-muted-foreground">Order number</span>
                <input
                  required
                  value={number}
                  onChange={(event) => setNumber(event.target.value.toUpperCase())}
                  placeholder="SS-XXXXXX"
                  className={`${fieldClass} mt-2`}
                />
              </label>
              <label className="block">
                <span className="label-caps text-muted-foreground">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={`${fieldClass} mt-2`}
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 items-center border border-forest bg-forest px-7 label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover disabled:opacity-40"
              >
                {loading ? "Looking…" : "Find order"}
              </button>
              {error && (
                <p role="alert" className="border border-destructive/40 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}
            </form>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
