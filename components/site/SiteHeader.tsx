import { useState } from "react";
import { Menu, ShoppingBag, UserRound } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useCart } from "@/lib/cart";
import { useStoreCart } from "@/lib/store-cart";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { shell } from "@/lib/styles";
import { BrandMark } from "@/components/site/BrandMark";

const nav = [
  { to: "/work", label: "Work" },
  { to: "/shop", label: "Prints" },
  { to: "/safari-store", label: "Safari Store" },
  { to: "/safaris", label: "Safaris" },
  { to: "/journal", label: "Journal" },
  { to: "/rentals", label: "Rentals" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const { path, navigate } = useRouter();
  const { count: printCount, openCart } = useCart();
  const { count: storeCount } = useStoreCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const inStore = path === "/safari-store" || path.startsWith("/safari-store/");
  const count = inStore ? storeCount : printCount;

  const openBag = () => {
    if (inStore) navigate("/safari-store/cart");
    else openCart();
  };

  const isActive = (to: string) =>
    path === to || path.startsWith(`${to}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-deep/95 backdrop-blur-md">
      <div className={`${shell} flex h-16 items-center justify-between gap-6 lg:h-20`}>
        <div className="flex items-center gap-6">
          <button
            type="button"
            className="-ml-2 grid size-10 place-items-center lg:hidden"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="size-5" strokeWidth={1.5} />
          </button>
          <Link
            to="/"
            className="flex items-center gap-2.5 hover:opacity-70"
            aria-label="James Mbise — home"
          >
            <BrandMark className="size-7 shrink-0 lg:size-8" />
            <span className="font-display text-[17px] leading-none tracking-[0.18em] sm:text-[19px] lg:text-[21px] lg:tracking-[0.22em]">
              JAMES MBISE
            </span>
          </Link>
          <span className="label-caps hidden text-muted-foreground xl:inline">
            Wildlife photography · Tanzania
          </span>
        </div>

        <nav className="hidden items-center gap-4 lg:flex xl:gap-7" aria-label="Primary">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`label-caps border-b pb-1 transition-colors ${
                isActive(item.to)
                  ? "border-champagne text-ivory"
                  : "border-transparent text-mist hover:text-ivory"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            to="/account"
            className="inline-flex items-center gap-2 label-caps text-muted-foreground transition-colors hover:text-ivory"
            aria-label="Your account"
          >
            <UserRound className="size-4" strokeWidth={1.5} />
            <span className="hidden xl:inline">Account</span>
          </Link>
          <button
            type="button"
            onClick={openBag}
            className="group inline-flex items-center gap-2 label-caps text-foreground"
            aria-label={`${inStore ? "Open store bag" : "Open cart"}, ${count} ${count === 1 ? "item" : "items"}`}
          >
            <ShoppingBag className="size-4 transition-transform group-hover:-translate-y-0.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Bag</span>
            <span className="tabular-nums">[{String(count).padStart(2, "0")}]</span>
          </button>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[86%] max-w-xs gap-0 border-r border-line bg-deep p-0">
          <SheetHeader className="border-b border-border px-6 py-5 text-left">
            <SheetTitle className="flex items-center gap-2.5 font-display text-xl tracking-[0.2em]">
              <BrandMark className="size-6" />
              JAMES MBISE
            </SheetTitle>
            <SheetDescription className="label-caps text-muted-foreground">
              Wildlife photography · Tanzania
            </SheetDescription>
          </SheetHeader>
          <nav className="flex flex-col px-6 py-4" aria-label="Mobile">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                aria-current={isActive(item.to) ? "page" : undefined}
                className={`font-display border-b border-line py-4 text-2xl transition-colors ${
                  isActive(item.to) ? "text-champagne" : "text-ivory hover:text-champagne"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/account"
              onClick={() => setMenuOpen(false)}
              aria-current={isActive("/account") ? "page" : undefined}
              className={`font-display border-b border-line py-4 text-2xl transition-colors ${
                isActive("/account") ? "text-champagne" : "text-ivory hover:text-champagne"
              }`}
            >
              Account
            </Link>
          </nav>
          <div className="mt-auto px-6 py-6">
            <p className="label-caps text-muted-foreground">Studio</p>
            <a
              href="mailto:hello@jamesmbise.photo"
              className="mt-2 block text-sm underline underline-offset-4"
            >
              hello@jamesmbise.photo
            </a>
            <p className="mt-1 text-sm text-muted-foreground">Arusha · Tanzania</p>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
