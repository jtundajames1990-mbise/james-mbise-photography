import type { QrSymbol } from "@/lib/qr";

// Mirrors the rendered mark: a four-module quiet zone on pure white, near-black
// modules. Exported files must scan exactly like the on-screen code.
const QUIET_ZONE = 4;
const DARK = "#171A18";
const LIGHT = "#FFFFFF";
const RUN = /M(\d+) (\d+)h(\d+)/g;

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function qrSvg(symbol: QrSymbol, label: string, pixelSize = 1280): string {
  const plate = symbol.size + QUIET_ZONE * 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="${-QUIET_ZONE} ${-QUIET_ZONE} ${plate} ${plate}">`,
    `<title>${escapeXml(label)}</title>`,
    `<rect x="${-QUIET_ZONE}" y="${-QUIET_ZONE}" width="${plate}" height="${plate}" fill="${LIGHT}"/>`,
    `<path d="${symbol.path}" fill="${DARK}" shape-rendering="crispEdges"/>`,
    `</svg>`,
  ].join("");
}

export async function qrPngBlob(symbol: QrSymbol, pixelSize = 1024): Promise<Blob> {
  const plate = symbol.size + QUIET_ZONE * 2;
  const unit = Math.max(1, Math.floor(pixelSize / plate));
  const edge = plate * unit;
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = LIGHT;
  context.fillRect(0, 0, edge, edge);
  context.fillStyle = DARK;
  const offset = QUIET_ZONE * unit;
  for (const [, x, y, width] of symbol.path.matchAll(RUN)) {
    context.fillRect(offset + Number(x) * unit, offset + Number(y) * unit, Number(width) * unit, unit);
  }
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not render the PNG"))),
      "image/png",
    );
  });
}

export function qrFileName(url: string, extension: "svg" | "png"): string {
  let slug = "";
  try {
    slug = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  } catch {
    slug = url;
  }
  const safe = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `james-mbise-qr-${safe || "page"}.${extension}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Prints a shop-ready A5 label for framed editions, with the same symbol the
// reader scanned. A blocked pop-up returns false so the caller can say so.
export function printQrLabel({
  url,
  title,
  caption,
  symbol,
}: {
  url: string;
  title: string;
  caption: string;
  symbol: QrSymbol;
}): boolean {
  const win = window.open("", "_blank", "width=760,height=980");
  if (!win) return false;
  const displayUrl = url.replace(/^https?:\/\//, "");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${escapeXml(title)} — QR label</title>
<style>
  @page { size: A5 portrait; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #171a18; font-family: "Iowan Old Style", Georgia, serif; }
  .sheet { text-align: center; }
  .brand { margin: 0; font: 600 8.5pt/1.5 ui-sans-serif, system-ui, sans-serif; letter-spacing: .22em; text-transform: uppercase; color: #1e4a3a; }
  svg { display: block; width: 92mm; height: 92mm; margin: 8mm auto 6mm; }
  h1 { margin: 0 0 2.5mm; font-size: 19pt; font-weight: 500; }
  .caption { margin: 0 auto 3mm; max-width: 112mm; font: 10pt/1.55 ui-sans-serif, system-ui, sans-serif; color: #44504a; }
  .url { margin: 0; font: 8.5pt/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
  .foot { margin-top: 9mm; font: 7.5pt/1.5 ui-sans-serif, system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #6c716a; }
</style></head>
<body><main class="sheet">
  <p class="brand">James Mbise · Wildlife photography · Tanzania</p>
  ${qrSvg(symbol, `${title} — QR code`, 1200)}
  <h1>${escapeXml(title)}</h1>
  <p class="caption">${escapeXml(caption)}</p>
  <p class="url">${escapeXml(displayUrl)}</p>
  <p class="foot">© James Mbise — all rights reserved</p>
</main></body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
