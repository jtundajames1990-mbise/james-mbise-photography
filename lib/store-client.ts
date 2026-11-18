import { requestJson, postJson } from "@/lib/api";
import type { StoreOrder, StoreProduct, StoreZone } from "@/data/store";

export type ProductQuery = {
  q?: string;
  category?: string;
  sort?: string;
  min?: string;
  max?: string;
  page?: number;
  limit?: number;
};

export type ProductList = {
  products: StoreProduct[];
  total: number;
  page: number;
  pages: number;
  catalogue: "live" | "demo";
  categories: { key: string; name: string; blurb: string; image: string; count: number }[];
};

export async function listProducts(query: ProductQuery = {}): Promise<ProductList> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  const data = await requestJson(`/api/store/products?${params.toString()}`);
  return {
    products: Array.isArray(data.products) ? (data.products as StoreProduct[]) : [],
    total: Number(data.total ?? 0),
    page: Number(data.page ?? 1),
    pages: Number(data.pages ?? 1),
    catalogue: data.catalogue === "live" ? "live" : "demo",
    categories: Array.isArray(data.categories)
      ? (data.categories as ProductList["categories"])
      : [],
  };
}

export async function getProduct(slug: string) {
  const data = await requestJson(`/api/store/products/${encodeURIComponent(slug)}`);
  return {
    product: data.product as StoreProduct,
    related: Array.isArray(data.related) ? (data.related as StoreProduct[]) : [],
    design: (data.design ?? null) as { name: string; subject: string; collection: string } | null,
  };
}

export async function getShipping() {
  const data = await requestJson("/api/store/shipping");
  return {
    zones: Array.isArray(data.zones) ? (data.zones as StoreZone[]) : [],
    countries: Array.isArray(data.countries) ? (data.countries as string[]) : [],
  };
}

export async function validateDiscount(code: string, subtotal: number) {
  const data = await postJson("/api/store/discounts/validate", { code, subtotal });
  return {
    code: String(data.code ?? ""),
    kind: String(data.kind ?? ""),
    amount: Number(data.amount ?? 0),
    discount: Number(data.discount ?? 0),
  };
}

export type PlaceOrderPayload = {
  key: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  address: string;
  notes: string;
  shippingZoneId: string;
  paymentMethod: string;
  discountCode?: string;
  newsletter?: boolean;
  items: { slug: string; selections: Record<string, string>; qty: number }[];
};

export async function placeStoreOrder(payload: PlaceOrderPayload) {
  const data = await postJson("/api/store/orders", payload);
  return {
    order: data.order as StoreOrder,
    testMode: data.testMode === true,
    paymentNote: String(data.paymentNote ?? ""),
  };
}

export async function lookupStoreOrder(number: string, email: string) {
  const data = await postJson("/api/store/orders/lookup", { number, email });
  return data.order as StoreOrder;
}

export async function subscribeToStore(email: string, name: string, consent: boolean) {
  return postJson("/api/store/newsletter", { email, name, consent });
}

export async function sendStoreInquiry(payload: {
  name: string;
  email: string;
  phone?: string;
  topic: string;
  message: string;
  consent: boolean;
}) {
  return postJson("/api/store/inquiries", payload);
}
