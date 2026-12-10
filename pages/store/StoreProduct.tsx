import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Minus, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Link, useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api";
import { getProduct } from "@/lib/store-client";
import { MAX_STORE_QTY, useStoreCartActions } from "@/lib/store-cart";
import { usePageMeta, productJsonLd } from "@/lib/meta";
import { shell } from "@/lib/styles";
import {
  categoryName,
  defaultSelections,
  stockLabel,
  tzs,
  variantLabel,
  variantPrice,
  variantStock,
  type StoreCartSelection,
  type StoreProduct,
} from "@/data/store";
import { StoreLayout } from "@/components/store/StoreLayout";
import { ProductCard } from "@/components/store/ProductCard";
import { DemoNotice } from "@/components/store/DemoNotice";
import { QrPanel } from "@/components/site/QrPanel";
import { storeProductPath, storeProductUrl } from "@/lib/site-url";
import { imageSources } from "@/lib/images";
import { BagIcon } from "@/components/site/BagIcon";

const PHOTOGRAPHY_CATEGORIES = new Set(["tshirts", "mugs", "bottles", "gifts"]);

export function StoreProductPage({ slug }: { slug: string }) {
  const { navigate } = useRouter();
  const { add } = useStoreCartActions();
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [related, setRelated] = useState<StoreProduct[]>([]);
  const [design, setDesign] = useState<{ name: string; subject: string; collection: string } | null>(null);
  const [catalogue, setCatalogue] = useState<"live" | "demo">("demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const [selections, setSelections] = useState<StoreCartSelection>({});
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  usePageMeta({
    title: product ? `${product.name} — Safari Store — James Mbise` : "Product — Safari Store — James Mbise",
    description: product
      ? `${product.summary} ${product.demo ? "Preview product — demo catalogue." : ""}`.trim()
      : "Safari Store product by James Mbise.",
    path: storeProductPath(product?.slug ?? slug),
    image: product?.image ?? null,
    jsonLd: product
      ? productJsonLd({
          name: product.name,
          slug: product.slug,
          description: product.description,
          image: product.image,
          sku: product.sku,
          price: variantPrice(product, defaultSelections(product)),
          stock: variantStock(product, defaultSelections(product)),
          category: categoryName(product.category),
        })
      : null,
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setProduct(null);
    setActiveImage(0);
    setQty(1);
    getProduct(slug, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setProduct(data.product);
        setRelated(data.related);
        setDesign(data.design);
        setCatalogue(data.product.demo ? "demo" : "live");
        setSelections(defaultSelections(data.product));
        // Reached through a retired slug: adopt the live address in place so
        // the bar, the share target and the canonical tag all agree.
        if (data.redirectedFrom) {
          window.history.replaceState(
            null,
            "",
            `${storeProductPath(data.product.slug)}${window.location.search}`,
          );
        }
        setLoading(false);
      })
      .catch((cause: Error) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof ApiError ? cause : new ApiError(cause.message, "request_failed"));
        setLoading(false);
      });
    return () => controller.abort();
  }, [slug, retry]);

  const price = useMemo(
    () => (product ? variantPrice(product, selections) : 0),
    [product, selections],
  );
  const stock = product ? variantStock(product, selections) : 0;
  const maxQty = Math.min(Math.max(1, stock), MAX_STORE_QTY);
  const label = product ? stockLabel(product, selections) : { text: "", tone: "sold" as const };
  const soldOut = stock <= 0;
  const photos = product ? [product.image, ...product.gallery.filter((image) => image !== product.image)] : [];
  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}${storeProductPath(product?.slug ?? slug)}`
    : "";

  function choose(groupId: string, optionId: string) {
    setSelections((current) => ({ ...current, [groupId]: optionId }));
    setQty(1);
  }

  function addToBag(goToCart: boolean) {
    if (!product || soldOut) return;
    add(product, selections, qty);
    toast(goToCart ? "Taking you to the bag" : "Added to the store bag", {
      description: `${product.name}${product.variants.length ? ` — ${variantLabel(product, selections)}` : ""} · ×${qty}`,
    });
    if (goToCart) navigate("/safari-store/cart");
  }

  async function share() {
    const payload = { title: product?.name ?? "Safari Store", text: product?.summary ?? "", url: shareUrl };
    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast("Link copied", { description: "Paste it wherever you like." });
    } catch {
      toast("Could not share", { description: shareUrl });
    }
  }

  const notFound = !loading && !product && (!error || error.status === 404 || error.code === "not_found");

  if (loading) {
    return (
      <StoreLayout>
        <div className="product-surface">
          <div className={`${shell} grid gap-10 py-12 lg:grid-cols-2 lg:py-16`} aria-busy>
            <div className="border border-border bg-sand/45 p-2.5 sm:p-4">
              <div className="aspect-[4/5] w-full animate-pulse bg-secondary" />
            </div>
            <div className="space-y-4 pt-4">
              <div className="h-3 w-24 animate-pulse bg-secondary" />
              <div className="h-10 w-3/4 animate-pulse bg-secondary" />
              <div className="h-5 w-32 animate-pulse bg-secondary" />
              <div className="h-24 w-full animate-pulse bg-secondary" />
              <div className="h-12 w-56 animate-pulse bg-secondary" />
            </div>
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (error || !product) {
    return (
      <StoreLayout>
        <div className="product-surface">
          <main className={`${shell} flex min-h-[50vh] flex-col items-start justify-center py-20`}>
          <p className="label-caps text-muted-foreground">Safari Store</p>
          <h1 className="font-display type-page mt-3">
            {notFound ? "This piece is not here." : "The store is taking a moment."}
          </h1>
          <p className="mt-4 max-w-md text-base text-muted-foreground">
            {notFound
              ? "That product may have been removed or renamed."
              : error?.message || "We could not load this product just now. Please try again."}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {!notFound && (
              <button
                type="button"
                onClick={() => setRetry((value) => value + 1)}
                className="label-caps inline-flex h-12 items-center border border-forest bg-forest px-6 text-ivory hover:border-forest-hover hover:bg-forest-hover"
              >
                Try again
              </button>
            )}
            <Link
              to="/safari-store/collections"
              className="label-caps inline-flex h-12 items-center border border-forest bg-forest px-6 text-ivory hover:border-forest-hover hover:bg-forest-hover"
            >
              Back to collections
            </Link>
            <Link
              to="/safari-store/search"
              className="label-caps inline-flex h-12 items-center border border-charcoal/30 px-6 hover:border-forest hover:text-forest"
            >
              Search the store
            </Link>
          </div>
        </main>
        </div>
      </StoreLayout>
    );
  }

  const isPhotography = PHOTOGRAPHY_CATEGORIES.has(product.category);
  const discountPercent =
    product.compareAt && product.compareAt > product.price
      ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100)
      : 0;

  return (
    <StoreLayout>
      <DemoNotice catalogue={catalogue} />

      <div className="product-surface">
        <div className={`${shell} py-8 lg:py-10`}>
          <Link
            to={`/safari-store/category/${product.category}`}
            className="label-caps inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> {categoryName(product.category)}
          </Link>

          <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14 xl:gap-20">
            <div className="lg:sticky lg:top-40 lg:self-start">
              <div className="border border-border bg-sand/45 p-2.5 sm:p-4">
                <div className="overflow-hidden bg-ivory">
                  <img
                    src={photos[activeImage] ?? product.image}
                    {...imageSources(photos[activeImage] ?? product.image, "(max-width: 1023px) 100vw, 55vw")}
                    alt={
                      product.gallery.length
                        ? `${product.name} — view ${activeImage + 1}${product.demo ? " (design preview)" : ""}`
                        : `${product.name}${product.demo ? " — design preview" : ""}`
                    }
                    width={1200}
                    height={1500}
                    decoding="async"
                    fetchPriority="high"
                    className="aspect-[4/5] w-full object-cover"
                  />
                </div>
              </div>
              {photos.length > 1 && (
                <div className="mt-3 grid grid-cols-5 gap-2.5">
                  {photos.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(index)}
                      aria-label={`Show image ${index + 1}`}
                      aria-current={index === activeImage}
                      className={`overflow-hidden border bg-ivory ${
                        index === activeImage
                          ? "border-champagne"
                          : "border-transparent opacity-65 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={image}
                        {...imageSources(image, "96px")}
                        alt=""
                        width={96}
                        height={96}
                        loading="lazy"
                        decoding="async"
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <p className="label-caps text-muted-foreground">{categoryName(product.category)}</p>
                {product.demo && (
                  <span className="border border-champagne/60 px-2 py-0.5 label-caps text-store-gold">Demo product</span>
                )}
              </div>
              <h1 className="font-display type-page mt-3 text-balance">{product.name}</h1>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-foreground/75">{product.summary}</p>

              <div className="mt-7 border-y border-border py-5">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className="font-display text-3xl leading-none tabular-nums">{tzs(price)}</p>
                  {product.compareAt && product.compareAt > price && (
                    <>
                      <p className="text-sm text-muted-foreground line-through tabular-nums">{tzs(product.compareAt)}</p>
                      <p className="label-caps text-store-gold">{discountPercent}% set saving</p>
                    </>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Prices in Tanzanian shillings. Shipping is calculated at checkout.
                </p>
                <p
                  className={`mt-4 flex items-center gap-2.5 text-sm ${
                    label.tone === "low"
                      ? "text-store-gold"
                      : label.tone === "sold"
                        ? "text-charcoal"
                        : "text-foreground/75"
                  }`}
                >
                  <span
                    className={`inline-block size-2 rounded-full ${
                      label.tone === "sold" ? "bg-destructive" : label.tone === "low" ? "bg-store-gold" : "bg-forest"
                    }`}
                  />
                  {label.text}
                  {product.demo && " · demo catalogue"}
                </p>
              </div>

              {product.variants.map((group) => (
                <fieldset key={group.id} className="mt-6">
                  <legend className="label-caps text-muted-foreground">
                    {group.label}
                    {selections[group.id] && (
                      <span className="ml-2 normal-case tracking-normal text-foreground">
                        {group.options.find((option) => option.id === selections[group.id])?.label}
                      </span>
                    )}
                  </legend>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {group.options.map((option) => {
                      const chosen = selections[group.id] === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => choose(group.id, option.id)}
                          disabled={option.stock <= 0}
                          aria-pressed={chosen}
                          className={`label-caps min-w-14 border px-3.5 py-2 transition-colors ${
                            chosen
                              ? "border-forest bg-forest text-ivory"
                              : "border-foreground/25 hover:border-foreground"
                          } disabled:pointer-events-none disabled:opacity-35 disabled:line-through`}
                        >
                          {option.label}
                          {option.priceDelta > 0 && (
                            <span className="ml-1.5 font-normal normal-case tracking-normal">
                              +{tzs(option.priceDelta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

              <div className="mt-7 space-y-3">
                <div className="flex items-stretch gap-3">
                  <div className="flex h-12 shrink-0 items-center border border-border">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQty((value) => Math.max(1, value - 1))}
                      disabled={soldOut || qty <= 1}
                      className="grid h-full w-11 place-items-center transition-colors hover:bg-charcoal/5 disabled:opacity-30"
                    >
                      <Minus className="size-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={maxQty}
                      value={qty}
                      onChange={(event) => {
                        const next = Math.trunc(Number(event.target.value));
                        setQty(Number.isFinite(next) ? Math.min(Math.max(1, next), maxQty) : 1);
                      }}
                      aria-label="Quantity"
                      className="h-full w-12 border-x border-border bg-transparent text-center text-sm tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQty((value) => Math.min(maxQty, value + 1))}
                      disabled={soldOut || qty >= maxQty}
                      className="grid h-full w-11 place-items-center transition-colors hover:bg-charcoal/5 disabled:opacity-30"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToBag(false)}
                    disabled={soldOut}
                    className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 border border-forest bg-forest px-4 label-caps text-ivory transition-colors hover:border-forest-hover hover:bg-forest-hover disabled:pointer-events-none disabled:opacity-40 sm:px-6"
                  >
                    <BagIcon className="size-[18px]" />
                    {soldOut ? "Sold out" : "Add to cart"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => addToBag(true)}
                  disabled={soldOut}
                  className="inline-flex h-12 w-full items-center justify-center border border-charcoal/30 px-6 label-caps text-charcoal transition-colors hover:border-forest hover:text-forest disabled:pointer-events-none disabled:opacity-40"
                >
                  Buy now
                </button>
              </div>
              <button
                type="button"
                onClick={share}
                className="label-caps mt-4 inline-flex items-center gap-2 text-muted-foreground hover:text-foreground"
              >
                <Share2 className="size-3.5" /> Share this piece
              </button>

              <QrPanel
                url={storeProductUrl(product.slug)}
                title={product.name}
                heading="Scan for product details"
                instruction="Scan for product details — sizes, stock and checkout open directly on this page."
                className="mt-7"
              />

              {isPhotography && (
                <div className="mt-6 border border-champagne/45 bg-sand/60 px-4 py-4">
                  <p className="flex items-start gap-2.5 text-sm leading-relaxed">
                    <Check className="mt-0.5 size-4 shrink-0 text-store-gold" strokeWidth={2} />
                    <span>
                      The design features original wildlife photography by James Mbise
                      {design ? ` — “${design.name}”${design.subject ? `, ${design.subject}` : ""}` : ""}.
                      {product.demo && " This is a preview listing; the printed piece is produced only after stock is configured."}
                    </span>
                  </p>
                </div>
              )}

              <div className="mt-7 divide-y divide-border border-y border-border">
                <details className="group" open>
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 label-caps">
                    Description <Plus className="size-4 transition-transform group-open:rotate-45" />
                  </summary>
                  <div className="space-y-3 pb-5 text-sm leading-relaxed text-foreground/75">
                    {product.description.split("\n").filter(Boolean).map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                </details>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 label-caps">
                    Details &amp; specifications <Plus className="size-4 transition-transform group-open:rotate-45" />
                  </summary>
                  <dl className="grid gap-2 pb-5 text-sm sm:grid-cols-2">
                    <div className="flex justify-between gap-4 border-b border-border/60 py-1.5 sm:border-0">
                      <dt className="text-muted-foreground">SKU</dt>
                      <dd className="tabular-nums">{product.sku}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-b border-border/60 py-1.5 sm:border-0">
                      <dt className="text-muted-foreground">Collection</dt>
                      <dd>{categoryName(product.category)}</dd>
                    </div>
                    {product.variants.map((group) => (
                      <div key={group.id} className="flex justify-between gap-4 border-b border-border/60 py-1.5 sm:border-0">
                        <dt className="text-muted-foreground">{group.label}</dt>
                        <dd>{group.options.map((option) => option.label).join(", ")}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-4 py-1.5">
                      <dt className="text-muted-foreground">Currency</dt>
                      <dd>TZS</dd>
                    </div>
                  </dl>
                </details>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 label-caps">
                    Shipping <Plus className="size-4 transition-transform group-open:rotate-45" />
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed text-foreground/75">
                    Delivery within Tanzania is arranged in zones, with fees shown at checkout
                    before you pay. International destinations appear only once shipping has been
                    configured for them. Estimates are estimates — the studio confirms timing on
                    every order.{" "}
                    <Link to="/safari-store/shipping-returns" className="underline underline-offset-2">
                      Full shipping details
                    </Link>
                  </p>
                </details>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 label-caps">
                    Returns <Plus className="size-4 transition-transform group-open:rotate-45" />
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed text-foreground/75">
                    Unworn clothing and unused goods can be returned within 14 days of delivery.
                    Write to the studio first so we can arrange collection or return shipping.{" "}
                    <Link to="/safari-store/shipping-returns#returns" className="underline underline-offset-2">
                      Returns policy
                    </Link>
                  </p>
                </details>
              </div>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section className="border-t border-border bg-sand/40">
            <div className={`${shell} py-14`}>
              <h2 className="font-display type-section">You may also like</h2>
              <div className="mt-8 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {related.map((entry) => (
                  <ProductCard key={entry.id} product={entry} />
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </StoreLayout>
  );
}
