// Canonical public origin, shared by QR codes, share links and the sitemap build.
// QR codes must outlive the machine that rendered them, so they are encoded from
// this configured origin rather than whatever host happens to serve the page.

export const PRODUCTION_ORIGIN = "https://james-photography-8twh6hazued.qoder.website";

// Loopback, private ranges and conventional development TLDs. Anything else is
// treated as a real deployment host so a future custom domain works unchanged.
const NON_PUBLIC_HOST =
  /^(localhost$|.*\.localhost$|127\.|0\.0\.0\.0$|\[?::1\]?$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|.*\.(test|local|invalid)$)/i;

function envOverride(): string | undefined {
  const env = import.meta.env as Record<string, string | undefined> | undefined;
  return env?.VITE_SITE_URL;
}

function normalize(origin: string) {
  return origin.trim().replace(/\/+$/, "");
}

function validAbsolute(origin: string) {
  try {
    const url = new URL(origin);
    return (url.protocol === "https:" || url.protocol === "http:") && !NON_PUBLIC_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export function isPublicOrigin(origin: string) {
  return validAbsolute(normalize(origin));
}

export function siteOrigin(): string {
  const configured = envOverride();
  if (configured && validAbsolute(configured)) return normalize(configured);
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && !NON_PUBLIC_HOST.test(host)) {
      // Scanned codes must survive a link opened from a messaging app, which
      // rejects plain-http targets; every deployment host serves https.
      return `https://${window.location.host}`;
    }
  }
  return PRODUCTION_ORIGIN;
}

export function isDevelopmentOrigin() {
  return typeof window !== "undefined" && NON_PUBLIC_HOST.test(window.location.hostname);
}

export const photoPath = (slug: string) => `/shop/${slug}`;
export const storeProductPath = (slug: string) => `/safari-store/product/${slug}`;

export const photoUrl = (slug: string) => `${siteOrigin()}${photoPath(slug)}`;
export const storeProductUrl = (slug: string) => `${siteOrigin()}${storeProductPath(slug)}`;
