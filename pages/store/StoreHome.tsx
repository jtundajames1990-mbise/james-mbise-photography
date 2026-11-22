import { useEffect, useState } from "react";
import { ArrowRight, Compass, Mail, ShieldCheck, Truck } from "lucide-react";
import { Link } from "@/lib/router";
import { listProducts, type ProductList } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { shell } from "@/lib/styles";
import { storeCategories, tzs } from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { ProductCard } from "@/components/store/ProductCard";
import { DemoNotice } from "@/components/store/DemoNotice";
import { NewsletterForm } from "@/components/store/NewsletterForm";

const heroBtn =
  "inline-flex h-12 items-center justify-center gap-2 border px-7 label-caps transition-colors";

export function StoreHome() {
  const [data, setData] = useState<ProductList | null>(null);
  const [error, setError] = useState("");

  usePageMeta({
    title: "Safari Store — Take the Wild With You — James Mbise",
    description:
      "Safari clothing, field gear, batik-inspired textiles and merchandise printed with original Tanzanian wildlife photography by James Mbise. Shop the Safari Store.",
    path: "/safari-store",
    image: "/photos/store/store-hero.jpg",
  });

  useEffect(() => {
    let alive = true;
    listProducts({ sort: "featured", limit: 8 })
      .then((result) => alive && setData(result))
      .catch((cause: Error) => alive && setError(cause.message));
    return () => {
      alive = false;
    };
  }, []);

  const products = data?.products.filter((product) => product.status !== "draft") ?? [];
  const bestSellers = products.slice(0, 4);
  const photographyGoods = products.filter(
    (product) => product.category === "tshirts" || product.category === "mugs",
  ).slice(0, 3);

  return (
    <StoreLayout>
      <section className="relative isolate overflow-hidden bg-store-forest">
        <img
          src="/photos/store/store-hero.jpg"
          alt="A safari guide beside an open vehicle at sunset in the Tanzanian bush"
          className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-store-charcoal/80 via-store-charcoal/45 to-transparent" />
        <div className={`${shell} relative flex min-h-[68vh] flex-col justify-end pb-14 pt-28 lg:min-h-[74vh] lg:pb-20`}>
          <p className="label-caps text-store-sand">James Mbise · Safari Store</p>
          <h1 className="store-display store-hero-type mt-4 max-w-3xl text-ivory">
            Take the Wild
            <br />
            With You.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-ivory/85 sm:text-lg">
            Discover safari essentials, adventure clothing, batik-inspired textiles
            and exclusive merchandise featuring original wildlife photography by
            James Mbise.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              to="/safari-store/collections"
              className={`${heroBtn} border-forest bg-forest text-ivory hover:border-forest-hover hover:bg-forest-hover`}
            >
              Shop Collection
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </Link>
            <Link
              to="/shop"
              className={`${heroBtn} border-ivory/45 text-ivory hover:border-ivory hover:bg-ivory/10`}
            >
              Explore Wildlife Prints
            </Link>
          </div>
        </div>
      </section>

      <DemoNotice catalogue={data?.catalogue ?? "demo"} />

      <section className={`${shell} py-16 lg:py-20`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-caps text-muted-foreground">Featured collections</p>
            <h2 className="font-display type-section mt-2">Field kit and studio cloth.</h2>
          </div>
          <Link
            to="/safari-store/collections"
            className="label-caps inline-flex items-center gap-2 border-b border-foreground pb-1 hover:opacity-70"
          >
            All collections <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {storeCategories.map((category, index) => (
            <Link
              key={category.key}
              to={`/safari-store/category/${category.key}`}
              className="group relative block overflow-hidden bg-store-charcoal"
            >
              <img
                src={category.image}
                alt=""
                loading={index < 3 ? "eager" : "lazy"}
                className="aspect-[5/4] w-full object-cover opacity-90 transition duration-700 group-hover:scale-[1.03] group-hover:opacity-100"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-store-charcoal/85 via-store-charcoal/15 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <p className="store-display text-xl text-ivory">{category.name}</p>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-ivory/75">
                  {category.blurb}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-secondary/40">
        <div className={`${shell} py-16 lg:py-20`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label-caps text-muted-foreground">Best sellers</p>
              <h2 className="font-display type-section mt-2">Field favourites.</h2>
            </div>
            <Link
              to="/safari-store/collections"
              className="label-caps inline-flex items-center gap-2 border-b border-foreground pb-1 hover:opacity-70"
            >
              Browse the store <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {error && (
            <p role="alert" className="mt-8 border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
              The store could not load just now. {error}
            </p>
          )}

          {!data && !error && (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="animate-pulse">
                  <div className="aspect-[4/5] w-full bg-muted" />
                  <div className="mt-3 h-3 w-1/3 bg-muted" />
                  <div className="mt-2 h-4 w-2/3 bg-muted" />
                </div>
              ))}
            </div>
          )}

          {bestSellers.length > 0 && (
            <div className="mt-8 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {bestSellers.map((product, index) => (
                <ProductCard key={product.id} product={product} priority={index < 2} />
              ))}
            </div>
          )}

          {data && bestSellers.length === 0 && (
            <p className="mt-8 border border-border bg-background px-4 py-6 text-sm text-muted-foreground">
              The first pieces are being photographed and prepared. Check back soon, or{" "}
              <Link to="/contact" className="underline underline-offset-2">
                write to the studio
              </Link>
              .
            </p>
          )}
        </div>
      </section>

      <section className="bg-deep text-ivory">
        <div className={`${shell} grid gap-10 py-16 lg:grid-cols-2 lg:items-center lg:gap-16 lg:py-20`}>
          <div className="order-2 lg:order-1">
            <p className="label-caps text-store-gold">The photographer&rsquo;s collection</p>
            <h2 className="store-display type-page mt-3 max-w-lg">
              Wild Africa, Captured by James Mbise.
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-ivory/80">
              Every shirt, mug and bottle in this collection carries one of James&rsquo;s
              own photographs — made in the Serengeti, Ngorongoro and the Tanzanian
              bush, never stock imagery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/safari-store/category/tshirts"
                className={`${heroBtn} border-forest bg-forest text-ivory hover:border-forest-hover hover:bg-forest-hover`}
              >
                Shop photography T-shirts
              </Link>
              <Link
                to="/safari-store/category/mugs"
                className={`${heroBtn} border-ivory/45 text-ivory hover:border-ivory hover:bg-ivory/10`}
              >
                Wildlife mugs
              </Link>
            </div>
            {photographyGoods.length > 0 && (
              <p className="mt-8 text-sm text-ivory/70">
                From {tzs(Math.min(...photographyGoods.map((product) => product.price)))}
              </p>
            )}
          </div>
          <div className="order-1 grid grid-cols-2 gap-3 lg:order-2">
            <img
              src="/photos/store/matriarch-tee.jpg"
              alt="Matriarch T-shirt printed with an elephant portrait by James Mbise"
              loading="lazy"
              className="aspect-[3/4] w-full object-cover"
            />
            <img
              src="/photos/store/still-water-mug.jpg"
              alt="Still Water mug printed with elephants at a Tarangire waterhole"
              loading="lazy"
              className="mt-10 aspect-[3/4] w-full object-cover"
            />
          </div>
        </div>
      </section>

      <section className={`${shell} py-16 lg:py-20`}>
        <p className="label-caps text-muted-foreground">In the field</p>
        <h2 className="font-display type-section mt-2 max-w-2xl">
          Made for long days, dusty roads and early light.
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            {
              image: "/photos/store/category-gear.jpg",
              title: "Game drives",
              text: "Neutral tones and quiet fabrics that sit well in an open vehicle and photograph cleanly.",
            },
            {
              image: "/photos/store/category-mugs.jpg",
              title: "Camp mornings",
              text: "Mugs and bottles that survive the drive from Arusha to the rim of the crater.",
            },
            {
              image: "/photos/store/category-clothing.jpg",
              title: "Walking safari",
              text: "Light layers, secure carry and hands free for binoculars when the light changes.",
            },
          ].map((item) => (
            <figure key={item.title} className="group">
              <img
                src={item.image}
                alt=""
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:opacity-90"
              />
              <figcaption className="mt-4">
                <p className="font-display text-lg">{item.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="border-t border-border">
        <div className={`${shell} grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4`}>
          {[
            {
              icon: ShieldCheck,
              title: "Honest checkout",
              text: "Prices, shipping and any discount are confirmed on the server before an order is created.",
            },
            {
              icon: Truck,
              title: "Shipping shown first",
              text: "Fees for Tanzania and configured international zones are displayed before you pay.",
            },
            {
              icon: Compass,
              title: "Clear returns",
              text: "Unworn items can be returned within 14 days — the full policy is published.",
            },
            {
              icon: Mail,
              title: "Studio support",
              text: "Questions go straight to James and the studio team at hello@jamesmbise.photo.",
            },
          ].map((item) => (
            <div key={item.title}>
              <item.icon className="size-5 text-store-gold" strokeWidth={1.5} />
              <p className="mt-3 label-caps">{item.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-border bg-secondary/40">
        <div className={`${shell} grid gap-8 py-14 lg:grid-cols-[1fr_1.1fr] lg:items-start`}>
          <div>
            <p className="label-caps text-muted-foreground">Store notes</p>
            <h2 className="font-display type-section mt-2">New work, first.</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
              Occasional emails when a new wildlife design or a limited gift set is
              released. Nothing else.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </section>
    </StoreLayout>
  );
}
