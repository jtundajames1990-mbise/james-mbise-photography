import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, MapPin, Pause, Play } from "lucide-react";
import { Link } from "@/lib/router";
import { works, money } from "@/data/works";
import { requestJson } from "@/lib/api";
import { formatRange, postDate, type JournalPost, type SafariGroup } from "@/lib/content";
import { WorkCard } from "@/components/site/WorkCard";
import { shell, btnOutline } from "@/lib/styles";
import { imageSources } from "@/lib/images";

const featured = works.filter((work) => work.featured);
const prints = works.filter((work) => ["dunes", "chiaroscuro", "harvest"].includes(work.slug));
const HERO_AUTOPLAY_MS = 4000;
const heroSlides = [
  {
    image: "/photos/james-still-water.jpg",
    title: "Still Water",
    location: "Tarangire National Park",
    year: 2024,
    alt: "Elephants drinking at a waterhole in Tarangire at sunrise",
  },
  {
    image: "/photos/james-north-ridge.jpg",
    title: "The Rift Wall",
    location: "Lake Manyara",
    year: 2025,
    alt: "Elephants crossing the flats below the Rift Escarpment in evening light",
  },
  {
    image: "/photos/james-the-crossing.jpg",
    title: "The Crossing",
    location: "Mara River, Serengeti",
    year: 2025,
    alt: "The wildebeest migration gathering at the Mara River in Serengeti",
  },
  {
    image: "/photos/james-undertow.jpg",
    title: "Undertow",
    location: "Lake Natron",
    year: 2023,
    alt: "Lesser flamingos feeding in the soda shallows at Lake Natron",
  },
] as const;
const heroPrimary =
  "group inline-flex h-13 w-full items-center justify-between gap-6 border border-ivory bg-ivory px-6 label-caps text-charcoal transition-colors hover:border-champagne hover:bg-champagne sm:w-auto sm:min-w-52 sm:px-7 lg:w-full xl:w-auto";
const heroSecondary =
  "inline-flex h-13 w-full items-center justify-center border border-ivory/45 bg-transparent px-6 label-caps text-ivory transition-colors hover:border-ivory hover:bg-ivory/10 sm:w-auto sm:px-7 lg:w-full xl:w-auto";

export function Home() {
  const [groups, setGroups] = useState<SafariGroup[]>([]);
  const [posts, setPosts] = useState<JournalPost[]>([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroVisible, setHeroVisible] = useState(true);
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
    if (heroPaused || !heroVisible) return;
    const timer = window.setTimeout(
      () => setHeroIndex((value) => (value + 1) % heroSlides.length),
      HERO_AUTOPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [heroIndex, heroPaused, heroVisible]);

  const goToHero = (next: number) => {
    setHeroIndex(((next % heroSlides.length) + heroSlides.length) % heroSlides.length);
    setHeroPaused(true);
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
      <section className="relative isolate bg-forest">
        <div className="grid lg:h-[calc(100svh-5.0625rem)] lg:min-h-[640px] lg:max-h-[960px] lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
          <figure
            className="relative order-1 h-[43svh] min-h-[300px] overflow-hidden bg-deep sm:h-[48svh] lg:order-2 lg:h-full lg:min-h-0"
            aria-label="Featured wildlife photographs"
            aria-roledescription="carousel"
          >
            <div className="absolute inset-0">
              {heroSlides.map((slide, position) => (
                <div
                  key={slide.image}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${position + 1} of ${heroSlides.length}`}
                  aria-hidden={position !== heroIndex}
                  className="absolute inset-0"
                >
                  <img
                    src={slide.image}
                    {...imageSources(slide.image, "(max-width: 1023px) 100vw, 62vw")}
                    alt={position === heroIndex ? slide.alt : ""}
                    className="h-full w-full object-cover object-center transition-[opacity,transform] duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    loading={position === 0 ? "eager" : "lazy"}
                    fetchPriority={position === 0 ? "high" : "auto"}
                    decoding="async"
                    style={{
                      opacity: position === heroIndex ? 1 : 0,
                      transform: position === heroIndex ? "scale(1)" : "scale(1.025)",
                    }}
                  />
                </div>
              ))}
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-4 border border-ivory/20 sm:inset-6" />
            <figcaption className="absolute right-6 top-6 max-w-[calc(100%_-_3rem)] border border-ivory/30 bg-charcoal/35 px-3 py-2 text-right label-caps text-ivory/85 backdrop-blur-sm sm:right-8 sm:top-8">
              {currentHero.location} · {currentHero.year}
            </figcaption>
            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 sm:inset-x-6 sm:bottom-6">
              <p className="label-caps hidden text-ivory/75 sm:block">
                {String(heroIndex + 1).padStart(2, "0")} / {String(heroSlides.length).padStart(2, "0")}
              </p>
              <div className="ml-auto flex items-center gap-1">
                {heroSlides.map((slide, position) => (
                  <button
                    key={slide.image}
                    type="button"
                    onClick={() => goToHero(position)}
                    className="grid size-11 place-items-center"
                    aria-label={`Show ${slide.title}`}
                    aria-current={position === heroIndex ? "true" : undefined}
                  >
                    <span
                      aria-hidden
                      className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                        position === heroIndex ? "w-6 bg-champagne" : "w-2 bg-ivory/65"
                      }`}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setHeroPaused((value) => !value)}
                  className="ml-1 grid size-11 place-items-center border border-ivory/35 bg-forest/55 text-ivory backdrop-blur-sm transition-colors hover:border-ivory hover:bg-ivory hover:text-forest"
                  aria-label={heroPaused ? "Play homepage photographs" : "Pause homepage photographs"}
                >
                  {heroPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
              </div>
            </div>
          </figure>

          <div className="order-2 flex flex-col justify-between px-5 py-10 sm:px-8 lg:order-1 lg:px-10 lg:py-14 xl:px-14">
            <div className="max-w-[34rem]">
              <p className="label-caps flex items-center gap-3 text-ivory/75">
                <span aria-hidden className="h-px w-8 bg-champagne sm:w-12" />
                Wildlife photography · Tanzania
              </p>
              <h1 className="font-display mt-6 text-[clamp(2.75rem,4.8vw,5.25rem)] leading-[0.94] text-ivory">
                <span className="block">Wild Africa.</span>{" "}
                <span className="block italic">
                  Through My <span className="text-champagne">Lens.</span>
                </span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-[0.98rem] leading-[1.75] text-ivory/80 sm:text-base">
                Original wildlife photography from Tanzania, fine art prints made to order in
                Arusha, and photography experiences for those who want to explore Africa through
                the lens.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link to="/work" className={heroPrimary}>
                  Explore My Work
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/safari-store" className={heroSecondary}>
                  Visit Safari Store
                </Link>
              </div>
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-ivory/25 pt-5">
              <p className="label-caps inline-flex items-center gap-2 text-ivory/70">
                <MapPin className="size-3.5 text-champagne" />
                Arusha, Tanzania
              </p>
              <p className="label-caps hidden text-ivory/55 xl:block">
                Photography · Fine-art prints · Safari groups
              </p>
              <a
                href="#selected-work"
                className="label-caps inline-flex min-h-11 items-center gap-2 text-ivory/80 transition-colors hover:text-champagne"
              >
                Scroll to discover <ArrowDown className="size-3.5" />
              </a>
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
            <p className="label-caps mt-6 text-ivory/60">James Mbise, Arusha</p>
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
