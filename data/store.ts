export type StoreCategory = {
  key: string;
  name: string;
  blurb: string;
  image: string;
  banner?: string;
  story?: string;
};

export const storeCategories: StoreCategory[] = [
  {
    key: "clothing",
    name: "Safari Clothing",
    blurb: "Field shirts, cargo trousers, light jackets and hats built for long days in the bush.",
    image: "/photos/store/category-clothing.jpg",
  },
  {
    key: "gear",
    name: "Safari Gear & Accessories",
    blurb: "Packs, camera carry and small field tools chosen for dust, heat and long drives.",
    image: "/photos/store/category-gear.jpg",
  },
  {
    key: "tshirts",
    name: "Wildlife Photography T-Shirts",
    blurb: "Heavyweight cotton tees printed with original Tanzanian wildlife photographs.",
    image: "/photos/store/category-tshirts.jpg",
  },
  {
    key: "mugs",
    name: "Wildlife Mugs",
    blurb: "Stoneware mugs carrying a quiet piece of the bush to your morning.",
    image: "/photos/store/category-mugs.jpg",
  },
  {
    key: "bottles",
    name: "Safari Water Bottles",
    blurb: "Reusable insulated bottles for game drives, walks and camp mornings.",
    image: "/photos/store/category-bottles.jpg",
  },
  {
    key: "gifts",
    name: "Exclusive Collections",
    blurb: "Limited gift sets and paired editions made to travel well.",
    image: "/photos/store/category-gifts.jpg",
  },
  {
    key: "batiki",
    name: "African Batiki",
    blurb: "Batik-inspired shirts, wrap pieces and home textiles in indigo, ochre and clay.",
    image: "/photos/store/category-batiki.jpg",
    banner: "/photos/store/category-batiki-banner.jpg",
    story:
      "Pattern has always travelled in East Africa — stamped, painted and dyed onto cloth, then worn as a record of place. This collection gathers batik-inspired shirts, wrap pieces and textiles in indigo, ochre and clay, cut for everyday wear. Every listing names its process: some pieces are hand-dyed wax-resist cotton, others are machine-printed.",
  },
];

export type StoreOption = {
  id: string;
  label: string;
  priceDelta: number;
  stock: number;
};

export type StoreVariantGroup = {
  id: string;
  label: string;
  options: StoreOption[];
};

export type StoreProduct = {
  id: string;
  slug: string;
  name: string;
  category: string;
  summary: string;
  description: string;
  price: number;
  compareAt: number | null;
  image: string;
  gallery: string[];
  variants: StoreVariantGroup[];
  stock: number;
  sku: string;
  featured: boolean;
  demo: boolean;
  status: string;
  designId: string | null;
};

export type StoreCartSelection = Record<string, string>;

export type StoreZone = {
  id: string;
  name: string;
  countries: string[];
  fee: number;
  freeOver: number | null;
  estimate: string;
};

export type StoreItem = {
  slug: string;
  name: string;
  image: string;
  price: number;
  qty: number;
  selections: StoreCartSelection;
  variantLabel: string;
  demo: boolean;
};

export type StoreOrder = {
  id: string;
  number: string;
  placedAt: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentReference: string | null;
  customer: {
    name: string;
    email: string;
    phone: string;
    country: string;
    region: string;
    city: string;
    address: string;
    notes: string;
  };
  items: StoreItem[];
  subtotal: number;
  shipping: number;
  discountCode: string | null;
  discountTotal: number;
  total: number;
  currency: string;
  shippingZone: string;
  shippingEstimate: string;
  stockCommitted: boolean;
  updatedAt: string;
};

export const STORE_NAME = "Safari Store";
export const STORE_TAGLINE = "Take the Wild With You.";

export const tzs = (value: number) =>
  `TZS ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    Number.isFinite(value) ? value : 0,
  )}`;

export const categoryName = (key: string) =>
  storeCategories.find((category) => category.key === key)?.name ?? key;

export function variantStock(product: StoreProduct, selections: StoreCartSelection) {
  if (product.variants.length === 0) return product.stock;
  let stock = Infinity;
  for (const group of product.variants) {
    const option = group.options.find((entry) => entry.id === selections[group.id]);
    if (!option) return 0;
    stock = Math.min(stock, option.stock);
  }
  return Number.isFinite(stock) ? stock : 0;
}

export function variantPrice(product: StoreProduct, selections: StoreCartSelection) {
  let price = product.price;
  for (const group of product.variants) {
    const option = group.options.find((entry) => entry.id === selections[group.id]);
    if (option) price += option.priceDelta;
  }
  return price;
}

export function variantLabel(product: StoreProduct, selections: StoreCartSelection) {
  return product.variants
    .map((group) => group.options.find((entry) => entry.id === selections[group.id])?.label)
    .filter(Boolean)
    .join(" · ");
}

export function defaultSelections(product: StoreProduct): StoreCartSelection {
  const selections: StoreCartSelection = {};
  for (const group of product.variants) {
    const first = group.options.find((option) => option.stock > 0) ?? group.options[0];
    if (first) selections[group.id] = first.id;
  }
  return selections;
}

export function stockLabel(product: StoreProduct, selections: StoreCartSelection) {
  const stock = variantStock(product, selections);
  if (stock <= 0) return { text: "Sold out", tone: "sold" as const };
  if (stock <= 3) return { text: `Only ${stock} left`, tone: "low" as const };
  return { text: "In stock", tone: "ok" as const };
}

export const orderStatusLabels: Record<string, string> = {
  pending: "Pending",
  awaiting_payment: "Awaiting payment",
  paid: "Paid",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const paymentStatusLabels: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

export const paymentMethodLabels: Record<string, string> = {
  mpesa: "M-Pesa (Tanzania)",
  tigopesa: "Mixx by Yas (Tigo Pesa)",
  airtel: "Airtel Money",
  card: "Card",
  bank: "Bank transfer",
};

export const PAYMENT_METHODS = ["mpesa", "tigopesa", "airtel", "card", "bank"] as const;
