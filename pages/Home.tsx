import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, MapPin, Pause, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { works, money } from "@/data/works";
import { requestJson } from "@/lib/api";
import { formatRange, postDate, type JournalPost, type SafariGroup } from "@/lib/content";
import { WorkCard } from "@/components/site/WorkCard";
import { BrandMark } from "@/components/site/BrandMark";
import { shell, btnOutline } from "@/lib/styles";
import { imageSources } from "@/lib/images";

const featured = works.filter((work) => work.featured);
const prints = works.filter((work) => ["dunes", "chiaroscuro", "harvest"].includes(work.slug));
const HERO_AUTOPLAY_MS = 7000;
const heroSlides = [
  {
    image: "/photos/james-ambush.jpg",
    mobileImage: "/photos/james-ambush-mobile.jpg",
    title: "The Watch",
    location: "Serengeti National Park",
    year: 2025,
    alt: "A leopard resting on a fallen log in the green light of the Serengeti",
    position: "50% 50%",
    mobileCrop: "",
    width: 1280,
    height: 853,
  },
  {
    image: "/photos/james-still-water.jpg",
    mobileImage: "",
    title: "Still Water",
    location: "Tarangire National Park",
    year: 2024,
    alt: "Elephants drinking at a waterhole in Tarangire at sunrise",
    position: "50% 54%",
    mobileCrop: "",
    width: 1280,
    height: 853,
  },
  {
    image: "/photos/james-silence.jpg",
    mobileImage: "",
    title: "Silence",
    location: "Ngorongoro Conservation Area",
    year: 2023,
    alt: "A lioness resting in golden grass in the Ngorongoro Conservation Area",
    position: "50% 34%",
    mobileCrop: "max-lg:-translate-y-[8%]",
    width: 853,
    height: 1280,
  },
  {
    image: "/photos/james-chiaroscuro.jpg",
    mobileImage: "",
    title: "Chiaroscuro",
    location: "Serengeti National Park",
    year: 2024,
    alt: "A leopard resting in an acacia tree in the Serengeti at first light",
    position: "50% 31%",
    mobileCrop: "max-lg:-translate-y-[4%]",
    width: 853,
    height: 1280,
  },
  {
    image: "/photos/james-atlas.jpg",
    mobileImage: "",
    title: "Matriarch",
    location: "Tarangire National Park",
    year: 2024,
    alt: "An elephant portrait in warm evening light in Tarangire",
    position: "50% 35%",
    mobileCrop: "max-lg:-translate-y-[8%]",
    width: 853,
    height: 1280,
  },
  {
    image: "/photos/james-the-crossing.jpg",
    mobileImage: "",
    title: "The Crossing",
    location: "Mara River, Serengeti",
    year: 2025,
    alt: "The wildebeest migration gathering at the Mara River in Serengeti",
    position: "50% 52%",
    mobileCrop: "",
    width: 1280,
    height: 853,
  },
  {
    image: "/photos/james-undertow.jpg",
    mobileImage: "",
    title: "Undertow",
    location: "Lake Natron",
    year: 2023,
    alt: "Lesser flamingos feeding in the soda shallows at Lake Natron",
    position: "50% 55%",
    mobileCrop: "",
    width: 1280,
    height: 853,
  },
] as const;
const heroPrimary =
  "group inline-flex h-13 w-full items-center justify-between gap-6 border border-ivory bg-ivory px-6 label-caps text-charcoal transition-colors hover:border-champagne hover:bg-champagne sm:w-auto sm:min-w-52 sm:px-7";
const heroSecondary =
  "inline-flex h-13 w-full items-center justify-center border border-ivory/45 bg-transparent px-6 label-caps text-ivory transition-colors hover:border-ivory hover:bg-ivory/10 sm:w-auto sm:px-7";
const heroControl =
  "grid size-11 place-items-center border border-ivory/35 bg-charcoal/25 text-ivory backdrop-blur-sm transition-colors hover:border-ivory hover:bg-ivory hover:text-charcoal";

