export type OrderItem = {
  workSlug: string;
  title: string;
  image: string;
  sizeLabel: string;
  sizeDimensions: string;
  frameLabel: string;
  qty: number;
  unitPrice: number;
};

export type Order = {
  number: string;
  placedAt: string;
  name: string;
  email: string;
  address: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  invoiceNumber?: string;
};

const ORDER_KEY = "james-print-room-last-order-v1";

export function saveOrder(order: Order) {
  try {
    window.sessionStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    // Non-persistent fallback: confirmation simply won't survive a reload.
  }
}

export function readOrder(): Order | null {
  try {
    const raw = window.sessionStorage.getItem(ORDER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Order;
  } catch {
    return null;
  }
}

export function makeOrderNumber() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  const random = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `JM-${stamp}${random}`;
}
