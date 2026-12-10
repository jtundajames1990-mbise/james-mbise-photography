import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useStoreCart } from "@/lib/store-cart";
import { storeCategories } from "@/data/store";
import { shell } from "@/lib/styles";
import { BrandMark } from "@/components/site/BrandMark";
import { BagIcon } from "@/components/site/BagIcon";

const shortLabels: Record<string, string> = {
  clothing: "Clothing",
  gear: "Gear",
  tshirts: "T-Shirts",
  mugs: "Mugs",
  bottles: "Bottles",
  gifts: "Gifts",
  batiki: "Batiki",
};

export function StoreNav() {
  const { path, search, navigate } = useRouter();
  const { count } = useStoreCart();
  const [term, setTerm] = useState("");

  useEffect(() => {
    if (path !== "/safari-store/search") return;
    setTerm(new URLSearchParams(search).get("q") ?? "");
  }, [path, search]);

  const onSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = term.trim();
    navigate(query ? `/safari-store/search?q=${encodeURIComponent(query)}` : "/safari-store/search");
  };

  const active = (to: string) => path === to || path.startsWith(`${to}/`);

  return (
    <div className="sticky top-16 z-30 border-b border-ivory/15 bg-forest/95 backdrop-blur-md lg:top-20">
      <div className={`${shell} flex h-14 items-center gap-3 lg:gap-5`}>
        <Link to="/safari-store" className="store-display inline-flex min-h-11 shrink-0 items-center gap-2 text-lg tracking-tight">
          <BrandMark className="h-6 w-auto" />
          Safari Store
        </Link>
        <nav className="hidden items-center gap-4 lg:flex xl:gap-5" aria-label="Store sections">
          <Link
            to="/safari-store/collections"
            className={`label-caps border-b pb-0.5 ${
              active("/safari-store/collections")
                ? "border-champagne text-ivory"
                : "border-transparent text-mist hover:text-ivory"
            }`}
          >
            Collections
          </Link>
          {storeCategories.map((category) => (
            <Link
              key={category.key}
              to={`/safari-store/category/${category.key}`}
              className={`label-caps border-b pb-0.5 ${
                active(`/safari-store/category/${category.key}`)
                  ? "border-champagne text-ivory"
                  : "border-transparent text-mist hover:text-ivory"
              }`}
            >
              {shortLabels[category.key]}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <form onSubmit={onSearch} className="hidden xl:flex">
            <label htmlFor="store-nav-search" className="sr-only">
              Search the store
            </label>
            <div className="flex h-11 items-center border border-ivory/25 focus-within:border-champagne">
              <input
                id="store-nav-search"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search the store"
                className="h-full w-40 bg-transparent px-3 text-sm placeholder:text-mist/70 focus:outline-none xl:w-52"
              />
              <button type="submit" className="grid h-full w-11 place-items-center" aria-label="Search">
                <Search className="size-4" strokeWidth={1.5} />
              </button>
            </div>
          </form>
          <Link
            to="/safari-store/search"
            className="grid size-11 place-items-center xl:hidden"
            aria-label="Search the store"
          >
            <Search className="size-4" strokeWidth={1.5} />
          </Link>
          <Link
            to="/safari-store/cart"
            className="label-caps inline-flex min-h-11 items-center gap-2 whitespace-nowrap"
            aria-label={`Store bag, ${count} ${count === 1 ? "item" : "items"}`}
          >
            <BagIcon className="size-[18px]" />
            <span className="tabular-nums">[{String(count).padStart(2, "0")}]</span>
          </Link>
        </div>
      </div>

      <div className="lg:hidden">
        <nav
          className="flex items-center gap-5 overflow-x-auto px-5 pb-3 text-nowrap sm:px-8"
          aria-label="Store categories"
        >
          <Link to="/safari-store/collections" className="label-caps inline-flex min-h-11 items-center text-mist">
            Collections
          </Link>
          {storeCategories.map((category) => (
            <Link
              key={category.key}
              to={`/safari-store/category/${category.key}`}
              className={`label-caps inline-flex min-h-11 items-center ${
                active(`/safari-store/category/${category.key}`)
                  ? "text-champagne"
                  : "text-mist"
              }`}
            >
              {shortLabels[category.key]}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
