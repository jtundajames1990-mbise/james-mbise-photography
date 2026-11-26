import { useCallback, useEffect, useState } from "react";
import { Download, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { requestJson, postJson } from "@/lib/api";
import { fieldClass } from "@/lib/styles";
import {
  orderStatusLabels,
  paymentMethodLabels,
  paymentStatusLabels,
  storeCategories,
  tzs,
  type StoreOrder,
  type StoreVariantGroup,
} from "@/data/store";

const PHOTOS = [
  "/photos/james-still-water.jpg",
  "/photos/james-north-ridge.jpg",
  "/photos/james-the-crossing.jpg",
  "/photos/james-atlas.jpg",
  "/photos/james-undertow.jpg",
  "/photos/james-chiaroscuro.jpg",
  "/photos/james-dunes.jpg",
  "/photos/james-ascent.jpg",
  "/photos/james-harvest.jpg",
  "/photos/james-silence.jpg",
];

const PLACEMENTS = [
  "Chest print",
  "Full front",
  "Full back",
  "Sleeve",
  "Mug wrap",
  "Bottle wrap",
  "Pocket",
  "Lining",
];

const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
const ORDER_STATUSES = [
  "pending",
  "awaiting_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

type Section = "overview" | "products" | "designs" | "orders" | "shipping" | "discounts" | "inquiries";

type Summary = {
  catalogue: "live" | "demo";
  counts: Record<string, number>;
  revenue: number;
  awaitingValue: number;
  topProducts: { slug: string; name: string; qty: number; value: number }[];
  lowStock: { slug: string; name: string; stock: number }[];
  recentOrders: StoreOrder[];
};

type AdminProduct = {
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
  available: number;
  sku: string;
  featured: boolean;
  demo: boolean;
  status: string;
  designId: string | null;
};

type Design = {
  id: string;
  name: string;
  subject: string;
  collection: string;
  photograph: string;
  placements: string[];
  status: string;
  notes: string;
};

type Zone = {
  id: string;
  name: string;
  countries: string[];
  fee: number;
  freeOver: number | null;
  estimate: string;
  active: boolean;
  sortOrder: number;
};

type Discount = {
  id: string;
  code: string;
  kind: string;
  amount: number;
  min_subtotal: number;
  max_uses: number | null;
  uses: number;
  active: boolean;
  expires_at: string | null;
};

type Inquiry = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  topic: string | null;
  message: string | null;
  created_at: string;
};

function fmtDate(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
}

function Notice({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p
      className={`mt-3 border px-3 py-2 text-sm ${
        tone === "ok" ? "border-border bg-secondary/50" : "border-destructive/40 text-destructive"
      }`}
    >
      {children}
    </p>
  );
}

const dangerButton =
  "label-caps inline-flex items-center gap-1.5 border border-border px-3 py-2 text-muted-foreground hover:border-destructive hover:text-destructive";

export function StorePanel() {
  const [section, setSection] = useState<Section>("overview");

  const sections = [
    { key: "overview" as const, label: "Overview" },
    { key: "products" as const, label: "Products" },
    { key: "designs" as const, label: "Photography designs" },
    { key: "orders" as const, label: "Store orders" },
    { key: "shipping" as const, label: "Shipping zones" },
    { key: "discounts" as const, label: "Discounts" },
    { key: "inquiries" as const, label: "Inquiries" },
  ];

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label-caps text-muted-foreground">Safari Store</p>
          <h2 className="font-display type-section mt-1">Store room</h2>
        </div>
        <a
          href="/safari-store"
          target="_blank"
          rel="noreferrer"
          className="label-caps border-b border-foreground pb-1"
        >
          Open storefront
        </a>
      </div>

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-y border-border py-3">
        {sections.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setSection(entry.key)}
            className={`label-caps border-b-2 pb-1 ${
              section === entry.key
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {section === "overview" && <StoreOverview />}
        {section === "products" && <ProductsPanel />}
        {section === "designs" && <DesignsPanel />}
        {section === "orders" && <StoreOrdersPanel />}
        {section === "shipping" && <ZonesPanel />}
        {section === "discounts" && <DiscountsPanel />}
        {section === "inquiries" && <InquiriesPanel />}
      </div>
    </section>
  );
}

function StoreOverview() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/store/summary", { cache: "no-store" });
      setSummary(data as unknown as Summary);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Summary unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className="label-caps text-muted-foreground">Loading store totals…</p>;
  if (error || !summary) {
    return (
      <>
        <Notice tone="error">{error || "Summary unavailable."}</Notice>
        <button type="button" onClick={() => void load()} className="label-caps mt-4 border border-border px-4 py-2">
          Try again
        </button>
      </>
    );
  }

  const counts = summary.counts;
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Catalogue mode:{" "}
          <span className="font-medium text-foreground">
            {summary.catalogue === "live" ? "live products" : "demo fallback"}
          </span>
        </p>
        <button type="button" onClick={() => void load()} className="label-caps inline-flex items-center gap-2 border border-border px-3 py-2">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Revenue (paid)", tzs(summary.revenue)],
          ["Awaiting payment", tzs(summary.awaitingValue)],
          ["Products", counts.products ?? 0],
          ["Active products", counts.activeProducts ?? 0],
          ["Orders", counts.orders ?? 0],
          ["Awaiting orders", counts.awaitingPayment ?? 0],
          ["Designs", counts.designs ?? 0],
          ["Inquiries", counts.inquiries ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="border border-border px-4 py-4">
            <p className="font-display text-2xl tabular-nums leading-tight">{value}</p>
            <p className="label-caps mt-1 text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div>
          <h3 className="label-caps border-b border-border pb-2">Top products (paid orders)</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {summary.topProducts.map((product) => (
              <li key={product.slug} className="flex justify-between gap-3 border-b border-border/60 pb-2">
                <span>{product.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  ×{product.qty} · {tzs(product.value)}
                </span>
              </li>
            ))}
            {summary.topProducts.length === 0 && (
              <li className="text-muted-foreground">No paid orders yet.</li>
            )}
          </ul>
        </div>
        <div>
          <h3 className="label-caps border-b border-border pb-2">Low stock (3 or fewer)</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {summary.lowStock.map((product) => (
              <li key={product.slug} className="flex justify-between gap-3 border-b border-border/60 pb-2">
                <span>{product.name}</span>
                <span className="text-muted-foreground tabular-nums">{product.stock} left</span>
              </li>
            ))}
            {summary.lowStock.length === 0 && <li className="text-muted-foreground">Nothing is running low.</li>}
          </ul>
        </div>
      </div>

      <div className="mt-8">
        <h3 className="label-caps border-b border-border pb-2">Recent store orders</h3>
        <ul className="mt-3 divide-y divide-border text-sm">
          {summary.recentOrders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span>
                <span className="font-medium">{order.number}</span>{" "}
                <span className="text-muted-foreground">· {order.customer.name}</span>
              </span>
              <span className="text-muted-foreground tabular-nums">
                {tzs(order.total)} · {orderStatusLabels[order.status] ?? order.status} ·{" "}
                {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus}
              </span>
            </li>
          ))}
          {summary.recentOrders.length === 0 && <li className="py-2 text-muted-foreground">No orders yet.</li>}
        </ul>
      </div>
    </div>
  );
}

type ProductDraft = {
  id: string | null;
  name: string;
  slug: string;
  category: string;
  summary: string;
  description: string;
  price: string;
  compareAt: string;
  sku: string;
  stock: string;
  image: string;
  gallery: string[];
  variants: StoreVariantGroup[];
  featured: boolean;
  demo: boolean;
  status: string;
  designId: string;
};

const emptyProduct: ProductDraft = {
  id: null,
  name: "",
  slug: "",
  category: "clothing",
  summary: "",
  description: "",
  price: "",
  compareAt: "",
  sku: "",
  stock: "0",
  image: PHOTOS[0],
  gallery: [PHOTOS[0]],
  variants: [],
  featured: false,
  demo: false,
  status: "draft",
  designId: "",
};

function ProductsPanel() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [galleryUrl, setGalleryUrl] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productData, designData] = await Promise.all([
        requestJson("/api/admin/store/products", { cache: "no-store" }),
        requestJson("/api/admin/store/designs", { cache: "no-store" }),
      ]);
      setProducts(Array.isArray(productData.products) ? (productData.products as AdminProduct[]) : []);
      setDesigns(Array.isArray(designData.designs) ? (designData.designs as Design[]) : []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Products could not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function edit(product: AdminProduct) {
    setDraft({
      id: product.id,
      name: product.name,
      slug: product.slug,
      category: product.category,
      summary: product.summary,
      description: product.description,
      price: String(product.price),
      compareAt: product.compareAt ? String(product.compareAt) : "",
      sku: product.sku,
      stock: String(product.stock),
      image: product.image,
      gallery: product.gallery?.length ? product.gallery : [product.image],
      variants: (product.variants ?? []).map((group) => ({
        id: group.id,
        label: group.label,
        options: group.options.map((option) => ({ ...option })),
      })),
      featured: product.featured,
      demo: product.demo,
      status: product.status,
      designId: product.designId ?? "",
    });
    setMessage("");
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        name: draft.name.trim(),
        slug: draft.slug.trim() || undefined,
        category: draft.category,
        summary: draft.summary.trim(),
        description: draft.description.trim(),
        price: Number(draft.price),
        compareAt: draft.compareAt.trim() ? Number(draft.compareAt) : null,
        sku: draft.sku.trim(),
        stock: Number(draft.stock || 0),
        image: draft.image,
        gallery: draft.gallery,
        variants: draft.variants,
        featured: draft.featured,
        demo: draft.demo,
        status: draft.status,
        designId: draft.designId || null,
      };
      if (draft.id) {
        await requestJson(`/api/admin/store/products/${draft.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/store/products", payload);
      }
      setDraft(null);
      setMessage("Product saved.");
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The product could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(product: AdminProduct) {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return;
    try {
      await requestJson(`/api/admin/store/products/${product.id}`, { method: "DELETE" });
      setMessage(`${product.name} deleted.`);
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The product could not be deleted.");
    }
  }

  async function importDemo() {
    try {
      const data = await postJson("/api/admin/store/products/import-demo", {});
      setMessage(
        Number(data.created) > 0
          ? `${data.created} demo products imported. They stay marked as demo until you edit and activate them.`
          : "Nothing imported — matching products already exist.",
      );
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Demo import failed.");
    }
  }

  function updateVariantGroup(index: number, patch: Partial<StoreVariantGroup>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            variants: current.variants.map((group, position) =>
              position === index ? { ...group, ...patch } : group,
            ),
          }
        : current,
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDraft({ ...emptyProduct })}
          className="label-caps inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2.5 text-background"
        >
          <Plus className="size-3.5" /> New product
        </button>
        <button type="button" onClick={() => void importDemo()} className="label-caps border border-border px-4 py-2.5">
          Import demo catalogue
        </button>
        <button type="button" onClick={() => void load()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Only products with status <em>active</em> and stock above zero appear for customers. Imported
        demo products are clearly marked on the storefront.
      </p>

      {message && <Notice tone={message.includes("could not") || message.includes("failed") ? "error" : "ok"}>{message}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {draft && (
        <ProductEditor
          draft={draft}
          designs={designs}
          galleryUrl={galleryUrl}
          saving={saving}
          onChange={setDraft}
          onGalleryUrl={setGalleryUrl}
          onVariantGroup={updateVariantGroup}
          onSave={() => void save()}
          onCancel={() => setDraft(null)}
        />
      )}

      {loading ? (
        <p className="label-caps mt-6 text-muted-foreground">Loading products…</p>
      ) : (
        <div className="mt-6 overflow-x-auto border border-border">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-secondary/60">
              <tr>
                {["Product", "Category", "Price", "Stock", "Status", ""].map((heading) => (
                  <th key={heading} className="label-caps px-3 py-2.5 font-normal">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products.map((product) => (
                <tr key={product.id} className="align-middle">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <img src={product.image} alt="" className="size-10 shrink-0 object-cover" />
                      <div>
                        <p className="leading-tight">{product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {product.sku}
                          {product.demo ? " · demo" : ""}
                          {product.featured ? " · featured" : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {storeCategories.find((entry) => entry.key === product.category)?.name ?? product.category}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{tzs(product.price)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{product.available}</td>
                  <td className="px-3 py-2.5">
                    <span className={`label-caps ${product.status === "active" ? "text-foreground" : "text-muted-foreground"}`}>
                      {product.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => edit(product)} aria-label={`Edit ${product.name}`} className="grid size-11 place-items-center border border-border hover:border-foreground">
                        <Pencil className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => void remove(product)} aria-label={`Delete ${product.name}`} className="grid size-11 place-items-center border border-border text-muted-foreground hover:border-destructive hover:text-destructive">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-muted-foreground">
                    No live products yet. Customers see the clearly marked demo catalogue until you
                    add or import products.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ProductEditor({
  draft,
  designs,
  galleryUrl,
  saving,
  onChange,
  onGalleryUrl,
  onVariantGroup,
  onSave,
  onCancel,
}: {
  draft: ProductDraft;
  designs: Design[];
  galleryUrl: string;
  saving: boolean;
  onChange: (draft: ProductDraft) => void;
  onGalleryUrl: (value: string) => void;
  onVariantGroup: (index: number, patch: Partial<StoreVariantGroup>) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) =>
    onChange({ ...draft, [key]: value });

  return (
    <div className="mt-6 border border-foreground bg-secondary/20 p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl">{draft.id ? "Edit product" : "New product"}</h3>
        <button type="button" onClick={onCancel} aria-label="Close editor" className="grid size-11 place-items-center border border-border">
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label-caps text-muted-foreground">Name</span>
          <input value={draft.name} onChange={(event) => set("name", event.target.value)} className={`${fieldClass} mt-1.5`} />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">URL slug (optional)</span>
          <input value={draft.slug} onChange={(event) => set("slug", event.target.value)} placeholder="auto-generated" className={`${fieldClass} mt-1.5`} />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Category</span>
          <select value={draft.category} onChange={(event) => set("category", event.target.value)} className={`${fieldClass} mt-1.5`}>
            {storeCategories.map((category) => (
              <option key={category.key} value={category.key}>{category.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">SKU</span>
          <input value={draft.sku} onChange={(event) => set("sku", event.target.value)} placeholder="JM-CL-021" className={`${fieldClass} mt-1.5`} />
        </label>
        <label className="block sm:col-span-2">
          <span className="label-caps text-muted-foreground">Summary (one line)</span>
          <input value={draft.summary} onChange={(event) => set("summary", event.target.value)} className={`${fieldClass} mt-1.5`} />
        </label>
        <label className="block sm:col-span-2">
          <span className="label-caps text-muted-foreground">Description</span>
          <textarea rows={4} value={draft.description} onChange={(event) => set("description", event.target.value)} className="mt-1.5 w-full border border-border bg-transparent px-4 py-3 text-sm focus:border-foreground focus:outline-none" />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Price (TZS)</span>
          <input inputMode="numeric" value={draft.price} onChange={(event) => set("price", event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Compare-at price (optional)</span>
          <input inputMode="numeric" value={draft.compareAt} onChange={(event) => set("compareAt", event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Base stock (no variants)</span>
          <input inputMode="numeric" value={draft.stock} onChange={(event) => set("stock", event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} />
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Status</span>
          <select value={draft.status} onChange={(event) => set("status", event.target.value)} className={`${fieldClass} mt-1.5`}>
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label-caps text-muted-foreground">Photography design (optional)</span>
          <select value={draft.designId} onChange={(event) => set("designId", event.target.value)} className={`${fieldClass} mt-1.5`}>
            <option value="">Not linked</option>
            {designs.map((design) => (
              <option key={design.id} value={design.id}>{design.name}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-5">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.featured} onChange={(event) => set("featured", event.target.checked)} className="size-4 accent-foreground" />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.demo} onChange={(event) => set("demo", event.target.checked)} className="size-4 accent-foreground" />
            Mark as demo
          </label>
        </div>
      </div>

      <div className="mt-6">
        <p className="label-caps text-muted-foreground">Photograph</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PHOTOS.map((photo) => (
            <button
              key={photo}
              type="button"
              onClick={() => set("image", photo)}
              aria-label={`Use ${photo.split("/").pop()}`}
              className={`size-12 overflow-hidden border ${draft.image === photo ? "border-foreground" : "border-border"}`}
            >
              <img src={photo} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Product photography or design preview. Uploaded mockups can also be added as an https URL below.
        </p>
      </div>

      <div className="mt-5">
        <p className="label-caps text-muted-foreground">Gallery</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {draft.gallery.map((image) => (
            <span key={image} className="relative">
              <img src={image} alt="" className="size-14 object-cover" />
              <button
                type="button"
                onClick={() => set("gallery", draft.gallery.filter((entry) => entry !== image))}
                aria-label="Remove image"
                className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-foreground text-background"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {PHOTOS.filter((photo) => !draft.gallery.includes(photo)).map((photo) => (
            <button
              key={photo}
              type="button"
              onClick={() => set("gallery", [...draft.gallery, photo])}
              aria-label={`Add ${photo.split("/").pop()} to gallery`}
              className="label-caps border border-border px-2 py-1 text-muted-foreground hover:border-foreground"
            >
              + {photo.split("/").pop()?.replace("james-", "").replace(".jpg", "")}
            </button>
          ))}
        </div>
        <div className="mt-3 flex max-w-md">
          <input
            value={galleryUrl}
            onChange={(event) => onGalleryUrl(event.target.value)}
            placeholder="https://… image URL"
            className="h-10 min-w-0 flex-1 border border-border bg-transparent px-3 text-sm focus:border-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const value = galleryUrl.trim();
              if (/^https:\/\//.test(value) && !draft.gallery.includes(value)) {
                set("gallery", [...draft.gallery, value]);
                onGalleryUrl("");
              }
            }}
            className="label-caps h-10 border border-l-0 border-border px-3 hover:bg-foreground hover:text-background"
          >
            Add
          </button>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between">
          <p className="label-caps text-muted-foreground">Variants (size, colour, design)</p>
          <button
            type="button"
            onClick={() =>
              set("variants", [
                ...draft.variants,
                {
                  id: `group-${draft.variants.length + 1}`,
                  label: "Option",
                  options: [{ id: "one", label: "One", priceDelta: 0, stock: 0 }],
                },
              ])
            }
            className="label-caps inline-flex items-center gap-1.5 border border-border px-3 py-1.5"
          >
            <Plus className="size-3" /> Add group
          </button>
        </div>
        <div className="mt-3 space-y-4">
          {draft.variants.map((group, groupIndex) => (
            <div key={groupIndex} className="border border-border bg-background p-3">
              <div className="flex items-end gap-2">
                <label className="block flex-1">
                  <span className="label-caps text-muted-foreground">Group label</span>
                  <input value={group.label} onChange={(event) => onVariantGroup(groupIndex, { label: event.target.value })} className="mt-1 h-11 w-full border border-border bg-transparent px-2 text-sm focus:border-foreground focus:outline-none" />
                </label>
                <button
                  type="button"
                  onClick={() => set("variants", draft.variants.filter((_, index) => index !== groupIndex))}
                  className="label-caps h-11 border border-border px-3 text-muted-foreground hover:border-destructive hover:text-destructive"
                >
                  Remove group
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {group.options.map((option, optionIndex) => (
                  <div key={optionIndex} className="flex flex-wrap items-end gap-2">
                    <label className="block min-w-24 flex-1">
                      <span className="label-caps text-muted-foreground">Label</span>
                      <input
                        value={option.label}
                        onChange={(event) => {
                          const label = event.target.value;
                          onVariantGroup(groupIndex, {
                            options: group.options.map((entry, position) =>
                              position === optionIndex
                                ? { ...entry, label, id: slugify(label) || entry.id }
                                : entry,
                            ),
                          });
                        }}
                        className="mt-1 h-11 w-full border border-border bg-transparent px-2 text-sm focus:border-foreground focus:outline-none"
                      />
                    </label>
                    <label className="block w-24">
                      <span className="label-caps text-muted-foreground">+TZS</span>
                      <input
                        inputMode="numeric"
                        value={String(option.priceDelta)}
                        onChange={(event) => {
                          const priceDelta = Number(event.target.value.replace(/[^0-9]/g, "") || 0);
                          onVariantGroup(groupIndex, {
                            options: group.options.map((entry, position) =>
                              position === optionIndex ? { ...entry, priceDelta } : entry,
                            ),
                          });
                        }}
                        className="mt-1 h-9 w-full border border-border bg-transparent px-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
                      />
                    </label>
                    <label className="block w-20">
                      <span className="label-caps text-muted-foreground">Stock</span>
                      <input
                        inputMode="numeric"
                        value={String(option.stock)}
                        onChange={(event) => {
                          const stock = Number(event.target.value.replace(/[^0-9]/g, "") || 0);
                          onVariantGroup(groupIndex, {
                            options: group.options.map((entry, position) =>
                              position === optionIndex ? { ...entry, stock } : entry,
                            ),
                          });
                        }}
                        className="mt-1 h-9 w-full border border-border bg-transparent px-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onVariantGroup(groupIndex, {
                          options: group.options.filter((_, position) => position !== optionIndex),
                        })
                      }
                      className="grid size-11 place-items-center border border-border text-muted-foreground hover:border-destructive hover:text-destructive"
                      aria-label="Remove option"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onVariantGroup(groupIndex, {
                      options: [...group.options, { id: `option-${group.options.length + 1}`, label: "", priceDelta: 0, stock: 0 }],
                    })
                  }
                  className="label-caps inline-flex items-center gap-1 border border-border px-2.5 py-1.5"
                >
                  <Plus className="size-3" /> Add option
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={onSave} disabled={saving} className="label-caps inline-flex items-center gap-2 border border-foreground bg-foreground px-5 py-2.5 text-background disabled:opacity-40">
          {saving ? "Saving…" : "Save product"}
        </button>
        <button type="button" onClick={onCancel} className="label-caps border border-border px-5 py-2.5">
          Cancel
        </button>
      </div>
    </div>
  );
}

type DesignDraft = {
  id: string | null;
  name: string;
  subject: string;
  collection: string;
  photograph: string;
  placements: string[];
  status: string;
  notes: string;
};

function DesignsPanel() {
  const [designs, setDesigns] = useState<Design[]>([]);
  const [draft, setDraft] = useState<DesignDraft | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/store/designs", { cache: "no-store" });
      setDesigns(Array.isArray(data.designs) ? (data.designs as Design[]) : []);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Designs could not load.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        subject: draft.subject.trim(),
        collection: draft.collection.trim(),
        photograph: draft.photograph,
        placements: draft.placements,
        status: draft.status,
        notes: draft.notes.trim(),
      };
      if (draft.id) {
        await requestJson(`/api/admin/store/designs/${draft.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/store/designs", payload);
      }
      setDraft(null);
      setMessage("Design saved.");
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The design could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(design: Design, status: string) {
    try {
      await requestJson(`/api/admin/store/designs/${design.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Status could not be changed.");
    }
  }

  async function remove(design: Design) {
    if (!window.confirm(`Delete the design “${design.name}”?`)) return;
    try {
      await requestJson(`/api/admin/store/designs/${design.id}`, { method: "DELETE" });
      setMessage("Design deleted.");
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The design could not be deleted.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            setDraft({
              id: null,
              name: "",
              subject: "",
              collection: "",
              photograph: PHOTOS[0],
              placements: ["Chest print"],
              status: "draft",
              notes: "",
            })
          }
          className="label-caps inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2.5 text-background"
        >
          <Plus className="size-3.5" /> New design
        </button>
        <button type="button" onClick={() => void load()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        A design is one original photograph plus the placements it can be printed on. Link designs to
        products in the product editor. Uploading a photograph does not create a print mockup —
        product images are managed per product.
      </p>
      {message && <Notice tone={message.includes("could not") || message.includes("failed") ? "error" : "ok"}>{message}</Notice>}

      {draft && (
        <div className="mt-6 border border-foreground bg-secondary/20 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl">{draft.id ? "Edit design" : "New design"}</h3>
            <button type="button" onClick={() => setDraft(null)} aria-label="Close" className="grid size-11 place-items-center border border-border">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label-caps text-muted-foreground">Design name</span>
              <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Animal or subject</span>
              <input value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} placeholder="Lion, elephant, landscape…" className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Collection</span>
              <input value={draft.collection} onChange={(event) => setDraft({ ...draft, collection: event.target.value })} placeholder="Serengeti Light" className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Status</span>
              <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })} className={`${fieldClass} mt-1.5`}>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <p className="label-caps text-muted-foreground">Original photograph</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PHOTOS.map((photo) => (
                  <button
                    key={photo}
                    type="button"
                    onClick={() => setDraft({ ...draft, photograph: photo })}
                    aria-label={`Use ${photo.split("/").pop()}`}
                    className={`size-14 overflow-hidden border ${draft.photograph === photo ? "border-foreground" : "border-border"}`}
                  >
                    <img src={photo} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <p className="label-caps text-muted-foreground">Print placements</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {PLACEMENTS.map((placement) => (
                  <label key={placement} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={draft.placements.includes(placement)}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          placements: event.target.checked
                            ? [...draft.placements, placement]
                            : draft.placements.filter((entry) => entry !== placement),
                        })
                      }
                      className="size-4 accent-foreground"
                    />
                    {placement}
                  </label>
                ))}
              </div>
            </div>
            <label className="block sm:col-span-2">
              <span className="label-caps text-muted-foreground">Notes (optional)</span>
              <textarea rows={2} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} className="mt-1.5 w-full border border-border bg-transparent px-4 py-3 text-sm focus:border-foreground focus:outline-none" />
            </label>
          </div>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => void save()} disabled={saving} className="label-caps border border-foreground bg-foreground px-5 py-2.5 text-background disabled:opacity-40">
              {saving ? "Saving…" : "Save design"}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="label-caps border border-border px-5 py-2.5">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {designs.map((design) => (
          <article key={design.id} className="border border-border">
            <img src={design.photograph} alt="" className="aspect-[4/3] w-full object-cover" />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg leading-tight">{design.name}</p>
                  <p className="text-xs text-muted-foreground">{design.subject} · {design.collection}</p>
                </div>
                <span className="label-caps text-muted-foreground">{design.status}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{design.placements.join(", ")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={design.status}
                  onChange={(event) => void setStatus(design, event.target.value)}
                  className="h-11 border border-border bg-transparent px-2 text-xs focus:outline-none"
                  aria-label={`Status for ${design.name}`}
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      id: design.id,
                      name: design.name,
                      subject: design.subject,
                      collection: design.collection,
                      photograph: design.photograph,
                      placements: design.placements,
                      status: design.status,
                      notes: design.notes,
                    })
                  }
                  className="label-caps border border-border px-2.5 py-1.5"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void remove(design)}
                  className={`${dangerButton} inline-flex min-h-11 min-w-11 items-center justify-center`}
                  aria-label={`Delete ${design.name}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          </article>
        ))}
        {designs.length === 0 && (
          <p className="text-sm text-muted-foreground">No designs yet. Add the first original photograph above.</p>
        )}
      </div>
    </div>
  );
}

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function exportOrders(orders: StoreOrder[]) {
  const header = ["Order", "Date", "Status", "Payment status", "Method", "Customer", "Email", "Phone", "Country", "Region", "City", "Address", "Items", "Subtotal", "Discount", "Shipping", "Total", "Currency"];
  const rows = orders.map((order) => [
    order.number,
    order.placedAt,
    order.status,
    order.paymentStatus,
    order.paymentMethod,
    order.customer.name,
    order.customer.email,
    order.customer.phone,
    order.customer.country,
    order.customer.region,
    order.customer.city,
    order.customer.address,
    order.items.map((item) => `${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} x${item.qty}`).join("; "),
    order.subtotal,
    order.discountTotal,
    order.shipping,
    order.total,
    order.currency,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `safari-store-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function StoreOrdersPanel() {
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await requestJson("/api/admin/store/orders", { cache: "no-store" });
      setOrders(Array.isArray(data.orders) ? (data.orders as StoreOrder[]) : []);
      setMessage("");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Orders could not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void load()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
        <button
          type="button"
          onClick={() => exportOrders(orders)}
          disabled={!orders.length}
          className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5 disabled:opacity-40"
        >
          <Download className="size-3.5" /> Export CSV
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Marking payment as paid allocates stock once and advances the order to processing. Cancelling
        or refunding a committed order returns stock. Payment is verified manually until a provider is
        connected.
      </p>
      {message && <Notice tone="error">{message}</Notice>}

      {loading ? (
        <p className="label-caps mt-6 text-muted-foreground">Loading orders…</p>
      ) : (
        <div className="mt-6 space-y-3">
          {orders.map((order) => (
            <StoreOrderRow key={order.id} order={order} onSaved={() => void load()} />
          ))}
          {orders.length === 0 && <p className="text-sm text-muted-foreground">No store orders yet.</p>}
        </div>
      )}
    </div>
  );
}

function StoreOrderRow({ order, onSaved }: { order: StoreOrder; onSaved: () => void }) {
  const [status, setStatus] = useState(order.status);
  const [paymentStatus, setPaymentStatus] = useState(order.paymentStatus);
  const [reference, setReference] = useState(order.paymentReference ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    try {
      await requestJson(`/api/admin/store/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, paymentStatus, paymentReference: reference }),
      });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The order could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="border border-border">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-display text-lg">{order.number}</span>
          <span className="text-sm text-muted-foreground">{order.customer.name} · {fmtDate(order.placedAt)}</span>
        </span>
        <span className="text-sm tabular-nums">
          {tzs(order.total)} · <span className="text-muted-foreground">{orderStatusLabels[order.status] ?? order.status} / {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus}</span>
        </span>
      </summary>
      <div className="border-t border-border px-4 py-4">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="label-caps text-muted-foreground">Items</p>
            <ul className="mt-2 space-y-2 text-sm">
              {order.items.map((item) => (
                <li key={`${item.slug}-${item.variantLabel}`} className="flex justify-between gap-3 border-b border-border/60 pb-2">
                  <span>
                    {item.name}
                    {item.variantLabel && <span className="block text-xs text-muted-foreground">{item.variantLabel}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">×{item.qty} · {tzs(item.price * item.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{tzs(order.subtotal)}</dd></div>
              {order.discountTotal > 0 && (
                <div className="flex justify-between"><dt className="text-muted-foreground">Discount {order.discountCode ? `(${order.discountCode})` : ""}</dt><dd className="tabular-nums">−{tzs(order.discountTotal)}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd className="tabular-nums">{tzs(order.shipping)}</dd></div>
              <div className="flex justify-between border-t border-border pt-1.5"><dt>Total</dt><dd className="tabular-nums">{tzs(order.total)}</dd></div>
            </dl>
            <div className="mt-4 text-xs leading-relaxed text-muted-foreground">
              <p>{order.customer.email} · {order.customer.phone}</p>
              <p className="mt-1">
                {order.customer.address}, {order.customer.city}
                {order.customer.region ? `, ${order.customer.region}` : ""}, {order.customer.country}
              </p>
              <p className="mt-1">{order.shippingZone}{order.shippingEstimate ? ` · ${order.shippingEstimate}` : ""}</p>
              <p className="mt-1">Method: {paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod}</p>
              {order.customer.notes && <p className="mt-1">Notes: {order.customer.notes}</p>}
              <p className="mt-1">Stock committed: {order.stockCommitted ? "yes" : "no"}</p>
            </div>
          </div>
          <div>
            <p className="label-caps text-muted-foreground">Update</p>
            <div className="mt-2 grid gap-3">
              <label className="block">
                <span className="label-caps text-muted-foreground">Order status</span>
                <select value={status} onChange={(event) => setStatus(event.target.value)} className={`${fieldClass} mt-1.5`}>
                  {ORDER_STATUSES.map((entry) => (
                    <option key={entry} value={entry}>{orderStatusLabels[entry] ?? entry}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label-caps text-muted-foreground">Payment status</span>
                <select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)} className={`${fieldClass} mt-1.5`}>
                  {["pending", "paid", "failed", "refunded"].map((entry) => (
                    <option key={entry} value={entry}>{paymentStatusLabels[entry] ?? entry}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label-caps text-muted-foreground">Payment reference</span>
                <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Transaction or receipt id" className={`${fieldClass} mt-1.5`} />
              </label>
              <button type="button" onClick={() => void save()} disabled={saving} className="label-caps border border-foreground bg-foreground px-4 py-2.5 text-background disabled:opacity-40">
                {saving ? "Saving…" : "Save order"}
              </button>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}

type ZoneDraft = {
  id: string | null;
  name: string;
  countries: string;
  fee: string;
  freeOver: string;
  estimate: string;
  sortOrder: string;
  active: boolean;
};

function ZonesPanel() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [draft, setDraft] = useState<ZoneDraft | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/store/shipping-zones", { cache: "no-store" });
      setZones(Array.isArray(data.zones) ? (data.zones as Zone[]) : []);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Zones could not load.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!draft) return;
    try {
      const payload = {
        name: draft.name.trim(),
        countries: draft.countries.split(",").map((entry) => entry.trim()).filter(Boolean),
        fee: Number(draft.fee || 0),
        freeOver: draft.freeOver.trim() ? Number(draft.freeOver) : null,
        estimate: draft.estimate.trim(),
        sortOrder: Number(draft.sortOrder || 10),
        active: draft.active,
      };
      if (draft.id) {
        await requestJson(`/api/admin/store/shipping-zones/${draft.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await postJson("/api/admin/store/shipping-zones", payload);
      }
      setDraft(null);
      setMessage("Shipping zone saved.");
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The zone could not be saved.");
    }
  }

  async function remove(zone: Zone) {
    if (!window.confirm(`Delete the shipping zone “${zone.name}”?`)) return;
    try {
      await requestJson(`/api/admin/store/shipping-zones/${zone.id}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The zone could not be deleted.");
    }
  }

  async function importDefaults() {
    try {
      const data = await postJson("/api/admin/store/shipping-zones/import-defaults", {});
      setMessage(
        Number(data.created) > 0
          ? `${data.created} zones imported. Adjust fees and estimates before taking live orders.`
          : "Zones already exist — defaults were not imported.",
      );
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Defaults could not be imported.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() =>
            setDraft({ id: null, name: "", countries: "Tanzania", fee: "5000", freeOver: "", estimate: "", sortOrder: "10", active: true })
          }
          className="label-caps inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2.5 text-background"
        >
          <Plus className="size-3.5" /> New zone
        </button>
        <button type="button" onClick={() => void importDefaults()} className="label-caps border border-border px-4 py-2.5">
          Import default zones
        </button>
        <button type="button" onClick={() => void load()} className="label-caps inline-flex items-center gap-2 border border-border px-4 py-2.5">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Customers can only check out to countries listed in an active zone. Estimates are displayed
        as estimates. Defaults were written for Tanzania first — review the fees before going live.
      </p>
      {message && <Notice tone={message.includes("could not") ? "error" : "ok"}>{message}</Notice>}

      {draft && (
        <div className="mt-6 border border-foreground bg-secondary/20 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl">{draft.id ? "Edit zone" : "New zone"}</h3>
            <button type="button" onClick={() => setDraft(null)} aria-label="Close" className="grid size-11 place-items-center border border-border">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label-caps text-muted-foreground">Zone name</span>
              <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label-caps text-muted-foreground">Countries (comma separated)</span>
              <input value={draft.countries} onChange={(event) => setDraft({ ...draft, countries: event.target.value })} className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Fee (TZS)</span>
              <input inputMode="numeric" value={draft.fee} onChange={(event) => setDraft({ ...draft, fee: event.target.value.replace(/[^0-9]/g, "") })} className={`${fieldClass} mt-1.5 tabular-nums`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Free over (TZS, optional)</span>
              <input inputMode="numeric" value={draft.freeOver} onChange={(event) => setDraft({ ...draft, freeOver: event.target.value.replace(/[^0-9]/g, "") })} className={`${fieldClass} mt-1.5 tabular-nums`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Delivery estimate</span>
              <input value={draft.estimate} onChange={(event) => setDraft({ ...draft, estimate: event.target.value })} placeholder="e.g. 1–2 working days (estimated)" className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block">
              <span className="label-caps text-muted-foreground">Sort order</span>
              <input inputMode="numeric" value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value.replace(/[^0-9]/g, "") })} className={`${fieldClass} mt-1.5 tabular-nums`} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} className="size-4 accent-foreground" />
              Active (visible at checkout)
            </label>
          </div>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => void save()} className="label-caps border border-foreground bg-foreground px-5 py-2.5 text-background">
              Save zone
            </button>
            <button type="button" onClick={() => setDraft(null)} className="label-caps border border-border px-5 py-2.5">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 overflow-x-auto border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-secondary/60">
            <tr>
              {["Zone", "Countries", "Fee", "Free over", "Estimate", ""].map((heading) => (
                <th key={heading} className="label-caps px-3 py-2.5 font-normal">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {zones.map((zone) => (
              <tr key={zone.id}>
                <td className="px-3 py-2.5">
                  {zone.name}
                  {!zone.active && <span className="ml-2 label-caps text-muted-foreground">inactive</span>}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{zone.countries.join(", ")}</td>
                <td className="px-3 py-2.5 tabular-nums">{tzs(zone.fee)}</td>
                <td className="px-3 py-2.5 tabular-nums">{zone.freeOver !== null ? tzs(zone.freeOver) : "—"}</td>
                <td className="px-3 py-2.5 text-muted-foreground">{zone.estimate}</td>
                <td className="px-3 py-2.5">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          id: zone.id.startsWith("default:") ? null : zone.id,
                          name: zone.name,
                          countries: zone.countries.join(", "),
                          fee: String(zone.fee),
                          freeOver: zone.freeOver !== null ? String(zone.freeOver) : "",
                          estimate: zone.estimate,
                          sortOrder: String(zone.sortOrder ?? 10),
                          active: zone.active !== false,
                        })
                      }
                      className="grid size-11 place-items-center border border-border hover:border-foreground"
                      aria-label={`Edit ${zone.name}`}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(zone)}
                      disabled={zone.id.startsWith("default:")}
                      className="grid size-11 place-items-center border border-border text-muted-foreground hover:border-destructive hover:text-destructive disabled:opacity-30"
                      aria-label={`Delete ${zone.name}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {zones.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-muted-foreground">
                  No zones configured — checkout falls back to the built-in default zones until one is
                  saved here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DiscountsPanel() {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("percent");
  const [amount, setAmount] = useState("10");
  const [minSubtotal, setMinSubtotal] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await requestJson("/api/admin/store/discounts", { cache: "no-store" });
      setDiscounts(Array.isArray(data.discounts) ? (data.discounts as Discount[]) : []);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Discounts could not load.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      await postJson("/api/admin/store/discounts", {
        code: code.trim().toUpperCase(),
        kind,
        amount: Number(amount || 0),
        minSubtotal: Number(minSubtotal || 0),
        maxUses: maxUses.trim() ? Number(maxUses) : null,
        expiresAt: expiresAt || null,
        active: true,
      });
      setCode("");
      setMessage("Discount created.");
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The discount could not be created.");
    }
  }

  async function toggle(discount: Discount) {
    try {
      await requestJson(`/api/admin/store/discounts/${discount.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !discount.active }),
      });
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The discount could not be updated.");
    }
  }

  async function remove(discount: Discount) {
    if (!window.confirm(`Delete discount ${discount.code}?`)) return;
    try {
      await requestJson(`/api/admin/store/discounts/${discount.id}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The discount could not be deleted.");
    }
  }

  return (
    <div>
      <form onSubmit={create} className="border border-border p-5">
        <h3 className="font-display text-xl">New discount code</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="label-caps text-muted-foreground">Code</span>
            <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="WELCOME10" className={`${fieldClass} mt-1.5`} required />
          </label>
          <label className="block">
            <span className="label-caps text-muted-foreground">Type</span>
            <select value={kind} onChange={(event) => setKind(event.target.value)} className={`${fieldClass} mt-1.5`}>
              <option value="percent">Percent off</option>
              <option value="fixed">Fixed TZS off</option>
            </select>
          </label>
          <label className="block">
            <span className="label-caps text-muted-foreground">{kind === "percent" ? "Percent (1–90)" : "Amount (TZS)"}</span>
            <input inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} required />
          </label>
          <label className="block">
            <span className="label-caps text-muted-foreground">Minimum subtotal (TZS)</span>
            <input inputMode="numeric" value={minSubtotal} onChange={(event) => setMinSubtotal(event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} />
          </label>
          <label className="block">
            <span className="label-caps text-muted-foreground">Max uses (optional)</span>
            <input inputMode="numeric" value={maxUses} onChange={(event) => setMaxUses(event.target.value.replace(/[^0-9]/g, ""))} className={`${fieldClass} mt-1.5 tabular-nums`} />
          </label>
          <label className="block">
            <span className="label-caps text-muted-foreground">Expires (optional)</span>
            <input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className={`${fieldClass} mt-1.5`} />
          </label>
        </div>
        <button type="submit" className="label-caps mt-4 border border-foreground bg-foreground px-5 py-2.5 text-background">
          Create discount
        </button>
      </form>

      {message && <Notice tone={message.includes("could not") ? "error" : "ok"}>{message}</Notice>}

      <div className="mt-6 overflow-x-auto border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-secondary/60">
            <tr>
              {["Code", "Discount", "Minimum", "Uses", "Expires", "Status", ""].map((heading) => (
                <th key={heading} className="label-caps px-3 py-2.5 font-normal">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {discounts.map((discount) => (
              <tr key={discount.id}>
                <td className="px-3 py-2.5 font-medium">{discount.code}</td>
                <td className="px-3 py-2.5 tabular-nums">
                  {discount.kind === "percent" ? `${discount.amount}%` : tzs(discount.amount)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">{tzs(discount.min_subtotal)}</td>
                <td className="px-3 py-2.5 tabular-nums">
                  {discount.uses}
                  {discount.max_uses ? ` / ${discount.max_uses}` : ""}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{discount.expires_at ?? "—"}</td>
                <td className="px-3 py-2.5">
                  <button type="button" onClick={() => void toggle(discount)} className="label-caps border-b border-foreground pb-0.5">
                    {discount.active ? "Active" : "Paused"}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button type="button" onClick={() => void remove(discount)} className={dangerButton}>
                    <Trash2 className="size-3" /> Delete
                  </button>
                </td>
              </tr>
            ))}
            {discounts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-muted-foreground">No discount codes yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InquiriesPanel() {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    requestJson("/api/admin/store/inquiries", { cache: "no-store" })
      .then((data) => {
        if (alive) setInquiries(Array.isArray(data.inquiries) ? (data.inquiries as Inquiry[]) : []);
      })
      .catch((cause: Error) => alive && setMessage(cause.message));
    return () => {
      alive = false;
    };
  }, []);

  if (message) return <Notice tone="error">{message}</Notice>;

  return (
    <div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Messages sent from the store help form and store newsletter signups (newsletter-only entries
        appear without a message).
      </p>
      <ul className="mt-4 divide-y divide-border border-y border-border">
        {inquiries.map((inquiry) => (
          <li key={inquiry.id} className="py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                {inquiry.name || inquiry.email}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {inquiry.email}
                  {inquiry.phone ? ` · ${inquiry.phone}` : ""}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {inquiry.topic ? `${inquiry.topic} · ` : ""}
                {fmtDate(inquiry.created_at)}
              </p>
            </div>
            {inquiry.message && (
              <p className="mt-1.5 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-foreground/80">
                {inquiry.message}
              </p>
            )}
          </li>
        ))}
        {inquiries.length === 0 && (
          <li className="py-6 text-sm text-muted-foreground">No store inquiries yet.</li>
        )}
      </ul>
    </div>
  );
}
