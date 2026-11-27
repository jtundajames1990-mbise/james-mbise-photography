import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TouchEvent,
} from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { shell } from "@/lib/styles";
import { imageSources } from "@/lib/images";

type Slide = {
  image: string;
  name: string;
  headline: string;
  tagline: string;
  cta: string;
  to: string;
  alt: string;
  position: string;
  categoryKeys?: readonly string[];
  alternateTo?: string;
};

const slides: Slide[] = [
  {
    image: "/photos/store/hero-clothing.jpg",
    name: "Safari Apparel",
    headline: "WEAR THE WILD",
    tagline: "Bring the spirit of Africa into your everyday adventures.",
    cta: "SHOP APPAREL",
    to: "/safari-store/category/clothing",
    alt: "Safari field clothing and a felt hat arranged on a timber deck above a Tanzanian river valley",
    position: "50% 50%",
    categoryKeys: ["clothing"],
  },
  {
    image: "/photos/store/hero-prints.jpg",
    name: "Wildlife Photo Prints",
    headline: "AFRICA, FRAMED",
    tagline: "Bring extraordinary wildlife moments into your space.",
    cta: "EXPLORE PRINTS",
    to: "/shop",
    alt: "Framed wildlife photographs displayed above a timber bench in a warm interior",
    position: "50% 50%",
  },
  {
    image: "/photos/store/hero-mugs.jpg",
    name: "Mugs and Drinkware",
    headline: "EVERYDAY WILDLIFE",
    tagline: "Carry a little piece of Africa into every day.",
    cta: "SHOP DRINKWARE",
    to: "/safari-store/category/mugs",
    alternateTo: "/safari-store/category/bottles",
    alt: "Wildlife photography mugs steaming beside a safari vehicle at sunset",
    position: "50% 58%",
    categoryKeys: ["mugs", "bottles"],
  },
  {
    image: "/photos/store/hero-gear.jpg",
    name: "Safari Gear",
    headline: "READY FOR THE WILD",
    tagline: "Practical essentials for your next adventure.",
    cta: "EXPLORE GEAR",
    to: "/safari-store/category/gear",
    alt: "A waxed-canvas backpack, binoculars, travel bottle and camera bag on a camp table with elephants beyond",
    position: "50% 52%",
    categoryKeys: ["gear"],
  },
  {
    image: "/photos/store/hero-batiki.jpg",
    name: "African Batik",
    headline: "ROOTED IN AFRICA",
    tagline: "Discover African creativity, colour, and craftsmanship.",
    cta: "DISCOVER BATIK",
    to: "/safari-store/category/batiki",
    alt: "Batik cloth in indigo, ochre and rust hanging beside a printed shirt in a sunlit studio",
    position: "50% 50%",
    categoryKeys: ["batiki"],
  },
];

const AUTOPLAY_MS = 7000;

const cta =
  "inline-flex h-12 items-center justify-center gap-2 border border-store-sand bg-store-sand px-7 label-caps text-store-charcoal transition-colors hover:border-ivory hover:bg-ivory";

const control =
  "grid size-11 place-items-center border border-ivory/35 text-ivory transition-colors hover:border-ivory hover:bg-ivory hover:text-store-charcoal";

