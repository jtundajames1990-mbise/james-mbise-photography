import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/lib/router";
import { listProducts, type ProductList } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { shell } from "@/lib/styles";
import { storeCategories } from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { ProductCard } from "@/components/store/ProductCard";
import { CategoryIcon } from "@/components/store/CategoryIcon";
import { DemoNotice } from "@/components/store/DemoNotice";

export function StoreCollections() {
  const [data, setData] = useState<ProductList | null>(null);
  const [error, setError] = useState("");

  usePageMeta({
    title: "Collections — Safari Store — James Mbise Photographer",
    description:
      "Safari clothing, field gear, batik-inspired textiles, wildlife photography T-shirts, mugs, bottles and exclusive gift sets from the Safari Store by James Mbise.",
    path: "/safari-store/collections",
    image: "/photos/store/store-hero.jpg",
  });

  useEffect(() => {
    let alive = true;
    listProducts({ sort: "featured", limit: 12 })
      .then((result) => alive && setData(result))
      .catch((cause: Error) => alive && setError(cause.message));
    return () => {
      alive = false;
    };
  }, []);

  const counts = new Map((data?.categories ?? []).map((category) => [category.key, category.count]));
  const featured = (data?.products ?? []).filter((product) => product.featured).slice(0, 4);

  return (
    <StoreLayout>
      <DemoNotice catalogue={data?.catalogue ?? "demo"} />

      <header className={`${shell} py-12 lg:py-16`}>
        <p className="label-caps text-muted-foreground">Safari Store</p>
        <h1 className="font-display type-page mt-3">Collections</h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-foreground/80">
          Seven collections covering what actually travels well in Tanzania — field
          clothing, camera carry, batik-inspired textiles, and merchandise printed with
          James&rsquo;s own wildlife photography.
        </p>
      </header>

      {error && (
        <div className={shell}>
          <p role="alert" className="border border-border bg-secondary/50 px-4 py-3 text-sm">
            The collections could not load. {error}
          </p>
        </div>
      )}

      <div className={`${shell} grid gap-5 pb-16 md:grid-cols-2 lg:grid-cols-3`}>
        {storeCategories.map((category, index) => {
          const count = counts.get(category.key);
          return (
            <Link
              key={category.key}
              to={`/safari-store/category/${category.key}`}
              className="group flex flex-col border border-border bg-background"
            >
              <div className="overflow-hidden">
                <img
                  src={category.image}
                  alt=""
                  loading={index < 3 ? "eager" : "lazy"}
                  className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display flex items-center gap-2 text-xl leading-tight">
                    <CategoryIcon category={category.key} className="size-4 text-champagne" />
                    {category.name}
                  </h2>
                  {typeof count === "number" && count > 0 && (
                    <span className="label-caps shrink-0 text-muted-foreground">{count} pieces</span>
                  )}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{category.blurb}</p>
                <span className="label-caps mt-4 inline-flex items-center gap-2 text-foreground">
                  Shop collection <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {featured.length > 0 && (
        <section className="border-t border-border bg-secondary/40">
          <div className={`${shell} py-14`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-display type-section">Chosen by the studio</h2>
              <Link
                to="/safari-store/search"
                className="label-caps border-b border-foreground pb-1 hover:opacity-70"
              >
                Search everything
              </Link>
            </div>
            <div className="mt-8 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}
    </StoreLayout>
  );
}
