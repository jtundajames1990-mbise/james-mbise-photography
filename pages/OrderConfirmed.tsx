import { useState } from "react";
import { Check } from "lucide-react";
import { Link } from "@/lib/router";
import { money } from "@/data/works";
import { readOrder } from "@/lib/orders";
import { btnPrimary, btnOutline, shell } from "@/lib/styles";

export function OrderConfirmed() {
  const [order] = useState(readOrder);

  if (!order) {
    return (
      <main className={`${shell} flex min-h-[50vh] flex-col items-start justify-center py-24`}>
        <p className="label-caps text-muted-foreground">Order</p>
        <h1 className="font-display type-page mt-3">No recent order found.</h1>
        <p className="mt-4 max-w-md text-base text-muted-foreground">
          If you just placed an order in this browser, its confirmation may have
          expired. Otherwise, start from the print room.
        </p>
        <Link to="/shop" className={`${btnPrimary} mt-8`}>
          Visit the print room
        </Link>
      </main>
    );
  }

  const firstName = order.name.split(" ")[0] || "there";

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <div>
          <p className="inline-flex items-center gap-2 label-caps text-muted-foreground">
            <span className="grid size-6 place-items-center bg-foreground text-background">
              <Check className="size-3.5" strokeWidth={2.5} />
            </span>
            Order received
          </p>
          <h1 className="font-display type-page mt-4">
            Thank you, {firstName}.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-foreground/80">
            Your order <span className="font-medium text-foreground">{order.number}</span>{" "}
            is saved in the studio dashboard. James reviews every order and will
            follow up at {order.email}.
          </p>
          <p className="mt-4 max-w-lg border border-border bg-secondary/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            A receipt and invoice{" "}
            {order.invoiceNumber && (
              <span className="font-medium text-foreground">{order.invoiceNumber}</span>
            )}{" "}
            were generated automatically and saved to the studio. Payment is
            still simulated — no card was charged and nothing ships from this
            demo checkout.
          </p>

          <div className="mt-10">
            <p className="label-caps border-b border-border pb-3">Ship to</p>
            <p className="mt-4 text-sm leading-relaxed text-foreground/85">
              {order.name}
              <br />
              {order.address}
            </p>
          </div>

          <div className="mt-10 flex flex-wrap gap-3">
            {order.invoiceNumber && (
              <Link to={`/invoice/${order.invoiceNumber}`} className={btnPrimary}>
                View your invoice
              </Link>
            )}
            <Link to="/shop" className={order.invoiceNumber ? btnOutline : btnPrimary}>
              Back to the print room
            </Link>
            <Link to="/work" className={btnOutline}>
              Browse the collection
            </Link>
          </div>
        </div>

        <aside>
          <div className="border border-border">
            <p className="label-caps border-b border-border px-6 py-4">
              Your prints ({order.items.reduce((sum, item) => sum + item.qty, 0)})
            </p>
            <ul className="px-6">
              {order.items.map((item) => (
                <li
                  key={`${item.workSlug}-${item.sizeLabel}-${item.frameLabel}`}
                  className="flex gap-4 border-b border-border py-4 last:border-b-0"
                >
                  <img
                    src={item.image}
                    alt=""
                    className="h-24 w-20 shrink-0 object-cover"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-lg leading-tight">{item.title}</p>
                      <p className="text-sm tabular-nums">
                        {money(item.unitPrice * item.qty)}
                      </p>
                    </div>
                    <p className="label-caps mt-1 text-muted-foreground">
                      {item.sizeDimensions} · {item.frameLabel} · ×{item.qty}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-border px-6 py-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{money(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Shipping</dt>
                <dd className="tabular-nums">
                  {order.shipping === 0 ? "Complimentary" : money(order.shipping)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(order.total)}</dd>
              </div>
            </dl>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Placed {new Date(order.placedAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </aside>
      </div>
    </main>
  );
}