export function StoreHeroSlider({
  categoryCounts,
}: {
  categoryCounts?: Record<string, number>;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([0, 1]));
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const current = slides[index] ?? slides[0];
  const currentAvailable =
    !categoryCounts ||
    !current.categoryKeys ||
    current.categoryKeys.some((key) => (categoryCounts[key] ?? 0) > 0);
  const currentTo =
    current.categoryKeys?.[0] === "mugs" &&
    categoryCounts?.mugs === 0 &&
    (categoryCounts.bottles ?? 0) > 0
      ? current.alternateTo ?? current.to
      : current.to;

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      if (motion.matches) setPaused(true);
    };
    onMotionChange();
    motion.addEventListener("change", onMotionChange);
    return () => motion.removeEventListener("change", onMotionChange);
  }, []);

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  useEffect(() => {
    setMounted(new Set([
      index,
      (index + 1) % slides.length,
      (index - 1 + slides.length) % slides.length,
    ]));
  }, [index, slides.length]);

  useEffect(() => {
    if (paused || hovered || focused || !visible) return;
    const timer = window.setTimeout(
      () => setIndex((value) => (value + 1) % slides.length),
      AUTOPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [index, paused, hovered, focused, visible]);

  const goTo = useCallback((next: number) => {
    const normalized = ((next % slides.length) + slides.length) % slides.length;
    setMounted((previous) => new Set(previous).add(normalized));
    setIndex(normalized);
    setPaused(true);
  }, []);

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    goTo(index + (deltaX < 0 ? 1 : -1));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(slides.length - 1);
    }
  };

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Safari Store collections"
      tabIndex={0}
      className="relative isolate flex min-h-[36rem] touch-pan-y flex-col overflow-hidden bg-store-charcoal text-ivory sm:min-h-[40rem] lg:min-h-[44rem] xl:min-h-[48rem]"
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        touchStart.current = null;
      }}
    >
      {slides.map((slide, position) => {
        const active = position === index;
        if (!mounted.has(position) && !active) return null;
        return (
          <div
            key={slide.image}
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} of ${slides.length}`}
            aria-hidden={!active}
            className="absolute inset-0 transition-opacity duration-[1500ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ opacity: active ? 1 : 0 }}
          >
            <img
              src={slide.image}
              {...imageSources(slide.image, "100vw")}
              alt={active ? slide.alt : ""}
              width={1600}
              height={900}
              loading={position === 0 ? "eager" : "lazy"}
              fetchPriority={position === 0 ? "high" : "auto"}
              decoding="async"
              className={`h-full w-full object-cover motion-reduce:animate-none ${
                active ? "ken-burns" : "scale-[1.035]"
              }`}
              style={{ objectPosition: slide.position }}
            />
          </div>
        );
      })}

      <div className="absolute inset-0 bg-gradient-to-r from-store-charcoal/80 via-store-charcoal/40 to-store-charcoal/5" />
      <div className="absolute inset-0 bg-gradient-to-t from-store-charcoal/75 via-store-charcoal/5 to-store-charcoal/15" />

      <div className={`${shell} relative z-10 flex flex-1 flex-col py-7 sm:py-9 lg:py-10`}>
        <div className="flex items-start justify-between gap-4">
          <p className="label-caps max-w-[72%] text-store-sand">James Mbise Photographer · Safari Store</p>
          <p className="label-caps shrink-0 whitespace-nowrap tabular-nums text-ivory/70">
            {String(index + 1).padStart(2, "0")} <span className="text-ivory/35">/</span>{" "}
            {String(slides.length).padStart(2, "0")}
          </p>
        </div>

        <div
          key={index}
          className="fade-up my-auto max-w-3xl py-10 [text-shadow:0_2px_24px_rgba(16,23,19,0.45)]"
          aria-live={paused || hovered || focused ? "polite" : "off"}
        >
          <p className="label-caps text-ivory/70">{current.name}</p>
          <h1 className="store-display mt-3 min-h-[2.92em] max-w-[22ch] text-[clamp(2.5rem,5.2vw,4.75rem)] leading-[0.96] tracking-[-0.02em] sm:min-h-[1.92em]">
            {current.headline}
          </h1>
          <p className="mt-4 min-h-[4.5em] max-w-md text-base leading-relaxed text-ivory/85 sm:min-h-[3em] sm:text-lg">
            {current.tagline}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            {currentAvailable ? (
              <Link to={currentTo} className={cta}>
                {current.cta}
                <ArrowRight className="size-4" strokeWidth={1.75} />
              </Link>
            ) : (
              <p role="status" className="border border-ivory/35 px-6 py-4 text-sm text-ivory/85">
                This collection is being prepared.
              </p>
            )}
            {current.categoryKeys?.includes("bottles") &&
              currentTo === current.to &&
              (categoryCounts?.bottles ?? 0) > 0 && (
                <Link
                  to="/safari-store/category/bottles"
                  className="label-caps border-b border-ivory/40 pb-1 transition-colors hover:border-ivory hover:text-ivory"
                >
                  Water bottles
                </Link>
              )}
            <Link
              to="/safari-store/collections"
              className="label-caps border-b border-ivory/40 pb-1 transition-colors hover:border-ivory hover:text-ivory"
            >
              All collections
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ivory/20 pr-16 pt-4 sm:pr-0 lg:mr-20">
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
                  className={`h-1 transition-all duration-300 motion-reduce:transition-none ${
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
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              className={control}
              aria-label="Previous collection"
            >
              <ArrowLeft className="size-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              className={control}
              aria-label="Next collection"
            >
              <ArrowRight className="size-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
