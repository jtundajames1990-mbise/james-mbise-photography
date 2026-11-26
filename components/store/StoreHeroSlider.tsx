import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { shell } from "@/lib/styles";
import { imageSources } from "@/lib/images";

type Slide = {
  image: string;
  name: string;
  tagline: string;
  to: string;
  alt: string;
};

const slides: Slide[] = [
  {
    image: "/photos/store/hero-clothing.jpg",
    name: "Safari Clothing",
    tagline: "Field jackets, quiet shirts and sun-worn hats — cut for long days in the bush.",
    to: "/safari-store/category/clothing",
    alt: "A sand field jacket, green shirt and felt hat laid over a timber deck above a Tanzanian river valley",
  },
  {
    image: "/photos/store/hero-gear.jpg",
    name: "Safari Gear",
    tagline: "Waxed canvas, good glass and a reliable bottle: the kit that rides up front.",
    to: "/safari-store/category/gear",
    alt: "A waxed-canvas backpack, binoculars, travel bottle and camera bag on a camp table with elephants beyond",
  },
  {
    image: "/photos/store/hero-tshirts.jpg",
    name: "Wildlife Photography T-Shirts",
    tagline: "Original elephant, lion and leopard portraits from James Mbise, printed on cotton.",
    to: "/safari-store/category/tshirts",
    alt: "Three cotton T-shirts in sand, forest and ivory, each printed with a wildlife photograph",
  },
  {
    image: "/photos/store/hero-mugs.jpg",
    name: "Wildlife Photo Mugs",
    tagline: "First light in your hands — stoneware mugs carrying the animals of the savannah.",
    to: "/safari-store/category/mugs",
    alt: "Camp mugs printed with lion, elephant and giraffe portraits at sunrise beside a safari vehicle",
  },
  {
    image: "/photos/store/hero-bottles.jpg",
    name: "Wildlife Water Bottles",
    tagline: "Insulated steel, printed with the wild — cold water from Arusha to the crater rim.",
    to: "/safari-store/category/bottles",
    alt: "Three insulated bottles printed with elephant, giraffe and leopard photographs on a vehicle bonnet",
  },
  {
    image: "/photos/store/category-gifts.jpg",
    name: "Exclusive Collections",
    tagline: "Considered gift sets and paired editions, wrapped for the journey home.",
    to: "/safari-store/category/gifts",
    alt: "A curated safari gift set with field accessories and wildlife merchandise on a timber table",
  },
  {
    image: "/photos/store/hero-batiki.jpg",
    name: "African Batiki",
    tagline: "Indigo, ochre and pattern that travels — batik-inspired cloth for the everyday.",
    to: "/safari-store/category/batiki",
    alt: "Batik cloth in indigo, ochre and rust hanging beside a printed shirt in a sunlit studio",
  },
  {
    image: "/photos/store/hero-prints.jpg",
    name: "Photography Prints",
    tagline: "Framed archival wildlife photographs, made to hold a piece of the bush on your wall.",
    to: "/shop",
    alt: "Three framed black-and-white wildlife prints of an elephant, lion and leopard above a timber bench",
  },
];

const AUTOPLAY_MS = 5600;

const cta =
  "inline-flex h-12 items-center justify-center gap-2 border border-store-sand bg-store-sand px-7 label-caps text-store-charcoal transition-colors hover:border-ivory hover:bg-ivory";

const control =
  "grid size-11 place-items-center border border-ivory/35 text-ivory transition-colors hover:border-ivory hover:bg-ivory hover:text-store-charcoal";