export function Home() {
  const [groups, setGroups] = useState<SafariGroup[]>([]);
  const [posts, setPosts] = useState<JournalPost[]>([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroHovered, setHeroHovered] = useState(false);
  const [heroFocused, setHeroFocused] = useState(false);
  const [heroVisible, setHeroVisible] = useState(true);
  const [mountedHeroSlides, setMountedHeroSlides] = useState<Set<number>>(() => new Set([0, 1]));
  const heroTouchStart = useRef<{ x: number; y: number } | null>(null);
  const currentHero = heroSlides[heroIndex] ?? heroSlides[0];

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      if (motion.matches) setHeroPaused(true);
    };
    const onVisibilityChange = () => setHeroVisible(!document.hidden);
    onMotionChange();
    motion.addEventListener("change", onMotionChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      motion.removeEventListener("change", onMotionChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    setMountedHeroSlides(new Set([
      heroIndex,
      (heroIndex + 1) % heroSlides.length,
      (heroIndex - 1 + heroSlides.length) % heroSlides.length,
    ]));
  }, [heroIndex]);

  useEffect(() => {
    if (heroPaused || heroHovered || heroFocused || !heroVisible) return;
    const timer = window.setTimeout(
      () => setHeroIndex((value) => (value + 1) % heroSlides.length),
      HERO_AUTOPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [heroIndex, heroPaused, heroHovered, heroFocused, heroVisible]);

  const goToHero = (next: number) => {
    setMountedHeroSlides((previous) => new Set(previous).add(((next % heroSlides.length) + heroSlides.length) % heroSlides.length));
    setHeroIndex(((next % heroSlides.length) + heroSlides.length) % heroSlides.length);
    setHeroPaused(true);
  };

  const onHeroTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    heroTouchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const onHeroTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = heroTouchStart.current;
    const touch = event.changedTouches[0];
    heroTouchStart.current = null;
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    goToHero(heroIndex + (deltaX < 0 ? 1 : -1));
  };

  const onHeroKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goToHero(heroIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goToHero(heroIndex + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goToHero(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goToHero(heroSlides.length - 1);
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const [groupData, postData] = await Promise.all([
          requestJson("/api/safari-groups"),
          requestJson("/api/posts"),
        ]);
        setGroups(Array.isArray(groupData.groups) ? (groupData.groups as SafariGroup[]).slice(0, 2) : []);
        setPosts(Array.isArray(postData.posts) ? (postData.posts as JournalPost[]).slice(0, 3) : []);
      } catch {
        // The rest of the homepage stays usable if the studio API is offline.
      }
    };
    void load();
  }, []);

  return (
    <main>
      <section
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured wildlife photographs"
        tabIndex={0}
        className="relative isolate touch-pan-y overflow-hidden bg-charcoal"
        onKeyDown={onHeroKeyDown}
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        onFocusCapture={() => setHeroFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeroFocused(false);
        }}
        onTouchStart={onHeroTouchStart}
        onTouchEnd={onHeroTouchEnd}
        onTouchCancel={() => {
          heroTouchStart.current = null;
        }}
      >
        <div className="absolute inset-0">
          {heroSlides.map((slide, position) => {
            const active = position === heroIndex;
            if (!mountedHeroSlides.has(position) && !active) return null;
            return (
              <div
                key={slide.image}
                role="group"
                aria-roledescription="slide"
                aria-label={`${position + 1} of ${heroSlides.length}`}
                aria-hidden={!active}
                className="absolute inset-0 transition-opacity duration-[1500ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{ opacity: active ? 1 : 0 }}
              >
                <div className={`absolute inset-0 ${slide.mobileCrop}`}>
                  <picture className="block h-full w-full">
                    {slide.mobileImage ? (
                      <source
                        media="(max-width: 1023px)"
                        {...imageSources(slide.mobileImage, "100vw")}
                      />
                    ) : null}
                    <img
                      src={slide.image}
                      {...imageSources(slide.image, "100vw")}
                      alt={active ? slide.alt : ""}
                      width={slide.width}
                      height={slide.height}
                      className={`h-full w-full object-cover motion-reduce:animate-none ${
                        slide.width < slide.height ? "hero-photo-close max-lg:scale-[1.28]" : ""
                      } ${active ? "ken-burns" : "scale-[1.035]"}`}
                      style={{ objectPosition: slide.position }}
                      loading={position === 0 ? "eager" : "lazy"}
                      fetchPriority={position === 0 ? "high" : "auto"}
                      decoding="async"
                    />
                  </picture>
                </div>
              </div>
            );
          })}
        </div>

        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/45 to-transparent lg:hidden" />
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-charcoal/85 via-charcoal/45 to-charcoal/5 lg:block" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-charcoal/35 via-transparent to-charcoal/10" />

        <div className={`${shell} relative z-10 flex min-h-[calc(100svh-4rem)] flex-col lg:h-[88svh] lg:min-h-[680px] lg:max-h-[960px]`}>
          <div className="flex justify-end pt-5 sm:pt-7">
            <p
              key={currentHero.image}
              className="fade-up max-w-[75%] text-right label-caps leading-relaxed text-ivory/85 [text-shadow:0_1px_12px_rgba(16,23,19,0.9)]"
              aria-live={heroPaused || heroHovered || heroFocused ? "polite" : "off"}
            >
              {currentHero.location} · Tanzania
            </p>
          </div>

          <div className="flex flex-1 items-end pb-8 pt-12 sm:pb-10 lg:items-center lg:pb-12 lg:pt-8">
            <div className="max-w-[46rem]">
              <p className="label-caps flex items-center gap-3 text-ivory/80">
                <BrandMark className="h-[18px] w-auto shrink-0" />
                <span aria-hidden className="h-px w-8 bg-champagne sm:w-12" />
                Wildlife photography · Tanzania
              </p>
              <h1 className="font-display mt-5 text-[clamp(2.5rem,10.5vw,6.5rem)] leading-[0.92] tracking-[-0.025em] text-ivory [text-shadow:0_2px_24px_rgba(16,23,19,0.4)]">
                <span className="block">Wild Africa.</span>{" "}
                <span className="block italic">
                  Through My <span className="text-champagne">Lens.</span>
                </span>
              </h1>
              <p className="mt-6 max-w-[36rem] text-[0.95rem] leading-[1.7] text-ivory/85 sm:text-base">
                Original wildlife photography from Tanzania, fine art prints made to order in
                Arusha, and photography experiences for those who want to explore Africa through
                the lens.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link to="/work" className={heroPrimary}>
                  Explore My Work
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/safari-store" className={heroSecondary}>
                  Visit Safari Store
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-ivory/25 py-4">
            <a
              href="#selected-work"
              className="label-caps hidden min-h-11 items-center gap-2 text-ivory/80 transition-colors hover:text-champagne sm:inline-flex"
            >
              Scroll to discover <ArrowDown className="size-3.5" />
            </a>
            <div className="flex w-full flex-wrap items-center justify-between gap-3 pr-16 sm:ml-auto sm:w-auto sm:pr-0 lg:mr-20">
              <div className="flex items-center" aria-label="Choose a wildlife photograph">
                {heroSlides.map((slide, position) => (
                  <button
                    key={slide.image}
                    type="button"
                    onClick={() => goToHero(position)}
                    className="grid h-11 min-w-7 place-items-center px-1"
                    aria-label={`Show ${slide.title}`}
                    aria-current={position === heroIndex ? "true" : undefined}
                  >
                    <span
                      aria-hidden
                      className={`h-1 rounded-full transition-all motion-reduce:transition-none ${
                        position === heroIndex ? "w-5 bg-champagne" : "w-1.5 bg-ivory/60"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <p className="label-caps mr-2 hidden tabular-nums text-ivory/70 lg:block">
                  {String(heroIndex + 1).padStart(2, "0")} / {String(heroSlides.length).padStart(2, "0")}
                </p>
                <button
                  type="button"
                  onClick={() => goToHero(heroIndex - 1)}
                  className={heroControl}
                  aria-label="Previous wildlife photograph"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroPaused((value) => !value)}
                  className={heroControl}
                  aria-label={heroPaused ? "Play homepage photographs" : "Pause homepage photographs"}
                >
                  {heroPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => goToHero(heroIndex + 1)}
                  className={heroControl}
                  aria-label="Next wildlife photograph"
                >
                  <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="selected-work" className="scroll-mt-24 bg-pine py-16 text-ivory lg:py-24">
        <div className={`${shell}`}>
        <div className="flex items-end justify-between gap-6 border-b border-ivory/20 pb-6">
          <div>
            <p className="label-caps text-ivory/60">Selected work</p>
            <h2 className="font-display type-section mt-3">
              The bush, in its own time.
            </h2>
          </div>
          <Link
            to="/work"
            className="label-caps hidden items-center gap-2 border-b border-ivory/60 pb-1 hover:gap-3 sm:inline-flex"
          >
            All work ({works.length}) <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-12 lg:grid-cols-12">
          {featured.map((work, index) => (
            <WorkCard
              key={work.slug}
              work={work}
              priority={index === 0}
              className={
                index === 0
                  ? "lg:col-span-7"
                  : index === 1
                    ? "lg:col-span-5 lg:pt-16"
                    : index === 2
                      ? "lg:col-span-5"
                      : "lg:col-span-7 lg:-mt-10"
              }
            />
          ))}
        </div>
        <div className="mt-10 sm:hidden">
          <Link
            to="/work"
            className="label-caps inline-flex h-12 w-full items-center justify-center gap-2 border border-ivory/60 px-7 text-ivory transition-colors hover:bg-ivory hover:text-pine"
          >
            All work ({works.length}) <ArrowRight className="size-4" />
          </Link>
        </div>
        </div>
      </section>

      <section className="border-y border-ivory/15 bg-forest text-ivory">
        <div className={`${shell} grid gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24`}>
          <div>
            <p className="label-caps text-ivory/60">The approach</p>
            <blockquote className="font-display type-section mt-5">
              “The dream started when I was fourteen. Now I stand in the grass
              and wait for the light.”
            </blockquote>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <span className="font-signature text-[2rem] leading-none text-champagne">
                James Mbise
              </span>
              <span className="label-caps text-ivory/60">Arusha · Tanzania</span>
            </div>
          </div>
          <div className="flex flex-col justify-end gap-6 lg:pt-24">
            <p className="text-base leading-relaxed text-foreground/80">
              I work the northern circuit, mostly from a vehicle, sometimes on
              foot with a guide. Most of what I know came from rangers,
              trackers, and a great many quiet mornings.
            </p>
            <p className="text-base leading-relaxed text-foreground/80">
              Every print comes from the same archive: elephant herds in
              Tarangire, lions on the crater rim, flamingos at Natron, and the
              migration as it moves north.
            </p>
            <Link
              to="/about"
              className="label-caps inline-flex min-h-11 w-fit items-center gap-2 border-b border-ivory/60 pb-1 hover:gap-3"
            >
              More about James <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <section className={`${shell} py-16 lg:py-24`}>
        <div className="flex items-end justify-between gap-6 border-b border-border pb-6">
          <div>
            <p className="label-caps text-muted-foreground">The print room</p>
            <h2 className="font-display type-section mt-3">
              Prints, made to order.
            </h2>
          </div>
          <Link
            to="/shop"
            className="label-caps hidden items-center gap-2 border-b border-foreground pb-1 hover:gap-3 sm:inline-flex"
          >
            All prints <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {prints.map((work) => (
            <WorkCard key={work.slug} work={work} showPrice />
          ))}
        </div>
        <p className="mt-10 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Archival pigment prints on Hahnemühle Photo Rag 308 gsm. Edition of 25
          plus 2 artist proofs, signed and numbered, with a certificate of
          authenticity.
        </p>
      </section>

      <section className="border-y border-border bg-secondary/50">
        <div className={`${shell} grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20`}>
          <div>
            <p className="label-caps text-store-gold">Safari Store</p>
            <h2 className="font-display type-section mt-4">Field-ready pieces for the bush.</h2>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-foreground/80">
              Clothing, camera carry, drinkware and gifts selected for days in the field. Product
              previews, prices and stock come from the store catalogue.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/safari-store" className={btnOutline}>
                Browse the Safari Store <ArrowRight className="size-4" />
              </Link>
            </div>
            <p className="mt-5 max-w-lg text-xs leading-relaxed text-muted-foreground">
              Checkout runs in test mode. No payment is taken and nothing ships automatically.
            </p>
          </div>
          <div className="img-zoom overflow-hidden bg-secondary">
            <img
              src="/photos/store/acacia-field-shirt.jpg"
              {...imageSources("/photos/store/acacia-field-shirt.jpg", "(max-width: 1023px) 100vw, 50vw")}
              alt="Acacia field shirt from the Safari Store"
              className="aspect-[5/4] w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </section>

      <section className="bg-forest text-ivory">
        <div className={`${shell} grid gap-10 py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:py-24`}>
          <div>
            <p className="label-caps text-ivory/60">Safari groups</p>
            <h2 className="font-display type-section mt-4 text-ivory">
              Come into the field.
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-ivory/75">
              A few small-group departures each season, planned around light and
              the long wait. Travel with the person who made the photographs.
            </p>
            <Link
              to="/safaris"
              className="label-caps mt-8 inline-flex min-h-11 items-center gap-2 border-b border-ivory/60 pb-1 hover:gap-3"
            >
              All departures <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="border-t border-ivory/25">
            {groups.length === 0 ? (
              <div className="pt-6">
                <p className="font-display text-xl">The next departures are being planned.</p>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-ivory/70">
                  Write to the studio with your travel dates and James will
                  suggest a route for the season.
                </p>
                <Link to="/contact" className="label-caps mt-5 inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
                  Plan a trip <ArrowRight className="size-3.5" />
                </Link>
              </div>
            ) : (
              groups.map((group) => {
                const remaining = Math.max(group.seats - group.seatsTaken, 0);
                return (
                  <Link
                    key={group.id}
                    to={`/safaris/${group.slug}`}
                    className="group flex flex-wrap items-start justify-between gap-4 border-b border-ivory/25 py-6 last:border-b-0"
                  >
                    <div>
                      <p className="label-caps text-ivory/60">
                        {formatRange(group.start_date, group.end_date)} · {group.destination}
                      </p>
                      <p className="font-display type-card mt-2 lg:text-xl">
                        {group.title}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-ivory/65">
                        <MapPin className="size-3.5" strokeWidth={1.5} />
                        {remaining === 0 ? "Group full" : `${remaining} places open`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-2xl tabular-nums">{money(group.price)}</p>
                      <p className="label-caps text-ivory/70">per person</p>
                      <span className="label-caps mt-3 inline-flex items-center gap-2 border-b border-ivory/50 pb-0.5 group-hover:gap-3">
                        Join <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </section>

      <section className="bg-forest py-16 text-ivory lg:py-24">
        <div className={`${shell}`}>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ivory/20 pb-6">
          <div>
            <p className="label-caps text-ivory/60">Field notes</p>
            <h2 className="font-display type-section mt-3">From the notebook.</h2>
          </div>
          <Link
            to="/journal"
            className="label-caps inline-flex min-h-11 items-center gap-2 border-b border-ivory/60 pb-1 hover:gap-3"
          >
            Read the journal <ArrowRight className="size-3.5" />
          </Link>
        </div>
        {posts.length === 0 ? (
          <p className="mt-8 max-w-xl text-sm leading-relaxed text-ivory/70">
            Notes from the northern circuit will appear here as the season
            unfolds. The first entries are being written in Arusha.
          </p>
        ) : (
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {posts.map((post) => (
              <Link key={post.id} to={`/journal/${post.slug}`} className="group">
                {post.image && (
                  <div className="img-zoom overflow-hidden bg-deep">
                    <img
                      src={post.image}
                      {...imageSources(post.image, "(max-width: 767px) 100vw, 33vw")}
                      alt=""
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                )}
                <p className="label-caps mt-4 text-ivory/60">{postDate(post)}</p>
                <h3 className="font-display type-card mt-2 transition-colors group-hover:text-ivory/70">
                  {post.title}
                </h3>
                {post.excerpt && (
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ivory/70">
                    {post.excerpt}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
        </div>
      </section>

      <section className="border-t border-border">
        <div className={`${shell} grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16 lg:py-24`}>
          <div>
            <p className="label-caps text-muted-foreground">Gear rental</p>
            <h2 className="font-display type-section mt-4">
              Shoot with the cameras I use.
            </h2>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-foreground/80">
              The bodies and long lenses behind these pictures are available to
              rent — a Canon R5, a Sony α1, and the super-telephotos that reach
              across a valley. Cleaned, insured, and set up before your first
              game drive, from $15 a day.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/rentals" className={btnOutline}>
                Browse safari gear
                <ArrowRight className="size-4" />
              </Link>
            </div>
            <p className="label-caps mt-6 text-muted-foreground">
              Pickup in Arusha · 15% off 7+ days
            </p>
          </div>
          <div className="img-zoom overflow-hidden bg-secondary">
            <img
              src="/photos/rental-canon-600.jpg"
              {...imageSources("/photos/rental-canon-600.jpg", "(max-width: 1023px) 100vw, 50vw")}
              alt="Canon RF 600mm f/4 super-telephoto lens"
              className="aspect-square w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </section>

      <section className="border-t border-ivory/15 bg-forest text-ivory">
        <div className={`${shell} grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16 lg:py-24`}>
          <div className="img-zoom overflow-hidden bg-deep lg:order-1">
            <img
              src="/photos/james-atlas.jpg"
              {...imageSources("/photos/james-atlas.jpg", "(max-width: 1023px) 100vw, 50vw")}
              alt="Matriarch — an elephant portrait in golden light"
              className="aspect-[4/5] w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
          <div>
            <p className="label-caps text-ivory/60">Assignments</p>
            <h2 className="font-display type-section mt-4">
              Conservation stories, lodges, and private commissions.
            </h2>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-ivory/80">
              I take on a small number of assignments each season — conservation
              and travel stories, safari-camp and lodge imagery, and private
              commissions. If your project needs patience and local knowledge,
              we should talk.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/contact" className={btnOutline}>
                Start a conversation
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
