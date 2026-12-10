import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { useStoreCartActions } from "@/lib/store-cart";
import {
  categoryName,
  defaultSelections,
  stockLabel,
  tzs,
  variantLabel,
  type StoreProduct,
} from "@/data/store";
import { imageSources } from "@/lib/images";
import { BagIcon } from "@/components/site/BagIcon";

export function ProductCard({ product, priority = false }: { product: StoreProduct; priority?: boolean }) {
  const { add } = useStoreCartActions();
  const selections = defaultSelections(product);
  const stock = stockLabel(product, selections);
  const soldOut = stock.tone === "sold";

  const quickAdd = () => {
    add(product, selections, 1);
    toast("Added to the store bag", {
      description: `${product.name}${product.variants.length ? ` — ${variantLabel(product, selections)}` : ""}`,
    });
  };

  return (
    <article className="group flex flex-col">
      <Link
        to={`/safari-store/product/${product.slug}`}
        className="relative block overflow-hidden bg-secondary"
      >
        <img
          src={product.image}
          {...imageSources(product.image, "(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 25vw")}
          alt={`${product.name}${product.demo ? " — design preview" : ""}`}
          width={640}
          height={800}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          className="aspect-[4/5] w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]"
        />
        {product.demo && (
          <span className="absolute left-3 top-3 bg-store-paper/95 px-2 py-1 label-caps text-store-charcoal">
            Demo
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-charcoal/85 py-2 text-center label-caps text-ivory">
            Sold out
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col pt-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="label-caps text-muted-foreground">{categoryName(product.category)}</p>
            <h3 className="mt-1 font-display text-lg leading-tight">
              <Link to={`/safari-store/product/${product.slug}`} className="hover:opacity-70">
                {product.name}
              </Link>
            </h3>
          </div>
          <p className="shrink-0 text-right text-sm tabular-nums">{tzs(product.price)}</p>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {product.demo ? "Design preview · " : ""}
          {stock.text}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={quickAdd}
            disabled={soldOut}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 border border-line px-3 label-caps transition-colors hover:border-forest hover:bg-forest hover:text-ivory disabled:pointer-events-none disabled:opacity-40"
          >
            <BagIcon className="size-4" />
            {soldOut ? "Sold out" : "Add to bag"}
          </button>
          <Link
            to={`/safari-store/product/${product.slug}`}
            className="grid size-11 shrink-0 place-items-center border border-line transition-colors hover:border-champagne hover:text-champagne"
            aria-label={`View ${product.name}`}
          >
            <ArrowUpRight className="size-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </article>
  );
}
