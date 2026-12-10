import { useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { works } from "@/data/works";
import { Link } from "@/lib/router";
import { useSecurityPreferences } from "@/lib/security-settings";
import { WorkCard } from "@/components/site/WorkCard";
import { btnOutline, btnPrimary, shell } from "@/lib/styles";
import { imageSources } from "@/lib/images";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const collections = [
  { label: "All", slugs: null },
  { label: "Big Cats", slugs: ["chiaroscuro", "silence"] },
  { label: "Elephants", slugs: ["still-water", "north-ridge", "the-crossing", "atlas", "dunes"] },
  { label: "Birds", slugs: ["undertow", "harvest"] },
  { label: "Wildlife in Action", slugs: ["still-water", "the-crossing", "undertow", "dunes", "ascent", "harvest"] },
  { label: "African Landscapes", slugs: ["north-ridge", "undertow"] },
] as const;

type Collection = (typeof collections)[number]["label"];

export function Work() {
  const [filter, setFilter] = useState<Collection>("All");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const security = useSecurityPreferences();

  const filtered = useMemo(() => {
    const collection = collections.find((entry) => entry.label === filter);
    const slugs = collection?.slugs as readonly string[] | undefined;
    return slugs ? works.filter((work) => slugs.includes(work.slug)) : works;
  }, [filter]);

  const openWork = openIndex === null ? null : filtered[openIndex] ?? null;
  const step = (direction: 1 | -1) =>
    setOpenIndex((current) =>
      current === null ? current : (current + direction + filtered.length) % filtered.length,
    );

  const changeFilter = (next: Collection) => {
    setFilter(next);
    setOpenIndex(null);
  };

  return (
    <main className={`${shell} py-12 lg:py-20`}>
      <header className="max-w-3xl">
        <p className="label-caps text-muted-foreground">The collection</p>
        <h1 className="font-display type-page mt-3">Work</h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-foreground/80">
          Ten photographs from the Tanzanian bush, 2023 to 2025. Elephant herds,
          big cats, birds and the landscapes that hold them — select a frame to
          see it larger.
        </p>
        <p className="label-caps mt-6 text-muted-foreground">
          {works.length} photographs — northern Tanzania, fine-art pigment prints
        </p>
        <p className="label-caps mt-2 text-muted-foreground">
          © James Mbise — reproduction and AI training prohibited;{" "}
          <Link to="/licensing" className="underline underline-offset-4 hover:text-foreground">
            licensing
          </Link>
        </p>
      </header>

      <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 border-y border-border py-4">
        {collections.map((collection) => (
          <button
            key={collection.label}
            type="button"
            onClick={() => changeFilter(collection.label)}
            className={`label-caps border-b pb-1 transition-colors ${
              filter === collection.label
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            aria-pressed={filter === collection.label}
          >
            {collection.label}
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
              onOpen={() => {
                if (document.activeElement instanceof HTMLButtonElement) {
                  openerRef.current = document.activeElement;
                }
                setOpenIndex(index);
              }}
            />
          </div>
        ))}
      </div>

      <Dialog open={!!openWork} onOpenChange={(open) => !open && setOpenIndex(null)}>
        <DialogContent
          aria-label="Photograph viewer"
          className="max-w-[min(92vw,1100px)] gap-0 border-border bg-background p-0 sm:max-w-[min(92vw,1100px)]"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerRef.current?.focus();
          }}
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
                  {...imageSources(openWork.image, "(max-width: 1100px) 92vw, 1100px")}
                  alt={`${openWork.title} — ${openWork.location}, ${openWork.year}`}
                  draggable={false}
                  decoding="async"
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
                      className="font-display select-none text-center text-2xl tracking-[0.18em] text-ivory"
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
                    © James Mbise Photographer — watermarked preview.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to={`/shop/${openWork.slug}`}
                      onClick={() => setOpenIndex(null)}
                      className={`${btnPrimary} label-caps`}
                    >
                      Order this print <ArrowRight className="size-3.5" />
                    </Link>
                    <Link
                      to={`/contact?topic=${encodeURIComponent("Image licensing")}&image=${encodeURIComponent(openWork.slug)}`}
                      onClick={() => setOpenIndex(null)}
                      className={`${btnOutline} label-caps`}
                    >
                      License this image
                    </Link>
                  </div>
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
