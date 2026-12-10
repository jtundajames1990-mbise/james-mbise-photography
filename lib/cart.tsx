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
  getWork,
  lineKey,
  shippingFor,
  unitPrice,
  type FrameKey,
  type SizeKey,
} from "@/data/works";

export type CartLine = {
  key: string;
  workId: string;
  size: SizeKey;
  frame: FrameKey;
  qty: number;
};

type CartContextValue = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  shipping: number;
  total: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (workId: string, size: SizeKey, frame: FrameKey, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  lineTotal: (line: CartLine) => number;
};

const STORAGE_KEY = "james-print-room-cart-v1";

const CartContext = createContext<CartContextValue | null>(null);

function readCart(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is CartLine => {
      if (!line || typeof line !== "object") return false;
      const candidate = line as Partial<CartLine>;
      return (
        typeof candidate.workId === "string" &&
        !!getWork(candidate.workId) &&
        (candidate.size === "S" || candidate.size === "M" || candidate.size === "L") &&
        (candidate.frame === "none" ||
          candidate.frame === "black" ||
          candidate.frame === "white") &&
        typeof candidate.qty === "number" &&
        candidate.qty > 0
      );
    });
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(readCart);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Storage can be unavailable in private browsing; the cart still works in-session.
    }
  }, [lines]);

  const add = useCallback(
    (workId: string, size: SizeKey, frame: FrameKey, qty = 1) => {
      const key = lineKey(workId, size, frame);
      setLines((current) => {
        const existing = current.find((line) => line.key === key);
        if (existing) {
          return current.map((line) =>
            line.key === key ? { ...line, qty: Math.min(line.qty + qty, 9) } : line,
          );
        }
        return [...current, { key, workId, size, frame, qty }];
      });
      setIsOpen(true);
    },
    [],
  );

  const setQty = useCallback((key: string, qty: number) => {
    setLines((current) =>
      qty <= 0
        ? current.filter((line) => line.key !== key)
        : current.map((line) =>
            line.key === key ? { ...line, qty: Math.min(qty, 9) } : line,
          ),
    );
  }, []);

  const remove = useCallback((key: string) => {
    setLines((current) => current.filter((line) => line.key !== key));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const lineTotal = useCallback(
    (line: CartLine) => unitPrice(line.size, line.frame) * line.qty,
    [],
  );

  const { count, subtotal, shipping, total } = useMemo(() => {
    const count = lines.reduce((sum, line) => sum + line.qty, 0);
    const subtotal = lines.reduce(
      (sum, line) => sum + unitPrice(line.size, line.frame) * line.qty,
      0,
    );
    const shipping = shippingFor(subtotal);
    return { count, subtotal, shipping, total: subtotal + shipping };
  }, [lines]);

  const value = useMemo(
    () => ({
      lines,
      count,
      subtotal,
      shipping,
      total,
      isOpen,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      add,
      setQty,
      remove,
      clear,
      lineTotal,
    }),
    [lines, count, subtotal, shipping, total, isOpen, add, setQty, remove, clear, lineTotal],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
}
