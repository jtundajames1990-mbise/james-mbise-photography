// Deterministic A4 invoice PDF. Built from PDF primitives (core Helvetica,
// vector rules, vector QR) so the desk can download a print-ready document
// without a server-side PDF dependency or a headless browser.

import QRCode from "qrcode";
import type { Invoice } from "./invoice";
import { formatDate } from "./invoice";
import { siteOrigin } from "./site-url";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const FOREST = [23, 61, 50] as const;
const CHARCOAL = [37, 39, 36] as const;
const CHAMPAGNE = [197, 163, 106] as const;
const IVORY = [247, 244, 236] as const;
const MUTED = [104, 106, 98] as const;

const WINDOWS_1252: Record<string, string> = {
  "—": String.fromCharCode(151),
  "–": String.fromCharCode(150),
  "’": String.fromCharCode(146),
  "‘": String.fromCharCode(145),
  "“": String.fromCharCode(147),
  "”": String.fromCharCode(148),
  "×": String.fromCharCode(215),
  "·": String.fromCharCode(183),
  "©": String.fromCharCode(169),
  "é": String.fromCharCode(233),
};

function pdfSafe(value: string): string {
  return Array.from(String(value || ""))
    .map((char) => {
      if (char === "(" || char === ")" || char === "\\") return `\\${char}`;
      const code = char.charCodeAt(0);
      if (code >= 32 && code <= 126) return char;
      return WINDOWS_1252[char] ?? "";
    })
    .join("");
}

