import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  defaultSelections,
  variantLabel,
  variantPrice,
  variantStock,
  type StoreCartSelection,
  type StoreProduct,
} from "@/data/store";

export type StoreCartLine = {
  key: string;
  slug: string;
  name: string;
  image: string;
  price: number;
  qty: number;
  selections: StoreCartSelection;
  variantLabel: string;
  demo: boolean;
};

type StoreCartActions = {
  add: (product: StoreProduct, selections: StoreCartSelection, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
};

type StoreCartValue = StoreCartActions & {
  lines: StoreCartLine[];
  count: number;
  subtotal: number;
};

const STORAGE_KEY = "james-safari-store-cart-v1";
export const MAX_STORE_QTY = 10;
const StoreCartContext = createContext<StoreCartValue | null>(null);
const StoreCartActionsContext = createContext<StoreCartActions | null>(null);

export function lineKey(slug: string, selections: StoreCartSelection) {
  const suffix = Object.keys(selections)
    .sort()
    .map((group) => `${group}-${selections[group]}`)
    .join("_");
  return suffix ? `${slug}:${suffix}` : slug;
}

function readCart(): StoreCartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is StoreCartLine => {
      if (!line || typeof line !== "object") return false;
      const candidate = line as Partial<StoreCartLine>;
      return (
        typeof candidate.slug === "string" &&
        typeof candidate.name === "string" &&
        typeof candidate.price === "number" &&
        typeof candidate.qty === "number" &&
        candidate.qty > 0 &&
        !!candidate.selections &&
        typeof candidate.selections === "object"
      );
    });
  } catch {
    return [];
  }
}

export function StoreCartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<StoreCartLine[]>(readCart);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Private browsing: the cart still works for this session.
    }
  }, [lines]);

  const add = useCallback(
    (product: StoreProduct, selections: StoreCartSelection, qty = 1) => {
      const chosen = product.variants.length ? selections : {};
      const key = lineKey(product.slug, chosen);
      const available = variantStock(product, chosen);
      if (available <= 0) return;
      setLines((current) => {
        const existing = current.find((line) => line.key === key);
        if (existing) {
          return current.map((line) =>
            line.key === key
              ? { ...line, qty: Math.min(line.qty + qty, available, MAX_STORE_QTY) }
              : line,
          );
        }
        return [
          ...current,
          {
            key,
            slug: product.slug,
            name: product.name,
            image: product.image,
            price: variantPrice(product, chosen),
            qty: Math.min(qty, available, MAX_STORE_QTY),
            selections: chosen,
            variantLabel: variantLabel(product, chosen),
            demo: product.demo,
          },
        ];
      });
    },
    [],
  );

  const setQty = useCallback((key: string, qty: number) => {
    setLines((current) =>
      qty <= 0
        ? current.filter((line) => line.key !== key)
        : current.map((line) => (line.key === key ? { ...line, qty: Math.min(qty, MAX_STORE_QTY) } : line)),
    );
  }, []);

  const remove = useCallback((key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const { count, subtotal } = useMemo(
    () => ({
      count: lines.reduce((sum, line) => sum + line.qty, 0),
      subtotal: lines.reduce((sum, line) => sum + line.price * line.qty, 0),
    }),
    [lines],
  );

  const actions = useMemo(
    () => ({ add, setQty, remove, clear }),
    [add, setQty, remove, clear],
  );
  const value = useMemo(
    () => ({ lines, count, subtotal, ...actions }),
    [lines, count, subtotal, actions],
  );

  return (
    <StoreCartActionsContext.Provider value={actions}>
      <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>
    </StoreCartActionsContext.Provider>
  );
}

export function useStoreCart() {
  const context = useContext(StoreCartContext);
  if (!context) throw new Error("useStoreCart must be used within StoreCartProvider");
  return context;
}

export function useStoreCartActions() {
  const context = useContext(StoreCartActionsContext);
  if (!context) throw new Error("useStoreCartActions must be used within StoreCartProvider");
  return context;
}

export { defaultSelections };
