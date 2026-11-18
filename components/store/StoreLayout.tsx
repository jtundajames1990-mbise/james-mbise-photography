import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import { StoreNav } from "@/components/store/StoreNav";
import { shell } from "@/lib/styles";

export function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <StoreNav />
      {children}
      <section className="mt-20 border-t border-border bg-secondary/50">
        <div className={`${shell} grid gap-8 py-10 sm:grid-cols-3 sm:gap-10`}>
          <div>
            <p className="store-display text-lg">Safari Store</p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Field clothing, safari gear and merchandise printed with James
              Mbise&rsquo;s original Tanzanian wildlife photography.
            </p>
          </div>
          <div>
            <p className="label-caps text-muted-foreground">Shop</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/safari-store/collections" className="hover:underline">All collections</Link></li>
              <li><Link to="/shop" className="hover:underline">Wildlife prints</Link></li>
              <li><Link to="/safari-store/shipping-returns" className="hover:underline">Shipping &amp; returns</Link></li>
            </ul>
          </div>
          <div>
            <p className="label-caps text-muted-foreground">Studio</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/contact" className="hover:underline">Ask about the store</Link></li>
              <li><a href="mailto:hello@jamesmbise.photo" className="hover:underline">hello@jamesmbise.photo</a></li>
              <li><Link to="/rentals" className="hover:underline">Camera rentals</Link></li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
