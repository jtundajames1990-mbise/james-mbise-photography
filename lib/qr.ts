export type QrLevel = "L" | "M" | "Q" | "H";

export type QrSymbol = {
  /** Modules per side, quiet zone excluded. */
  size: number;
  /** Dark modules as one SVG path over a `size × size` user-space grid. */
  path: string;
};

// A QR symbol can hold 2,953 bytes; a product URL cannot approach that, but an
// empty or caller-supplied string can, and the failure is silent without a guard.
const MAX_QR_BYTES = 1200;

type QrCreator = (text: string, options: { errorCorrectionLevel: QrLevel }) => { modules: { size: number; data: Uint8Array } };

let createSymbol: QrCreator | null = null;

async function loadQrCreator(): Promise<QrCreator> {
  if (createSymbol) return createSymbol;
  const module = await import("qrcode");
  const create = (module.create ?? module.default?.create) as unknown as QrCreator;
  if (typeof create !== "function") throw new Error("QR library did not expose create()");
  createSymbol = create;
  return create;
}

export async function buildQrSymbol(value: string, level: QrLevel = "M"): Promise<QrSymbol> {
  const text = value.trim();
  if (!text) throw new Error("Nothing to encode");
  if (new TextEncoder().encode(text).length > MAX_QR_BYTES) throw new Error("URL is too long for a QR code");

  // Level M is the balance of density and damage tolerance for a code that is
  // photographed on a phone screen; callers can raise it for print.
  const symbol = (await loadQrCreator())(text, { errorCorrectionLevel: level });
  const { size, data } = symbol.modules;

  let path = "";
  for (let row = 0; row < size; row += 1) {
    let col = 0;
    while (col < size) {
      if (data[row * size + col] !== 1) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < size && data[row * size + col] === 1) col += 1;
      // Runs merge into one subpath, which keeps the DOM at a single element
      // instead of one <rect> per module.
      path += `M${start} ${row}h${col - start}v1h-${col - start}z`;
    }
  }

  return { size, path };
}