function latin1(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) bytes[index] = value.charCodeAt(index) & 0xff;
  return bytes;
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function groupThousands(value: string): string {
  const [whole, fraction] = value.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction ? `.${fraction}` : ""}`;
}

function money(minor: number, currency: string): string {
  const value = (Number(minor) || 0) / 100;
  return `${currency} ${groupThousands(value.toFixed(2))}`;
}

function approxWidth(text: string, size: number, bold = false): number {
  return text.length * size * (bold ? 0.56 : 0.5);
}

function truncate(text: string, maxWidth: number, size: number, bold = false): string {
  const clean = pdfSafe(text);
  if (approxWidth(clean, size, bold) <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && approxWidth(`${cut}...`, size, bold) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

function wrap(text: string, maxWidth: number, size: number, maxLines = 6): string[] {
  const words = pdfSafe(text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (approxWidth(candidate, size) > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) {
        lines[maxLines - 1] = truncate(`${lines[maxLines - 1]} ${word}`, maxWidth, size);
        return lines;
      }
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

class Content {
  private ops: string[] = [];

  rect(x: number, y: number, width: number, height: number, color: readonly number[]) {
    this.ops.push(`${color[0] / 255} ${color[1] / 255} ${color[2] / 255} rg`);
    this.ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: readonly number[], width = 0.6) {
    this.ops.push(`${color[0] / 255} ${color[1] / 255} ${color[2] / 255} RG`);
    this.ops.push(`${width} w`);
    this.ops.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  text(
    value: string,
    x: number,
    y: number,
    size: number,
    options: { bold?: boolean; color?: readonly number[]; align?: "left" | "right"; spacing?: number } = {},
  ) {
    if (!value) return;
    const { bold = false, color = CHARCOAL, align = "left", spacing = 0 } = options;
    const safe = pdfSafe(value);
    const drawX = align === "right" ? x - approxWidth(safe, size, bold) : x;
    this.ops.push("BT");
    this.ops.push(`${color[0] / 255} ${color[1] / 255} ${color[2] / 255} rg`);
    this.ops.push(`/${bold ? "F2" : "F1"} ${size} Tf`);
    if (spacing) this.ops.push(`${spacing} Tc`);
    this.ops.push(`1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm`);
    this.ops.push(`(${safe}) Tj`);
    this.ops.push("ET");
  }

  stream(): string {
    return this.ops.join("\n");
  }
}

function buildQrMatrix(text: string): { size: number; data: Uint8Array } {
  const symbol = QRCode.create(text, { errorCorrectionLevel: "M" });
  return { size: symbol.modules.size, data: symbol.modules.data };
}

function drawQr(content: Content, value: string, x: number, y: number, size: number) {
  const { size: modules, data } = buildQrMatrix(value);
  const quiet = 4;
  const total = modules + quiet * 2;
  const scale = size / total;
  content.rect(x, y, size, size, IVORY);
  const top = y + size;
  for (let row = 0; row < modules; row += 1) {
    let col = 0;
    while (col < modules) {
      if (data[row * modules + col] !== 1) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < modules && data[row * modules + col] === 1) col += 1;
      const left = x + (quiet + start) * scale;
      const width = (col - start) * scale;
      const bottom = top - (quiet + row + 1) * scale;
      content.rect(left, bottom, width, scale + 0.05, CHARCOAL);
    }
  }
}

export function invoiceQrValue(invoice: Invoice, origin?: string): string {
  // Printed codes must survive the machine that rendered them, so they use the
  // canonical public origin rather than whatever host the desk happens to run on.
  // The trailing slash is required: the edge only serves the SPA shell for
  // directory-style paths, so a bare /verify/<token> would 404 when scanned.
  const base = (origin || siteOrigin()).replace(/\/+$/, "");
  return `${base}/invoice/verify/${invoice.verificationToken ?? ""}/`;
}

export async function buildInvoicePdf(invoice: Invoice, origin?: string): Promise<Uint8Array> {
  const currency = invoice.currency || "USD";
  const pages: Content[] = [];
  const first = new Content();
  pages.push(first);

  // Page 1 header
  first.rect(0, PAGE_H - 150, PAGE_W, 150, FOREST);
  first.rect(0, PAGE_H - 154, PAGE_W, 4, CHAMPAGNE);
  first.text("JAMES MBISE", MARGIN, PAGE_H - 66, 19, { bold: true, color: IVORY, spacing: 2.2 });
  first.text("WILDLIFE PHOTOGRAPHY", MARGIN, PAGE_H - 82, 7, { color: IVORY, spacing: 1.8 });
  first.text(invoice.issuer.businessName, PAGE_W - MARGIN, PAGE_H - 60, 10, { bold: true, color: IVORY, align: "right" });
  const issuerLines = [invoice.issuer.address, invoice.issuer.email, invoice.issuer.phone].filter(Boolean) as string[];
  issuerLines.slice(0, 3).forEach((line, index) => {
    first.text(line, PAGE_W - MARGIN, PAGE_H - 76 - index * 12, 8, { color: IVORY, align: "right" });
  });
  first.text("INVOICE", PAGE_W - MARGIN, PAGE_H - 118, 13, { bold: true, color: CHAMPAGNE, align: "right", spacing: 1.6 });
  first.text(invoice.invoiceNumber, PAGE_W - MARGIN, PAGE_H - 136, 10, { color: IVORY, align: "right" });

  // Parties
  let leftY = PAGE_H - 206;
  first.text("BILL TO", MARGIN, leftY, 7, { color: MUTED, spacing: 1.2 });
  leftY -= 16;
  first.text(truncate(invoice.customer.name, 240, 11, true), MARGIN, leftY, 11, { bold: true });
  leftY -= 15;
  for (const line of wrap(invoice.customer.address || "", 240, 9, 4)) {
    first.text(line, MARGIN, leftY, 9);
    leftY -= 12;
  }
  first.text(invoice.customer.email, MARGIN, leftY, 9, { color: MUTED });
  if (invoice.customer.phone) {
    leftY -= 12;
    first.text(invoice.customer.phone, MARGIN, leftY, 9, { color: MUTED });
  }

  const rightX = PAGE_W - MARGIN;
  let rightY = PAGE_H - 206;
  const meta: Array<[string, string]> = [
    ["Issued", formatDate(invoice.issuedAt)],
    ["Due", formatDate(invoice.dueAt)],
    ["Status", invoice.status.replace("_", " ").toUpperCase()],
  ];
  for (const [label, value] of meta) {
    first.text(label.toUpperCase(), rightX - 110, rightY, 7, { color: MUTED, spacing: 1 });
    first.text(value, rightX, rightY, 9, { bold: true, align: "right" });
    rightY -= 16;
  }

  const columns = { description: MARGIN, qty: 372, unit: 448, amount: PAGE_W - MARGIN };

  const drawTableHeader = (content: Content, top: number) => {
    content.line(MARGIN, top, PAGE_W - MARGIN, top, CHAMPAGNE, 1);
    content.text("DESCRIPTION", columns.description, top - 14, 7, { color: MUTED, spacing: 1.1 });
    content.text("QTY", columns.qty, top - 14, 7, { color: MUTED, spacing: 1.1, align: "right" });
    content.text("UNIT", columns.unit, top - 14, 7, { color: MUTED, spacing: 1.1, align: "right" });
    content.text("AMOUNT", columns.amount, top - 14, 7, { color: MUTED, spacing: 1.1, align: "right" });
    content.line(MARGIN, top - 20, PAGE_W - MARGIN, top - 20, CHAMPAGNE, 0.5);
  };

  const newContinuation = () => {
    const content = new Content();
    pages.push(content);
    content.rect(0, PAGE_H - 56, PAGE_W, 56, FOREST);
    content.text("JAMES MBISE", MARGIN, PAGE_H - 32, 12, { bold: true, color: IVORY, spacing: 1.8 });
    content.text(`${invoice.invoiceNumber} · continued`, PAGE_W - MARGIN, PAGE_H - 32, 8, {
      color: IVORY, align: "right",
    });
    drawTableHeader(content, PAGE_H - 84);
    return { content, rowY: PAGE_H - 104 };
  };

  let current = first;
  let tableTop = Math.min(leftY, rightY) - 26;
  drawTableHeader(current, tableTop);
  let rowY = tableTop - 38;
  const rowStep = 20;
  for (const item of invoice.items.slice(0, 25)) {
    if (rowY < 210) {
      const next = newContinuation();
      current = next.content;
      rowY = next.rowY;
    }
    current.text(truncate(item.description, 270, 9, true), columns.description, rowY, 9, { bold: true });
    if (item.detail) {
      current.text(truncate(item.detail, 270, 7.5), columns.description, rowY - 10, 7.5, { color: MUTED });
    }
    current.text(String(item.quantity), columns.qty, rowY, 9, { align: "right" });
    current.text(money(item.unitPriceMinor, currency), columns.unit, rowY, 9, { align: "right" });
    current.text(money(item.subtotalMinor - item.discountMinor, currency), columns.amount, rowY, 9, { align: "right" });
    rowY -= rowStep;
    current.line(MARGIN, rowY + 8, PAGE_W - MARGIN, rowY + 8, IVORY, 0.5);
  }

  // Keep the totals block, notes, payment text and QR together.
  if (rowY < 330) {
    const next = newContinuation();
    current = next.content;
    rowY = next.rowY;
    current.line(MARGIN, rowY + 8, PAGE_W - MARGIN, rowY + 8, IVORY, 0.5);
  }

  const taxLabel = invoice.taxSettings.label || "VAT";
  const totals: Array<[string, string]> = [
    ["Subtotal", money(invoice.amounts.subtotalMinor, currency)],
    ...(invoice.amounts.discountMinor > 0
      ? ([["Discount", `-${money(invoice.amounts.discountMinor, currency)}`]] as Array<[string, string]>)
      : []),
    ["Shipping", money(invoice.amounts.shippingMinor, currency)],
    [`${taxLabel}${invoice.taxSettings.inclusive ? " (included)" : ""}`, money(invoice.amounts.taxMinor, currency)],
  ];
  let totalsY = rowY - 20;
  const totalsX = PAGE_W - MARGIN;
  for (const [label, value] of totals) {
    current.text(label, totalsX - 150, totalsY, 9, { color: MUTED });
    current.text(value, totalsX, totalsY, 9, { align: "right" });
    totalsY -= 15;
  }
  current.line(totalsX - 210, totalsY + 6, totalsX, totalsY + 6, CHAMPAGNE, 0.8);
  totalsY -= 12;
  current.text("TOTAL", totalsX - 150, totalsY, 10, { bold: true, spacing: 0.8 });
  current.text(money(invoice.amounts.totalMinor, currency), totalsX, totalsY, 12, { bold: true, align: "right" });
  totalsY -= 18;
  if (invoice.amounts.amountPaidMinor > 0) {
    current.text("Paid", totalsX - 150, totalsY, 9, { color: MUTED });
    current.text(money(invoice.amounts.amountPaidMinor, currency), totalsX, totalsY, 9, { align: "right" });
    totalsY -= 15;
  }
  current.text("BALANCE DUE", totalsX - 150, totalsY, 9, { bold: true, color: FOREST, spacing: 0.6 });
  current.text(money(invoice.amounts.balanceDueMinor, currency), totalsX, totalsY, 10, { bold: true, color: FOREST, align: "right" });

  let noteY = Math.min(totalsY, rowY) - 34;
  if (invoice.notes) {
    current.text("NOTE", MARGIN, noteY, 7, { color: MUTED, spacing: 1.1 });
    noteY -= 14;
    for (const line of wrap(invoice.notes, 300, 8.5, 4)) {
      current.text(line, MARGIN, noteY, 8.5);
      noteY -= 11;
    }
  }
  const payment = invoice.issuer.paymentInstructions || "Contact the studio for current payment details.";
  noteY -= 8;
  current.text("PAYMENT", MARGIN, noteY, 7, { color: MUTED, spacing: 1.1 });
  noteY -= 14;
  for (const line of wrap(payment, 300, 8.5, 5)) {
    current.text(line, MARGIN, noteY, 8.5);
    noteY -= 11;
  }

  const qrSize = 84;
  const qrX = PAGE_W - MARGIN - qrSize;
  const qrY = 64;
  if (invoice.verificationToken) {
    drawQr(current, invoiceQrValue(invoice, origin), qrX, qrY, qrSize);
    current.text("SCAN TO VERIFY", qrX + qrSize, qrY + qrSize + 8, 6.5, { color: MUTED, align: "right", spacing: 0.8 });
  }
  current.line(MARGIN, 54, PAGE_W - MARGIN, 54, IVORY, 0.8);
  const footer = invoice.issuer.footerNote || "James Mbise · Arusha, Tanzania";
  current.text(truncate(footer, 330, 7.5), MARGIN, 38, 7.5, { color: MUTED });
  current.text(`${invoice.invoiceNumber} · ${formatDate(invoice.issuedAt)}`, PAGE_W - MARGIN, 38, 7.5, {
    color: MUTED, align: "right",
  });

  // Assemble objects: 1 catalog, 2 pages, then per-page page+content, then fonts.
  const pageStart = 3;
  const fontNumber = pageStart + pages.length * 2;
  const kids = pages.map((_, index) => `${pageStart + index * 2} 0 R`).join(" ");
  const objects: Array<string | { stream: Uint8Array }> = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
  ];
  pages.forEach((page, index) => {
    const pageNumber = pageStart + index * 2;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontNumber} 0 R /F2 ${fontNumber + 1} 0 R >> >> /Contents ${pageNumber + 1} 0 R >>`,
    );
    objects.push({ stream: latin1(page.stream()) });
  });
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const chunks: Uint8Array[] = [latin1("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  const offsets: number[] = [];
  let position = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(position);
    const head = latin1(`${index + 1} 0 obj\n`);
    const body = typeof object === "string"
      ? latin1(`${object}\nendobj\n`)
      : concat([latin1(`<< /Length ${object.stream.length} >>\nstream\n`), object.stream, latin1("\nendstream\nendobj\n")]);
    chunks.push(head, body);
    position += head.length + body.length;
  });
  const xrefOffset = position;
  const xrefLines = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (const offset of offsets) xrefLines.push(`${String(offset).padStart(10, "0")} 00000 n `);
  chunks.push(latin1(`${xrefLines.join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
  return concat(chunks);
}

export function pdfObjectUrl(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
}
