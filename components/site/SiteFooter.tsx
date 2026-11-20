import { Link } from "@/lib/router";
import { shell } from "@/lib/styles";
import { BrandMark } from "@/components/site/BrandMark";

const links = [
  { to: "/work", label: "Work" },
  { to: "/shop", label: "Prints" },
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
    <footer className="mt-auto border-t border-champagne/30 bg-forest text-ivory">
      <div className={`${shell} grid gap-12 py-14 md:grid-cols-[1.6fr_1fr_1fr] lg:py-20`}>
        <div>
          <Link to="/" className="inline-flex items-center gap-3">
            <BrandMark className="size-9" />
            <span className="font-display text-2xl tracking-[0.18em]">JAMES MBISE</span>
          </Link>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-ivory/70">
            Wildlife photography from Tanzania. Editioned prints made to order
            in Arusha, shipped worldwide, and field-tested camera rental for
            visiting photographers.
          </p>
        </div>

        <nav aria-label="Footer">
          <p className="label-caps text-ivory/65">Explore</p>
          <ul className="mt-4 space-y-2.5">
            {links.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="text-sm text-ivory/85 transition-colors hover:text-champagne"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="label-caps text-ivory/65">Studio</p>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/85">
            <li>
              <a
                href="mailto:hello@jamesmbise.photo"
                className="underline underline-offset-4 hover:text-champagne"
              >
                hello@jamesmbise.photo
              </a>
            </li>
            <li>Arusha · Tanzania</li>
            <li className="pt-2 text-ivory/60">
              Studio visits by appointment
            </li>
            <li>
              <Link
                to="/admin"
                className="text-xs text-ivory/60 underline underline-offset-4 hover:text-champagne"
              >
                Studio desk
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-ivory/15">
        <div
          className={`${shell} flex flex-col justify-between gap-2 pb-24 pt-5 text-xs text-ivory/60 sm:flex-row sm:pb-5 lg:pr-24`}
        >
          <p>
            © {new Date().getFullYear()} James Mbise. All photographs are original works —
            no reproduction, redistribution or AI training.{" "}
            <Link to="/licensing" className="underline underline-offset-4 hover:text-champagne">
              Image licensing
            </Link>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <p>Demo checkout — no card is charged.</p>
            <button
              type="button"
              onClick={toTop}
              className="label-caps text-ivory/60 underline underline-offset-4 transition-colors hover:text-champagne"
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