export function StoreHeroSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([0, 1]));

  const current = slides[index];

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
  }, []);

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  useEffect(() => {
    setMounted((previous) => {
      const next = new Set(previous);
      next.add(index);
      next.add((index + 1) % slides.length);
      return next.size === previous.size ? previous : next;
    });
  }, [index]);

  useEffect(() => {
    if (paused || !visible) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % slides.length), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, visible]);

  const goTo = useCallback((next: number) => {
    setIndex(((next % slides.length) + slides.length) % slides.length);
    setPaused(true);
  }, []);

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Safari Store collections"
      className="relative isolate flex min-h-[33rem] flex-col overflow-hidden bg-store-forest text-ivory sm:min-h-[37rem] lg:min-h-[42rem] xl:min-h-[46rem]"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          goTo(index - 1);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          goTo(index + 1);
        }
      }}
    >
      {slides.map((slide, position) => {
        const active = position === index;
        if (!mounted.has(position) && !active) return null;
        return (
          <div
            key={slide.image}
            aria-hidden={!active}
            className="absolute inset-0 transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              opacity: active ? 1 : 0,
              transform: active ? "scale(1)" : "scale(1.035)",
            }}
          >
            <img
              src={slide.image}
              {...imageSources(slide.image, "100vw")}
              alt={slide.alt}
              width={1600}
              height={900}
              loading={position === 0 ? "eager" : "lazy"}
              fetchPriority={position === 0 ? "high" : "auto"}
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
        );
      })}

      <div className="absolute inset-0 bg-gradient-to-r from-store-charcoal/85 via-store-charcoal/55 to-store-charcoal/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-store-charcoal/85 via-store-charcoal/10 to-store-charcoal/25" />

      <div className={`${shell} relative z-10 flex flex-1 flex-col justify-between py-8 sm:py-10`}>
        <div className="flex items-start justify-between gap-4">
          <p className="label-caps text-store-sand">James Mbise Photographer · Safari Store</p>
          <p className="label-caps tabular-nums text-ivory/70">
            {String(index + 1).padStart(2, "0")} <span className="text-ivory/35">/</span>{" "}
            {String(slides.length).padStart(2, "0")}
          </p>
        </div>

        <div key={index} className="fade-up mt-12 max-w-3xl">
          <p className="label-caps text-ivory/70">The collection</p>
          <h1 className="store-display mt-3 min-h-[2.94em] max-w-[22ch] text-[clamp(2.6rem,5.2vw,4.75rem)] leading-[0.98] tracking-[-0.02em] sm:min-h-[1.96em]">
            {current.name}
          </h1>
          <p className="mt-3 min-h-[5em] max-w-md text-base leading-relaxed text-ivory/85 sm:min-h-[3.4em] sm:text-lg">
            {current.tagline}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to={current.to} className={cta}>
              Shop Collection
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </Link>
            <Link
              to="/safari-store/collections"
              className="label-caps border-b border-ivory/40 pb-1 transition-colors hover:border-ivory hover:text-ivory"
            >
              All collections
            </Link>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-ivory/20 pt-4">
          <div className="flex items-center" aria-label="Choose a collection">
            {slides.map((slide, position) => (
              <button
                key={slide.image}
                type="button"
                onClick={() => goTo(position)}
                aria-label={`Show ${slide.name}`}
                aria-current={position === index ? "true" : undefined}
                className="group grid size-11 place-items-center"
              >
                <span
                  className={`h-1 transition-all duration-300 ${
                    position === index
                      ? "w-6 bg-store-sand"
                      : "w-3 bg-ivory/45 group-hover:bg-ivory/80"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              className={control}
              aria-label={paused ? "Play the collection slideshow" : "Pause the collection slideshow"}
            >
              {paused ? (
                <Play className="size-4" strokeWidth={1.5} />
              ) : (
                <Pause className="size-4" strokeWidth={1.5} />
              )}
            </button>
            <button type="button" onClick={() => goTo(index - 1)} className={control} aria-label="Previous collection">
              <ArrowLeft className="size-4" strokeWidth={1.5} />
            </button>
            <button type="button" onClick={() => goTo(index + 1)} className={control} aria-label="Next collection">
              <ArrowRight className="size-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
