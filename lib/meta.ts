import { useEffect } from "react";

const BASE_TITLE = "James Mbise — Wildlife Photography, Tanzania";
const BASE_DESCRIPTION =
  "Wildlife photography from Tanzania by James Mbise. Explore the collection, collect editioned prints, rent field-tested safari cameras and lenses, and shop the Safari Store.";
const BASE_IMAGE = "/photos/james-still-water.jpg";

function absolute(value?: string | null) {
  if (!value) return `${window.location.origin}${BASE_IMAGE}`;
  if (/^https:\/\//.test(value)) return value;
  return `${window.location.origin}${value}`;
}

function setTag(selector: string, create: () => HTMLElement, attribute: string, value: string) {
  let tag = document.head.querySelector<HTMLElement>(selector);
  if (!tag) {
    tag = create();
    document.head.appendChild(tag);
  }
  tag.setAttribute(attribute, value);
}

type PageMeta = {
  title: string;
  description?: string;
  path?: string;
  image?: string | null;
  type?: "website" | "article";
  jsonLd?: Record<string, unknown> | null;
};

export function applyPageMeta(meta: PageMeta) {
  const description = meta.description || BASE_DESCRIPTION;
  const image = absolute(meta.image);
  const url = `${window.location.origin}${meta.path || window.location.pathname}`;

  document.title = meta.title;
  setTag('meta[name="description"]', () => Object.assign(document.createElement("meta"), { name: "description" }), "content", description);
  setTag('meta[property="og:type"]', () => Object.assign(document.createElement("meta"), { property: "og:type" }), "content", meta.type || "website");
  setTag('meta[property="og:title"]', () => Object.assign(document.createElement("meta"), { property: "og:title" }), "content", meta.title);
  setTag('meta[property="og:description"]', () => Object.assign(document.createElement("meta"), { property: "og:description" }), "content", description);
  setTag('meta[property="og:image"]', () => Object.assign(document.createElement("meta"), { property: "og:image" }), "content", image);
  setTag('meta[property="og:url"]', () => Object.assign(document.createElement("meta"), { property: "og:url" }), "content", url);
  setTag('meta[name="twitter:title"]', () => Object.assign(document.createElement("meta"), { name: "twitter:title" }), "content", meta.title);
  setTag('meta[name="twitter:description"]', () => Object.assign(document.createElement("meta"), { name: "twitter:description" }), "content", description);
  setTag('meta[name="twitter:image"]', () => Object.assign(document.createElement("meta"), { name: "twitter:image" }), "content", image);
  setTag('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), "href", url);

  const existing = document.getElementById("page-structured-data");
  if (meta.jsonLd) {
    const script = (existing as HTMLScriptElement | null) ?? document.createElement("script");
    script.id = "page-structured-data";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(meta.jsonLd);
    if (!existing) document.head.appendChild(script);
  } else if (existing) {
    existing.remove();
  }
}

export function resetPageMeta() {
  applyPageMeta({ title: BASE_TITLE, description: BASE_DESCRIPTION, path: "/", image: BASE_IMAGE });
}

export function usePageMeta(meta: PageMeta) {
  const key = JSON.stringify(meta);
  useEffect(() => {
    applyPageMeta(JSON.parse(key) as PageMeta);
    return () => resetPageMeta();
  }, [key]);
}

export function productJsonLd(product: {
  name: string;
  slug: string;
  description: string;
  image: string;
  sku: string;
  price: number;
  stock: number;
  category: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: [absolute(product.image)],
    sku: product.sku,
    category: product.category,
    brand: { "@type": "Brand", name: "James Mbise" },
    offers: {
      "@type": "Offer",
      priceCurrency: "TZS",
      price: product.price,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${window.location.origin}/safari-store/product/${product.slug}`,
    },
  };
}
