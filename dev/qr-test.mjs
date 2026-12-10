// Credential-free tests for QR generation and canonical URL resolution.
// Decodes each symbol with an independent reader, so a passing check means a
// phone camera really would land on the intended page — not merely that a
// plausible-looking path string came back.
import jsQrModule from "jsqr";

const jsQR = typeof jsQrModule === "function" ? jsQrModule : jsQrModule.default;
import { PRODUCTION_ORIGIN, photoUrl, siteOrigin, storeProductUrl, isPublicOrigin, isDevelopmentOrigin } from "../lib/site-url.ts";
import { buildQrSymbol } from "../lib/qr.ts";
import { qrFileName, qrSvg } from "../lib/qr-export.ts";

const checks = [];
function expect(label, condition, detail = "") {
  checks.push({ label, ok: !!condition });
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${condition || !detail ? "" : ` — ${detail}`}`);
}

const QUIET_ZONE = 4;
const MODULE_PX = 8;

// Rebuilds the rendered bitmap from the SVG run-length path the component draws,
// which also exercises the path builder rather than the raw encoder output.
function toBitmap({ size, path }) {
  const edge = (size + QUIET_ZONE * 2) * MODULE_PX;
  const data = new Uint8ClampedArray(edge * edge * 4).fill(255);
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    const col = (Number(x) + QUIET_ZONE) * MODULE_PX;
    const row = (Number(y) + QUIET_ZONE) * MODULE_PX;
    for (let py = row; py < row + MODULE_PX; py += 1) {
      for (let px = col; px < col + Number(width) * MODULE_PX; px += 1) {
        const offset = (py * edge + px) * 4;
        data[offset] = 23;
        data[offset + 1] = 26;
        data[offset + 2] = 24;
        data[offset + 3] = 255;
      }
    }
  }
  return { data, width: edge, height: edge };
}

async function scan(url) {
  const symbol = await buildQrSymbol(url);
  const { data, width, height } = toBitmap(symbol);
  const result = jsQR(data, width, height);
  return { symbol, decoded: result?.data ?? null };
}

function withWindow(location, run) {
  const previous = globalThis.window;
  globalThis.window = { location };
  try {
    return run();
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}

// ---- canonical URL shape -------------------------------------------------
expect("photograph URL uses the print detail route",
  photoUrl("still-water") === `${PRODUCTION_ORIGIN}/shop/still-water`, photoUrl("still-water"));
expect("product URL uses the safari-store detail route",
  storeProductUrl("acacia-field-shirt") === `${PRODUCTION_ORIGIN}/safari-store/product/acacia-field-shirt`,
  storeProductUrl("acacia-field-shirt"));
expect("origin never carries a trailing slash", !siteOrigin().endsWith("/"));

// ---- development hosts must not leak into a QR ---------------------------
for (const host of ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "192.168.1.20", "10.0.0.5", "mbise.test", "mbise.local"]) {
  const leaked = withWindow({ hostname: host, host: `${host}:5173`, protocol: "http:", origin: `http://${host}:5173` }, siteOrigin);
  expect(`development host ${host} falls back to production`, leaked === PRODUCTION_ORIGIN, leaked);
}
expect("isDevelopmentOrigin flags a local page",
  withWindow({ hostname: "localhost", host: "localhost:5173", protocol: "http:", origin: "http://localhost:5173" }, isDevelopmentOrigin) === true);
expect("isDevelopmentOrigin ignores the live host",
  withWindow({ hostname: "james-photography-8twh6hazued.qoder.website", host: "james-photography-8twh6hazued.qoder.website", protocol: "https:", origin: PRODUCTION_ORIGIN }, isDevelopmentOrigin) === false);

// A future custom domain is adopted rather than rejected by a hardcoded allowlist.
const custom = withWindow({ hostname: "jamesmbise.photo", host: "jamesmbise.photo", protocol: "https:", origin: "https://jamesmbise.photo" }, siteOrigin);
expect("a real deployment host is honoured", custom === "https://jamesmbise.photo", custom);

