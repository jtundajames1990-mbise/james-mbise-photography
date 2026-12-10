import { useState } from "react";
import { Menu, UserRound } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useCart } from "@/lib/cart";
import { useStoreCart } from "@/lib/store-cart";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { shell } from "@/lib/styles";
import { BrandWordmark } from "@/components/site/BrandMark";
import { BagIcon } from "@/components/site/BagIcon";

const nav = [
  { to: "/work", label: "Work" },
  { to: "/shop", label: "Prints" },
  { to: "/rentals", label: "Rentals" },
  { to: "/safari-store", label: "Safari Store" },
  { to: "/safaris", label: "Safaris" },
  { to: "/journal", label: "Journal" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

const desktopNav = nav.filter((item) => item.to !== "/contact");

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
    <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
      <header className="sticky top-0 z-40 border-b border-ivory/15 bg-forest/95 backdrop-blur-md">
        <div className={`${shell} flex h-16 items-center justify-between gap-4 lg:h-20 lg:gap-6`}>
          <div className="flex min-w-0 items-center gap-2 lg:gap-6">
            <SheetTrigger asChild>
              <button
                type="button"
                className="-ml-2 grid size-11 shrink-0 place-items-center lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="size-5" strokeWidth={1.5} />
              </button>
            </SheetTrigger>
            <Link
              to="/"
              className="flex min-h-11 min-w-0 items-center hover:opacity-75"
              aria-label="James Mbise Photographer — home"
            >
              <BrandWordmark compact />
            </Link>
          </div>

          <nav className="hidden items-center gap-4 lg:flex xl:gap-7" aria-label="Primary">
            {desktopNav.map((item) => {
              const active = isActive(item.to);
              const store = item.to === "/safari-store";
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={`label-caps border-b pb-1 transition-colors ${
                    store
                      ? `border-champagne text-champagne ${active ? "" : "hover:text-ivory"}`
                      : active
                        ? "border-ivory text-ivory"
                        : "border-transparent text-mist hover:text-ivory"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-4">
            <Link
              to="/account"
              className="hidden size-11 items-center justify-center text-muted-foreground transition-colors hover:text-ivory sm:inline-flex"
              aria-label="Your account"
            >
              <UserRound className="size-[18px]" strokeWidth={1.5} />
            </Link>
            <button
              type="button"
              onClick={openBag}
              className="group inline-flex min-h-11 min-w-11 items-center justify-center gap-2 label-caps text-foreground"
              aria-label={`${inStore ? "Open store bag" : "Open cart"}, ${count} ${count === 1 ? "item" : "items"}`}
            >
              <BagIcon className="size-[19px] transition-transform group-hover:-translate-y-0.5" />
              <span className="hidden sm:inline">Bag</span>
              <span className="tabular-nums">[{String(count).padStart(2, "0")}]</span>
            </button>
          </div>
        </div>
      </header>

      <SheetContent side="left" className="flex h-dvh w-4/5 max-w-sm flex-col gap-0 border-r border-ivory/15 bg-forest p-0">
        <SheetHeader className="shrink-0 border-b border-ivory/15 px-6 py-5 text-left">
          <SheetTitle>
            <BrandWordmark compact />
          </SheetTitle>
          <SheetDescription className="label-caps text-muted-foreground">
            Wildlife photography · Tanzania
          </SheetDescription>
        </SheetHeader>
        <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-3" aria-label="Mobile">
          {nav.map((item) => {
            const active = isActive(item.to);
            const store = item.to === "/safari-store";
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`font-display flex min-h-11 items-center justify-between border-b border-ivory/15 py-2.5 text-[1.35rem] leading-none transition-colors ${
                  store
                    ? "text-champagne hover:text-ivory"
                    : active
                      ? "text-ivory"
                      : "text-ivory/75 hover:text-ivory"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            to="/account"
            onClick={() => setMenuOpen(false)}
            aria-current={isActive("/account") ? "page" : undefined}
            className={`font-display flex min-h-11 items-center justify-between border-b border-ivory/15 py-2.5 text-[1.35rem] leading-none transition-colors ${
              isActive("/account") ? "text-ivory" : "text-ivory/75 hover:text-ivory"
            }`}
          >
            Account
          </Link>
        </nav>
        <div className="shrink-0 border-t border-ivory/15 px-6 py-5">
          <p className="label-caps text-muted-foreground">Studio</p>
          <a
            href="mailto:hello@jamesmbise.photo"
            className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            hello@jamesmbise.photo
          </a>
          <p className="mt-1 text-sm text-muted-foreground">Arusha · Tanzania</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
