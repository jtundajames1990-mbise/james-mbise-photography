import type { StoreOrder } from "@/data/store";

const ORDER_KEY = "james-safari-store-last-order-v1";

export function saveStoreOrder(order: StoreOrder) {
  try {
    window.sessionStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    // Confirmation simply won't survive a reload.
  }
}

export function readStoreOrder(): StoreOrder | null {
  try {
    const raw = window.sessionStorage.getItem(ORDER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoreOrder;
  } catch {
    return null;
  }
}
