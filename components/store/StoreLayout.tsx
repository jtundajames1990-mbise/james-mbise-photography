import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import { StoreNav } from "@/components/store/StoreNav";
import { BrandWordmark } from "@/components/site/BrandMark";
import { shell } from "@/lib/styles";

export function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <StoreNav />
      {children}
      <section className="mt-20 border-t border-ivory/15 bg-forest">
        <div className={`${shell} flex flex-wrap items-center gap-x-7 gap-y-2 py-5 label-caps text-mist`}>
          <BrandWordmark compact className="mr-1 -my-1" />
          <span aria-hidden className="hidden h-5 w-px bg-ivory/25 sm:block" />
          <Link to="/safari-store/collections" className="transition-colors hover:text-champagne">
            All collections
          </Link>
          <Link to="/shop" className="transition-colors hover:text-champagne">
            Wildlife prints
          </Link>
          <Link to="/safari-store/shipping-returns" className="transition-colors hover:text-champagne">
            Shipping &amp; returns
          </Link>
          <Link to="/contact" className="transition-colors hover:text-champagne">
            Ask about the store
          </Link>
          <a
            href="mailto:hello@jamesmbise.photo"
            className="ml-auto hidden transition-colors hover:text-champagne sm:inline"
          >
            hello@jamesmbise.photo
          </a>
        </div>
      </section>
    </>
  );
}