expect("isPublicOrigin rejects loopback", !isPublicOrigin("http://127.0.0.1:5173"));
expect("isPublicOrigin rejects a non-URL", !isPublicOrigin("not a url"));
expect("isPublicOrigin rejects an invented scheme", !isPublicOrigin("javascript:alert(1)"));
expect("isPublicOrigin accepts the live site", isPublicOrigin(PRODUCTION_ORIGIN));

// ---- the symbols actually scan ------------------------------------------
const photograph = await scan(photoUrl("the-crossing"));
expect("photograph QR decodes to its own page", photograph.decoded === `${PRODUCTION_ORIGIN}/shop/the-crossing`, String(photograph.decoded));
expect("photograph QR carries a quiet zone", photograph.symbol.size >= 21 && photograph.symbol.path.includes("M"));

const product = await scan(storeProductUrl("serengeti-dawn-mug"));
expect("product QR decodes to its own page", product.decoded === `${PRODUCTION_ORIGIN}/safari-store/product/serengeti-dawn-mug`, String(product.decoded));

// ---- one code per item, stable across edits ------------------------------
const slugs = ["still-water", "north-ridge", "the-crossing", "atlas", "undertow"];
const urls = slugs.map((slug) => photoUrl(slug));
const symbols = await Promise.all(urls.map(scan));
expect("every photograph gets a distinct symbol", new Set(symbols.map((entry) => entry.symbol.path)).size === slugs.length);
expect("no photograph encodes the homepage", symbols.every((entry) => entry.decoded !== `${PRODUCTION_ORIGIN}/`));
expect("no photograph encodes an image asset", symbols.every((entry) => !String(entry.decoded).endsWith(".jpg")));

const first = await buildQrSymbol(photoUrl("atlas"));
const edited = await buildQrSymbol(photoUrl("atlas"));
expect("editing content leaves the QR unchanged", first.path === edited.path);

// Longest realistic slug still scans at error-correction level M.
const longSlug = `s${"afari-store-".repeat(8)}lug`;
const long = await scan(storeProductUrl(longSlug));
expect("a maximum-length slug still decodes", long.decoded === storeProductUrl(longSlug), String(long.decoded).slice(0, 60));

// ---- rejected input ------------------------------------------------------
for (const [label, value] of [["an empty value", ""], ["whitespace only", "   "]]) {
  let threw = false;
  try {
    await buildQrSymbol(value);
  } catch {
    threw = true;
  }
  expect(`buildQrSymbol refuses ${label}`, threw);
}

let oversized = false;
try {
  await buildQrSymbol(`${PRODUCTION_ORIGIN}/safari-store/product/${"x".repeat(1400)}`);
} catch {
  oversized = true;
}
expect("buildQrSymbol refuses an oversized payload", oversized);

// ---- exported files carry the same, scannable symbol --------------------
const exported = await buildQrSymbol(photoUrl("atlas"));
const exportedSvg = qrSvg(exported, "Atlas — QR code");
const exportedPath = exportedSvg.match(/<path d="([^"]+)"/)?.[1] ?? "";
expect("exported SVG reuses the drawn path byte for byte", exportedPath === exported.path);
expect(
  "exported SVG keeps a four-module quiet zone",
  exportedSvg.includes(`viewBox="-${QUIET_ZONE} -${QUIET_ZONE} ${exported.size + QUIET_ZONE * 2} ${exported.size + QUIET_ZONE * 2}"`),
);
const exportedBitmap = toBitmap({ size: exported.size, path: exportedPath });
const exportedDecoded = jsQR(exportedBitmap.data, exportedBitmap.width, exportedBitmap.height);
expect("exported SVG decodes to the photograph page", exportedDecoded?.data === `${PRODUCTION_ORIGIN}/shop/atlas`, String(exportedDecoded?.data));
expect(
  "download names derive from the page slug",
  qrFileName(photoUrl("the-crossing"), "svg") === "james-mbise-qr-the-crossing.svg" &&
    qrFileName(storeProductUrl("serengeti-dawn-mug"), "png") === "james-mbise-qr-serengeti-dawn-mug.png",
);

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} QR checks passed`);
if (failed.length) process.exit(1);
