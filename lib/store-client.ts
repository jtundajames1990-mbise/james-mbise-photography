import { ApiError, requestJson, postJson } from "@/lib/api";
import type { StoreOrder, StoreProduct, StoreZone } from "@/data/store";

export type ProductQuery = {
  q?: string;
  category?: string;
  sort?: string;
  min?: string;
  max?: string;
  page?: number;
  limit?: number;
  includeNewest?: boolean;
};

export type ProductList = {
  products: StoreProduct[];
  newest?: StoreProduct[];
  total: number;
  page: number;
  pages: number;
  catalogue: "live" | "empty";
  categories: { key: string; name: string; blurb: string; image: string; count: number }[];
};

function isStoreProduct(value: unknown): value is StoreProduct {
  if (!value || typeof value !== "object") return false;
  const product = value as Partial<StoreProduct>;
  return (
    typeof product.id === "string" &&
    typeof product.slug === "string" &&
    typeof product.name === "string" &&
    typeof product.category === "string" &&
    typeof product.summary === "string" &&
    typeof product.description === "string" &&
    typeof product.price === "number" &&
    typeof product.image === "string" &&
    Array.isArray(product.gallery) &&
    Array.isArray(product.variants) &&
    typeof product.stock === "number"
  );
}

function productsFrom(value: unknown) {
  return Array.isArray(value) ? value.filter(isStoreProduct) : [];
}

export async function listProducts(query: ProductQuery = {}, signal?: AbortSignal): Promise<ProductList> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  const data = await requestJson(`/api/store/products?${params.toString()}`, { signal });
  return {
    products: productsFrom(data.products),
    newest: Array.isArray(data.newest) ? productsFrom(data.newest) : undefined,
    total: Number(data.total ?? 0),
    page: Number(data.page ?? 1),
    pages: Number(data.pages ?? 1),
    catalogue: data.catalogue === "live" ? "live" : "empty",
    categories: Array.isArray(data.categories)
      ? (data.categories as ProductList["categories"])
      : [],
  };
}

export async function getProduct(slug: string, signal?: AbortSignal) {
  const data = await requestJson(`/api/store/products/${encodeURIComponent(slug)}`, { signal });
  if (!isStoreProduct(data.product)) {
    throw new ApiError("The store returned an unexpected product response.", "invalid_response", 200);
  }
  return {
    product: data.product,
    related: productsFrom(data.related),
    design: (data.design ?? null) as { name: string; subject: string; collection: string } | null,
    redirectedFrom: typeof data.redirectedFrom === "string" ? data.redirectedFrom : null,
  };
}

export async function getShipping(signal?: AbortSignal) {
  const data = await requestJson("/api/store/shipping", { signal });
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
