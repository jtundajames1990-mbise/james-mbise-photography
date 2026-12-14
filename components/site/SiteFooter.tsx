import { ArrowUp } from "lucide-react";
import { Link } from "@/lib/router";
import { shell } from "@/lib/styles";
import { BrandWordmark } from "@/components/site/BrandMark";

const links = [
  { to: "/work", label: "Work" },
  { to: "/shop", label: "Prints" },
  { to: "/safari-store", label: "Safari Store" },
  { to: "/safaris", label: "Safari groups" },
  { to: "/journal", label: "Field notes" },
  { to: "/rentals", label: "Rentals" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

export function SiteFooter() {
  const toTop = () =>
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });

  return (
    <footer className="mt-auto border-t border-ivory/15 bg-forest">
      <div className={`${shell} grid gap-12 py-14 md:grid-cols-[1.6fr_1fr_1fr] lg:py-20`}>
        <div>
          <Link to="/" className="inline-flex min-h-11 items-center hover:opacity-75 sm:min-h-0">
            <BrandWordmark stacked tagline />
          </Link>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Wildlife photography from Tanzania. Editioned prints made to order
            in Arusha, shipped worldwide, and field-tested camera rental for
            visiting photographers.
          </p>
        </div>

        <nav aria-label="Footer">
          <p className="label-caps text-muted-foreground">Explore</p>
          <ul className="mt-4 space-y-2.5">
            {links.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="inline-flex min-h-11 items-center text-sm text-ivory/85 transition-colors hover:text-champagne sm:min-h-0"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="label-caps text-muted-foreground">Studio</p>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/85">
            <li>
              <a
                href="mailto:hello@jamesmbise.photo"
                className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-champagne sm:min-h-0"
              >
                hello@jamesmbise.photo
              </a>
            </li>
            <li>Arusha · Tanzania</li>
            <li className="pt-2 text-muted-foreground">
              Studio visits by appointment
            </li>
            <li>
              <Link
                to="/safari-store/shipping-returns"
                className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-champagne sm:min-h-0"
              >
                Shipping &amp; returns
              </Link>
            </li>
            <li>
              <Link
                to="/account"
                className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-champagne sm:min-h-0"
              >
                Your account
              </Link>
            </li>
            <li>
              <Link
                to="/operator"
                className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-champagne sm:min-h-0"
              >
                Operator desk
              </Link>
            </li>
            <li>
              <Link
                to="/admin"
                className="inline-flex min-h-11 items-center text-xs text-mist underline underline-offset-4 hover:text-champagne sm:min-h-0"
              >
                Studio desk
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-ivory/15">
        <div
          className={`${shell} flex flex-col justify-between gap-2 pb-28 pt-5 text-xs text-mist sm:flex-row lg:pb-8 lg:pr-28`}
        >
          <p>
            © {new Date().getFullYear()} James Mbise. All photographs are original works —
            no reproduction, redistribution or AI training.{" "}
            <Link to="/licensing" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-champagne sm:min-h-0">
              Image licensing
            </Link>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <p>Test checkout — no card is charged.</p>
            <button
              type="button"
              onClick={toTop}
              className="label-caps inline-flex min-h-11 items-center gap-2 text-mist underline underline-offset-4 transition-colors hover:text-champagne"
            >
              Back to top <ArrowUp className="size-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
