import { ArrowRight, Minus, Plus, X } from "lucide-react";
import { Link } from "@/lib/router";
import { useCart } from "@/lib/cart";
import {
  getFrame,
  getSize,
  getWork,
  money,
} from "@/data/works";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { btnPrimary } from "@/lib/styles";
import { BagIcon } from "@/components/site/BagIcon";

export function CartSheet() {
  const {
    lines,
    count,
    subtotal,
    shipping,
    total,
    isOpen,
    openCart,
    closeCart,
    setQty,
    remove,
    lineTotal,
  } = useCart();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => (open ? openCart() : closeCart())}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l border-border bg-background p-0 sm:max-w-[440px]"
      >
        <SheetHeader className="border-b border-border px-6 py-5 text-left">
          <SheetTitle className="label-caps">
            Your selection ({String(count).padStart(2, "0")})
          </SheetTitle>
          <SheetDescription className="sr-only">
            Prints currently in your bag
          </SheetDescription>
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
            <BagIcon className="mb-2 size-10 text-champagne" />
            <p className="font-display text-3xl">Your bag is empty.</p>
            <p className="max-w-[26ch] text-sm text-muted-foreground">
              Every photograph is printed to order. Find a piece for your wall in
              the print room.
            </p>
            <Link to="/shop" onClick={closeCart} className={`${btnPrimary} mt-4`}>
              Browse prints
              <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-6">
              {lines.map((line) => {
                const work = getWork(line.workId);
                if (!work) return null;
                const size = getSize(line.size);
                const frame = getFrame(line.frame);
                return (
                  <li key={line.key} className="flex gap-4 border-b border-border py-5 last:border-b-0">
                    <Link
                      to={`/shop/${work.slug}`}
                      onClick={closeCart}
                      className="block w-20 shrink-0 overflow-hidden bg-secondary"
                    >
                      <img
                        src={work.image}
                        alt={work.title}
                        className="h-24 w-full object-cover"
                        loading="lazy"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          to={`/shop/${work.slug}`}
                          onClick={closeCart}
                          className="font-display text-lg leading-tight hover:opacity-70"
                        >
                          {work.title}
                        </Link>
                        <p className="text-sm tabular-nums">{money(lineTotal(line))}</p>
                      </div>
                      <p className="label-caps mt-1 text-muted-foreground">
                        {size.dimensions} · {frame.label}
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <div className="flex items-center border border-border">
                          <button
                            type="button"
                            className="grid size-11 place-items-center hover:bg-foreground/5"
                            aria-label={`Decrease quantity of ${work.title}`}
                            onClick={() => setQty(line.key, line.qty - 1)}
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm tabular-nums">{line.qty}</span>
                          <button
                            type="button"
                            className="grid size-11 place-items-center hover:bg-foreground/5"
                            aria-label={`Increase quantity of ${work.title}`}
                            onClick={() => setQty(line.key, line.qty + 1)}
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(line.key)}
                          className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        >
                          <X className="size-3" /> Remove
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-border px-6 py-5">
              <dl className="space-y-2 text-sm">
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
              <p className="mt-2 text-xs text-muted-foreground">
                Complimentary worldwide shipping over {money(300)}.
              </p>
              <Link to="/checkout" onClick={closeCart} className={`${btnPrimary} mt-4 w-full`}>
                Checkout
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
