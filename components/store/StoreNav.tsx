import { useEffect, useState } from "react";
import { Search, ShoppingBag } from "lucide-react";
import { Link, useRouter } from "@/lib/router";
import { useStoreCart } from "@/lib/store-cart";
import { storeCategories } from "@/data/store";
import { shell } from "@/lib/styles";

const shortLabels: Record<string, string> = {
  clothing: "Clothing",
  gear: "Gear",
  tshirts: "T-Shirts",
  mugs: "Mugs",
  bottles: "Bottles",
  gifts: "Gifts",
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
    <div className="sticky top-16 z-30 border-b border-border bg-background/95 backdrop-blur-md lg:top-20">
      <div className={`${shell} flex h-14 items-center gap-4 lg:gap-7`}>
        <Link to="/safari-store" className="store-display shrink-0 text-lg tracking-tight">
          Safari Store
        </Link>
        <nav className="hidden items-center gap-5 lg:flex" aria-label="Store sections">
          <Link
            to="/safari-store/collections"
            className={`label-caps border-b pb-0.5 ${
              active("/safari-store/collections")
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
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
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {shortLabels[category.key]}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <form onSubmit={onSearch} className="hidden md:flex">
            <label htmlFor="store-nav-search" className="sr-only">
              Search the store
            </label>
            <div className="flex h-9 items-center border border-border focus-within:border-foreground">
              <input
                id="store-nav-search"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Search the store"
                className="h-full w-40 bg-transparent px-3 text-sm placeholder:text-muted-foreground/80 focus:outline-none xl:w-52"
              />
              <button type="submit" className="grid h-full w-9 place-items-center" aria-label="Search">
                <Search className="size-4" strokeWidth={1.5} />
              </button>
            </div>
          </form>
          <Link
            to="/safari-store/search"
            className="grid size-9 place-items-center md:hidden"
            aria-label="Search the store"
          >
            <Search className="size-4" strokeWidth={1.5} />
          </Link>
          <Link
            to="/safari-store/cart"
            className="label-caps inline-flex items-center gap-2 whitespace-nowrap"
            aria-label={`Store bag, ${count} ${count === 1 ? "item" : "items"}`}
          >
            <ShoppingBag className="size-4" strokeWidth={1.5} />
            <span className="tabular-nums">[{String(count).padStart(2, "0")}]</span>
          </Link>
        </div>
      </div>

      <div className="lg:hidden">
        <nav
          className="flex items-center gap-5 overflow-x-auto px-5 pb-3 text-nowrap sm:px-8"
          aria-label="Store categories"
        >
          <Link to="/safari-store/collections" className="label-caps text-muted-foreground">
            Collections
          </Link>
          {storeCategories.map((category) => (
            <Link
              key={category.key}
              to={`/safari-store/category/${category.key}`}
              className={`label-caps ${
                active(`/safari-store/category/${category.key}`)
                  ? "text-foreground"
                  : "text-muted-foreground"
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
