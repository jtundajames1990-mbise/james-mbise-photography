import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { imageSources } from "@/lib/images";
import type { StoreCategory, StoreProduct } from "@/data/store";
import { CategoryIcon } from "@/components/store/CategoryIcon";

type CategorySlide = {
  image: string;
  alt: string;
  caption: string;
};

const AUTOPLAY_MS = 5200;

const control =
  "grid size-11 place-items-center border border-ivory/35 bg-forest/55 text-ivory backdrop-blur-sm transition-colors hover:border-ivory hover:bg-ivory hover:text-forest";

export function CategoryHero({ category, products }: { category: StoreCategory; products: StoreProduct[] }) {
  const slides = useMemo<CategorySlide[]>(() => {
    const entries: CategorySlide[] = [
      {
        image: category.banner ?? category.image,
        alt: `${category.name} collection`,
        caption: category.name,
      },
    ];
    const seen = new Set(entries.map((entry) => entry.image));

    for (const product of products) {
      for (const [image, alt] of [
        [product.image, product.name],
        ...product.gallery.map((galleryImage, index) => [galleryImage, `${product.name} — detail ${index + 1}`] as const),
      ]) {
        if (seen.has(image)) continue;
        seen.add(image);
        entries.push({ image, alt, caption: product.name });
        if (entries.length >= 6) return entries;
      }
    }

    return entries;
  }, [category, products]);

  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([0, 1]));
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const current = slides[index] ?? slides[0];

  useEffect(() => {
    setIndex(0);
  }, [category.key, slides[0]?.image]);

  useEffect(() => {
    setMounted(new Set([
      index,
      (index + 1) % slides.length,
      (index - 1 + slides.length) % slides.length,
    ]));
  }, [index, slides.length]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
  }, []);

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  useEffect(() => {
    if (slides.length < 2 || paused || !visible) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % slides.length), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, visible, slides.length]);

  const goTo = (next: number) => {
    setIndex(((next % slides.length) + slides.length) % slides.length);
    setPaused(true);
  };

  return (
    <section className="bg-forest text-ivory" aria-labelledby="category-heading">
      <div className="grid min-h-[30rem] lg:min-h-[34rem] lg:grid-cols-[0.82fr_1.18fr]">
        <div className="order-2 flex flex-col justify-between px-5 py-10 sm:px-8 lg:order-1 lg:px-10 lg:py-12 xl:px-14">
          <div>
            <nav aria-label="Breadcrumb" className="label-caps text-ivory/60">
              <Link to="/safari-store" className="hover:text-ivory">Safari Store</Link>
              <span className="mx-2">/</span>
              <Link to="/safari-store/collections" className="hover:text-ivory">Collections</Link>
            </nav>
            <span className="mt-8 grid size-12 place-items-center border border-ivory/30 text-champagne">
              <CategoryIcon category={category.key} className="size-5" />
            </span>
            <h1 id="category-heading" className="store-display mt-5 max-w-[18ch] text-[clamp(2.6rem,4.4vw,4.5rem)] leading-[0.98] tracking-[-0.02em]">
              {category.name}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-ivory/80">{category.blurb}</p>
            {category.story && (
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-ivory/65">{category.story}</p>
            )}
          </div>
          <a
            href="#category-products"
            className="label-caps mt-8 inline-flex min-h-11 w-fit items-center gap-2 border-b border-ivory/45 pb-1 hover:border-ivory"
          >
            Explore the pieces <ArrowRight className="size-3.5" />
          </a>
        </div>

        <figure
          className="relative order-1 h-[42svh] min-h-[280px] overflow-hidden bg-deep lg:order-2 lg:h-auto lg:min-h-[34rem]"
        >
          {slides.map((slide, position) => {
            if (!mounted.has(position) && position !== index) return null;
            return (
              <img
                key={slide.image}
                src={slide.image}
                {...imageSources(slide.image, "(max-width: 1023px) 100vw, 62vw")}
                alt={slide.alt}
                aria-hidden={position !== index}
                width={1600}
                height={900}
                loading={position === 0 ? "eager" : "lazy"}
                fetchPriority={position === 0 ? "high" : "auto"}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{
                  opacity: position === index ? 1 : 0,
                  transform: position === index ? "scale(1)" : "scale(1.025)",
                }}
              />
            );
          })}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-charcoal/80 via-transparent to-transparent" />

          {slides.length > 1 && (
            <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4 sm:p-5">
              <div className="min-w-0">
                <p className="label-caps text-ivory/60">
                  {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
                </p>
                <p className="mt-1 max-w-xs truncate font-display text-lg text-ivory">{current.caption}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaused((value) => !value)}
                  className={control}
                  aria-label={paused ? "Play category images" : "Pause category images"}
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button type="button" onClick={() => goTo(index - 1)} className={control} aria-label="Previous category image">
                  <ArrowLeft className="size-4" />
                </button>
                <button type="button" onClick={() => goTo(index + 1)} className={control} aria-label="Next category image">
                  <ArrowRight className="size-4" />
                </button>
              </div>
            </figcaption>
          )}
        </figure>
      </div>
    </section>
  );
}
