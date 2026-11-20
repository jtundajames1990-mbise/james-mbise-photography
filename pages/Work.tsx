import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { works, type Category } from "@/data/works";
import { Link } from "@/lib/router";
import { useSecurityPreferences } from "@/lib/security-settings";
import { WorkCard } from "@/components/site/WorkCard";
import { shell } from "@/lib/styles";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const categories: Array<"All" | Category> = [
  "All",
  "Wildlife",
  "Birds",
  "Landscapes",
];

export function Work() {
  const [filter, setFilter] = useState<"All" | Category>("All");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const security = useSecurityPreferences();

  const filtered = useMemo(
    () => (filter === "All" ? works : works.filter((work) => work.category === filter)),
    [filter],
  );

  const openWork = openIndex === null ? null : filtered[openIndex] ?? null;
  const step = (direction: 1 | -1) =>
    setOpenIndex((current) =>
      current === null ? current : (current + direction + filtered.length) % filtered.length,
    );

  const changeFilter = (next: "All" | Category) => {
    setFilter(next);
    setOpenIndex(null);
  };

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <header className="max-w-3xl">
        <p className="label-caps text-muted-foreground">The collection</p>
        <h1 className="font-display type-page mt-3">Work</h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80">
          Ten photographs from the Tanzanian bush, 2023 to 2026. Elephant herds,
          big cats, birds and the landscapes that hold them — select a frame to
          see it larger.
        </p>
        <p className="label-caps mt-6 text-muted-foreground">
          {works.length} photographs — northern Tanzania, printed by hand
        </p>
        <p className="label-caps mt-2 text-muted-foreground">
          © James Mbise — reproduction and AI training prohibited;{" "}
          <Link to="/licensing" className="underline underline-offset-4 hover:text-foreground">
            licensing
          </Link>
        </p>
      </header>

      <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 border-y border-border py-4">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => changeFilter(category)}
            className={`label-caps border-b pb-1 transition-colors ${
              filter === category
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            aria-pressed={filter === category}
          >
            {category}
          </button>
        ))}
        <span aria-live="polite" className="label-caps ml-auto text-muted-foreground">
          {String(filtered.length).padStart(2, "0")} shown
        </span>
      </div>

      <div className="mt-10 columns-1 gap-6 sm:columns-2 lg:columns-3 lg:gap-8">
        {filtered.map((work, index) => (
          <div key={work.slug} className="mb-12 break-inside-avoid">
            <WorkCard
              work={work}
              variant="lightbox"
              onOpen={() => setOpenIndex(index)}
            />
          </div>
        ))}
      </div>

      <Dialog open={!!openWork} onOpenChange={(open) => !open && setOpenIndex(null)}>
        <DialogContent
          aria-label="Photograph viewer"
          className="max-w-[min(92vw,1100px)] gap-0 border-border bg-background p-0 sm:max-w-[min(92vw,1100px)]"
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              step(1);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              step(-1);
            }
          }}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            if (touchStartX.current === null) return;
            const delta = (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
            if (Math.abs(delta) > 48) step(delta < 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          {openWork && (
            <>
              <div data-protected className="relative flex max-h-[76vh] items-center justify-center bg-deep/95 p-2 sm:p-4">
                <img
                  src={openWork.image}
                  alt={`${openWork.title} — ${openWork.location}, ${openWork.year}`}
                  draggable={false}
                  className="max-h-[72vh] w-auto max-w-full object-contain"
                />
                {filtered.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label="Previous photograph"
                      className="absolute left-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-ivory/25 bg-deep/60 text-ivory backdrop-blur-sm transition-colors hover:bg-deep/85 sm:left-4 sm:size-11"
                    >
                      <ChevronLeft className="size-5" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label="Next photograph"
                      className="absolute right-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-ivory/25 bg-deep/60 text-ivory backdrop-blur-sm transition-colors hover:bg-deep/85 sm:right-4 sm:size-11"
                    >
                      <ChevronRight className="size-5" strokeWidth={1.5} />
                    </button>
                  </>
                )}
                {security.overlay && (
                  <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
                    <span
                      className="type-card select-none text-center tracking-[0.22em] text-ivory"
                      style={{
                        opacity: security.overlayOpacity / 100,
                        transform: "rotate(-18deg)",
                        textShadow: "0 1px 2px rgba(0,0,0,0.45)",
                      }}
                    >
                      {security.overlayText}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-border px-5 py-4">
                <div>
                  <DialogTitle className="font-display type-card">
                    {openWork.title}
                  </DialogTitle>
                  <DialogDescription className="label-caps mt-1 text-muted-foreground">
                    {openWork.location} — {openWork.year}
                  </DialogDescription>
                  <p className="mt-2 text-xs text-muted-foreground">
                    © James Mbise — watermarked preview.{" "}
                    <Link to="/licensing" className="underline underline-offset-4 hover:text-foreground">
                      Licensing
                    </Link>
                  </p>
                </div>
                <div className="flex items-baseline gap-6">
                  <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                    {openWork.blurb}
                  </p>
                  <p className="label-caps whitespace-nowrap text-muted-foreground tabular-nums">
                    {String((openIndex ?? 0) + 1).padStart(2, "0")} /{" "}
                    {String(filtered.length).padStart(2, "0")}
                  </p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
