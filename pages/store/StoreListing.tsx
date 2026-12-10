import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { listProducts, type ProductList } from "@/lib/store-client";
import { usePageMeta } from "@/lib/meta";
import { shell } from "@/lib/styles";
import { categoryName, storeCategories } from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { ProductCard } from "@/components/store/ProductCard";
import { CategoryIcon } from "@/components/store/CategoryIcon";
import { CategoryHero } from "@/components/store/CategoryHero";
import { DemoNotice } from "@/components/store/DemoNotice";

const SORTS = [
  { key: "featured", label: "Featured" },
  { key: "newest", label: "Newest" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
  { key: "name", label: "Name A–Z" },
];

const PAGE_SIZE = 12;

export function StoreListing({ mode, category: fixedCategory }: { mode: "category" | "search"; category?: string }) {
  const { search, navigate } = useRouter();
  const params = useMemo(() => new URLSearchParams(search), [search]);

  const q = params.get("q") ?? "";
  const category = fixedCategory ?? params.get("category") ?? "";
  const sort = params.get("sort") ?? "featured";
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const base = mode === "category" ? `/safari-store/category/${category}` : "/safari-store/search";

  const [result, setResult] = useState<ProductList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [searchDraft, setSearchDraft] = useState(q);
  const [minDraft, setMinDraft] = useState(min);
  const [maxDraft, setMaxDraft] = useState(max);

  const heading = mode === "category" ? categoryName(category) : "Search the store";
  const info = mode === "category" ? storeCategories.find((entry) => entry.key === category) : undefined;
  const blurb =
    mode === "category"
      ? info?.blurb ?? ""
      : "Find safari clothing, batik-inspired textiles, field gear, photography T-shirts, mugs and gift sets.";

  usePageMeta({
    title:
      mode === "category"
        ? `${heading} — Safari Store — James Mbise`
        : q
          ? `“${q}” — Safari Store — James Mbise`
          : "Search — Safari Store — James Mbise",
    description:
      mode === "category"
        ? `${heading} from the Safari Store by James Mbise. ${blurb}`
        : `Search the Safari Store for safari clothing, batik-inspired textiles, wildlife photography merchandise and field gear. ${q ? `Results for ${q}.` : ""}`,
    path: base,
    image: info?.banner ?? info?.image ?? "/photos/store/store-hero.jpg",
  });

  useEffect(() => {
    setSearchDraft(q);
    setMinDraft(min);
    setMaxDraft(max);
  }, [q, min, max]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setResult(null);
    listProducts({ q, category, sort, min, max, page, limit: PAGE_SIZE }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data);
          setLoading(false);
        }
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) {
          setError(cause.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [q, category, sort, min, max, page, retry]);

  function update(changes: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete("page");
    const queryString = next.toString();
    navigate(queryString ? `${base}?${queryString}` : base);
  }

  const activeFilters = [q && `“${q}”`, category && mode === "search" && categoryName(category), min && `from TZS ${min}`, max && `up to TZS ${max}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <StoreLayout>
      {result && <DemoNotice catalogue={result.catalogue} />}

      {mode === "category" && info ? (
        <CategoryHero category={info} products={result?.products ?? []} />
      ) : (
        <header className={`${shell} pt-10 lg:pt-14`}>
          <nav aria-label="Breadcrumb" className="label-caps text-muted-foreground">
            <Link to="/safari-store" className="hover:underline">Safari Store</Link>
            <span className="mx-2">/</span>
            <span>Search</span>
          </nav>
          <h1 className="font-display type-page mt-4">{heading}</h1>
          {blurb && <p className="mt-4 max-w-xl text-base leading-relaxed text-foreground/80">{blurb}</p>}
        </header>
      )}

      <div className={`${shell} mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-y border-border py-3`}>
        <span className="label-caps inline-flex items-center gap-2 text-muted-foreground">
          <SlidersHorizontal className="size-3.5" /> Filters
        </span>
        <div className="no-scrollbar flex flex-wrap items-center gap-1.5">
          <Link
            to={mode === "category" ? base : "/safari-store/search"}
            className={`label-caps inline-flex min-h-11 items-center border px-3 py-1.5 ${
              !category
                ? "border-forest bg-forest text-ivory"
                : "border-border hover:border-ivory"
            }`}
          >
            All
          </Link>
          {storeCategories.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() =>
                mode === "category"
                  ? navigate(`/safari-store/category/${entry.key}`)
                  : update({ category: entry.key })
              }
              className={`label-caps inline-flex min-h-11 items-center gap-1.5 border px-3 py-1.5 ${
                category === entry.key
                  ? "border-forest bg-forest text-ivory"
                  : "border-border hover:border-ivory"
              }`}
            >
              <CategoryIcon category={entry.key} className="size-3.5" />
              {entry.name}
            </button>
          ))}
        </div>
      </div>

      <div className={`${shell} mt-6`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <form
            className="flex w-full max-w-xl"
            onSubmit={(event) => {
              event.preventDefault();
              if (mode === "category") {
                navigate(`/safari-store/search?q=${encodeURIComponent(searchDraft.trim())}`);
              } else {
                update({ q: searchDraft.trim() || null });
              }
            }}
            role="search"
          >
            <label htmlFor="store-search" className="sr-only">Search products</label>
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="store-search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Search clothing, batik, gear, wildlife designs…"
                className="h-11 w-full border border-border bg-transparent pl-11 pr-4 text-sm focus:border-foreground focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="label-caps h-11 border border-l-0 border-border px-5 hover:bg-foreground hover:text-background"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-end gap-4">
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                update({ min: minDraft.trim() || null, max: maxDraft.trim() || null });
              }}
            >
              <label className="block">
                <span className="label-caps text-muted-foreground">Min TZS</span>
                <input
                  inputMode="numeric"
                  value={minDraft}
                  onChange={(event) => setMinDraft(event.target.value.replace(/[^0-9]/g, ""))}
                  className="mt-1 h-11 w-24 border border-border bg-transparent px-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="label-caps text-muted-foreground">Max TZS</span>
                <input
                  inputMode="numeric"
                  value={maxDraft}
                  onChange={(event) => setMaxDraft(event.target.value.replace(/[^0-9]/g, ""))}
                  className="mt-1 h-11 w-24 border border-border bg-transparent px-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
                />
              </label>
              <button type="submit" className="label-caps h-11 border border-border px-3 hover:border-foreground">
                Apply
              </button>
            </form>

            <label className="block">
              <span className="label-caps text-muted-foreground">Sort</span>
              <select
                value={sort}
                onChange={(event) => update({ sort: event.target.value === "featured" ? null : event.target.value })}
                className="mt-1 h-11 border border-line bg-background px-2 text-sm text-foreground focus:border-champagne focus:outline-none"
              >
                {SORTS.map((entry) => (
                  <option key={entry.key} value={entry.key}>{entry.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <p className="mt-5 text-sm text-muted-foreground">
          {activeFilters && <span className="text-foreground">{activeFilters} — </span>}
          {error
            ? "Catalogue unavailable"
            : loading
              ? "Loading…"
              : result
                ? `${result.total} ${result.total === 1 ? "piece" : "pieces"}`
                : "No catalogue loaded"}
          {result && result.pages > 1 && ` · page ${result.page} of ${result.pages}`}
        </p>
      </div>

      <div id="category-products" className={`${shell} scroll-mt-32 pb-20 pt-6`}>
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-5 border border-border bg-secondary/50 px-5 py-6 text-sm">
            <div>
              <p className="font-display text-lg">The store is not answering.</p>
              <p className="mt-2 text-muted-foreground">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
              className="label-caps inline-flex h-11 items-center border border-forest bg-forest px-5 text-ivory hover:border-forest-hover hover:bg-forest-hover"
            >
              Try again
            </button>
          </div>
        )}

        {!error && loading && (
          <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[4/5] w-full bg-muted" />
                <div className="mt-3 h-3 w-1/3 bg-muted" />
                <div className="mt-2 h-4 w-2/3 bg-muted" />
              </div>
            ))}
          </div>
        )}

        {!error && !loading && result && result.products.length === 0 && (
          <div className="border border-border px-6 py-16 text-center">
            <p className="font-display text-2xl">Nothing matched.</p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
              No products match these filters yet. Try a broader search term or clear the price
              range — new pieces are added as they are photographed.
            </p>
            <Link
              to={base}
              className="label-caps mt-6 inline-flex h-11 items-center border border-foreground px-6 hover:bg-foreground hover:text-background"
            >
              Clear filters
            </Link>
          </div>
        )}

        {!error && !loading && result && result.products.length > 0 && (
          <>
            <div className="grid gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {result.products.map((product, index) => (
                <ProductCard key={product.id} product={product} priority={index < 4} />
              ))}
            </div>

            {result.pages > 1 && (
              <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={result.page <= 1}
                  onClick={() => {
                    const next = new URLSearchParams(search);
                    next.set("page", String(result.page - 1));
                    navigate(`${base}?${next.toString()}`);
                  }}
                  className="label-caps h-10 border border-border px-4 hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
                >
                  Previous
                </button>
                {Array.from({ length: result.pages }).map((_, index) => {
                  const number = index + 1;
                  return (
                    <button
                      key={number}
                      type="button"
                      aria-current={number === result.page ? "page" : undefined}
                      onClick={() => {
                        const next = new URLSearchParams(search);
                        if (number === 1) next.delete("page");
                        else next.set("page", String(number));
                        const qs = next.toString();
                        navigate(qs ? `${base}?${qs}` : base);
                      }}
                      className={`label-caps size-10 border ${
                        number === result.page
                          ? "border-forest bg-forest text-ivory"
                          : "border-border hover:border-ivory"
                      }`}
                    >
                      {number}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={result.page >= result.pages}
                  onClick={() => {
                    const next = new URLSearchParams(search);
                    next.set("page", String(result.page + 1));
                    navigate(`${base}?${next.toString()}`);
                  }}
                  className="label-caps h-10 border border-border px-4 hover:border-foreground disabled:pointer-events-none disabled:opacity-40"
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </StoreLayout>
  );
}
