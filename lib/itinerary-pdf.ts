// Deterministic, client-safe A4 documents for the operator desk. Built from PDF
// primitives so the browser can produce print-ready files without a server-side
// renderer. Internal costs, suppliers, margins and notes never enter this file.

import type { Booking, Itinerary, Operator } from "./operator-types";
import type { QuoteResult } from "./operator-engine";
import { shiftDate } from "./operator-engine";
import { labelize, shortDate } from "./operator-format";

export type DocumentKind =
  | "itinerary_detailed"
  | "itinerary_compact"
  | "quotation"
  | "booking_confirmation"
  | "payment_schedule";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = 62;

const FOREST = [23, 61, 50] as const;
const CHARCOAL = [37, 39, 36] as const;
const CHAMPAGNE = [197, 163, 106] as const;
const IVORY = [247, 244, 236] as const;
const MUTED = [104, 106, 98] as const;
const WHITE = [255, 255, 255] as const;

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
  "è": String.fromCharCode(232),
  "à": String.fromCharCode(224),
  "ü": String.fromCharCode(252),
  "ö": String.fromCharCode(246),
  "ä": String.fromCharCode(228),
  "ñ": String.fromCharCode(241),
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

function money(value: number | null | undefined, currency: string): string {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return `${currency} ${groupThousands(amount.toFixed(2))}`;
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

function wrap(text: string, maxWidth: number, size: number, maxLines = 200): string[] {
  const words = pdfSafe(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (approxWidth(candidate, size) > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) return lines;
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
    this.ops.push(`${width.toFixed(2)} w`);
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

  image(name: string, x: number, y: number, width: number, height: number) {
    this.ops.push("q");
    this.ops.push(`${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm`);
    this.ops.push(`/${name} Do`);
    this.ops.push("Q");
  }

  stream(): string {
    return this.ops.join("\n");
  }
}

type PdfImage = { source: string; jpeg: Uint8Array; width: number; height: number };

async function decodeToCanvas(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number } | null> {
  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height };
    }
    return await new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.onload = () => {
        resolve({ source: image, width: image.naturalWidth, height: image.naturalHeight });
        URL.revokeObjectURL(url);
      };
      image.onerror = () => {
        resolve(null);
        URL.revokeObjectURL(url);
      };
      image.src = url;
    });
  } catch {
    return null;
  }
}

async function prepareImage(src: string): Promise<PdfImage | null> {
  if (!src) return null;
  try {
    const response = await fetch(src, { credentials: "same-origin" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    const decoded = await decodeToCanvas(blob);
    if (!decoded || !decoded.width || !decoded.height) return null;
    const scale = Math.min(1, 1100 / decoded.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#f7f4ec";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob((value) => resolve(value), "image/jpeg", 0.82));
    if (!jpeg) return null;
    return {
      source: src,
      jpeg: new Uint8Array(await jpeg.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
}

class PdfDoc {
  pages: Content[] = [];
  page!: Content;
  y = 0;
  private images: Map<string, string> = new Map();
  private operatorName: string;
  private reference: string;
  private kindLabel: string;

  constructor(operatorName: string, reference: string, kindLabel: string) {
    this.operatorName = operatorName;
    this.reference = reference;
    this.kindLabel = kindLabel;
    this.newPage(false);
  }

  registerImages(images: PdfImage[]) {
    images.forEach((image, index) => this.images.set(image.source, `Im${index + 1}`));
  }

  imageFor(source: string | null | undefined) {
    if (!source) return null;
    const name = this.images.get(source);
    return name ? name : null;
  }

  newPage(continuation = true) {
    this.page = new Content();
    this.pages.push(this.page);
    if (continuation) {
      this.page.rect(0, PAGE_H - 46, PAGE_W, 46, FOREST);
      this.page.text(truncate(this.operatorName.toUpperCase(), 300, 9, true), MARGIN, PAGE_H - 28, 9, { bold: true, color: IVORY, spacing: 1.4 });
      this.page.text(truncate(`${this.kindLabel} · ${this.reference}`, 210, 7.5), PAGE_W - MARGIN, PAGE_H - 28, 7.5, { color: IVORY, align: "right" });
      this.y = PAGE_H - 76;
    } else {
      this.y = PAGE_H - MARGIN;
    }
    this.footer();
  }

  private footer() {
    const page = this.pages[this.pages.length - 1];
    page.line(MARGIN, 50, PAGE_W - MARGIN, 50, [225, 220, 208], 0.6);
    page.text(truncate(this.operatorName, 260, 7, false), MARGIN, 36, 7, { color: MUTED });
    page.text(`${this.reference} · page ${this.pages.length}`, PAGE_W - MARGIN, 36, 7, { color: MUTED, align: "right" });
  }

  ensure(height: number) {
    if (this.y - height < BOTTOM) this.newPage(true);
  }

  gap(height: number) {
    this.y -= height;
  }

  heading(title: string, note?: string) {
    this.ensure(note ? 54 : 40);
    this.y -= 4;
    this.page.text(title.toUpperCase(), MARGIN, this.y, 8, { bold: true, color: FOREST, spacing: 1.3 });
    this.y -= 9;
    this.page.line(MARGIN, this.y, PAGE_W - MARGIN, this.y, CHAMPAGNE, 0.8);
    this.y -= 16;
    if (note) {
      this.y -= 2;
      for (const line of wrap(note, CONTENT_W, 8.2, 2)) {
        this.page.text(line, MARGIN, this.y, 8.2, { color: MUTED });
        this.y -= 11;
      }
      this.y -= 2;
    }
  }

  paragraph(text: string, options: { size?: number; color?: readonly number[]; maxLines?: number; leading?: number } = {}) {
    if (!text) return;
    const size = options.size ?? 9.4;
    const leading = options.leading ?? 13;
    for (const line of wrap(text, CONTENT_W, size, options.maxLines ?? 200)) {
      this.ensure(leading);
      this.page.text(line, MARGIN, this.y, size, { color: options.color ?? CHARCOAL });
      this.y -= leading;
    }
  }

  labelValue(label: string, value: string, options: { size?: number; leading?: number; maxLines?: number } = {}) {
    if (!value) return;
    const size = options.size ?? 9;
    this.ensure(12);
    this.page.text(label.toUpperCase(), MARGIN, this.y, 6.6, { color: MUTED, spacing: 0.9 });
    this.y -= 12;
    for (const line of wrap(value, CONTENT_W, size, options.maxLines ?? 6)) {
      this.ensure(options.leading ?? 12);
      this.page.text(line, MARGIN, this.y, size);
      this.y -= options.leading ?? 12;
    }
    this.y -= 4;
  }

  bullets(items: string[], options: { size?: number; max?: number } = {}) {
    const size = options.size ?? 9.2;
    for (const item of items.slice(0, options.max ?? 20)) {
      for (const [index, line] of wrap(item, CONTENT_W - 14, size).entries()) {
        this.ensure(12);
        if (index === 0) this.page.rect(MARGIN, this.y + 2.5, 3, 3, CHAMPAGNE);
        this.page.text(line, MARGIN + 12, this.y, size);
        this.y -= 12;
      }
      this.y -= 2;
    }
  }

  keyValues(rows: Array<[string, string]>) {
    for (const [label, value] of rows) {
      if (!value) continue;
      this.ensure(13);
      this.page.text(label, MARGIN, this.y, 8.4, { color: MUTED });
      this.page.text(truncate(value, 300, 8.4, true), PAGE_W - MARGIN, this.y, 8.4, { bold: true, align: "right" });
      this.y -= 13;
    }
  }

  rule() {
    this.ensure(10);
    this.y -= 3;
    this.page.line(MARGIN, this.y, PAGE_W - MARGIN, this.y, [225, 220, 208], 0.6);
    this.y -= 12;
  }

  drawCover(input: { title: string; kindLabel: string; client: string; dates: string; guests: string; operator: Operator; reference: string; version: string; hero: PdfImage | null; heroName: string | null }) {
    const page = this.page;
    page.rect(0, PAGE_H - 200, PAGE_W, 200, FOREST);
    page.rect(0, PAGE_H - 204, PAGE_W, 4, CHAMPAGNE);
    page.text(truncate(input.operator.companyName.toUpperCase(), 300, 10.5, true), MARGIN, PAGE_H - 52, 10.5, { bold: true, color: IVORY, spacing: 1.8 });
    const contact = [input.operator.phone, input.operator.email, input.operator.website].filter(Boolean).join(" · ");
    if (contact) page.text(truncate(contact, 300, 7.4), MARGIN, PAGE_H - 67, 7.4, { color: IVORY });
    page.text(input.kindLabel.toUpperCase(), PAGE_W - MARGIN, PAGE_H - 52, 8, { bold: true, color: CHAMPAGNE, align: "right", spacing: 1.6 });
    page.text(input.reference, PAGE_W - MARGIN, PAGE_H - 67, 8.4, { color: IVORY, align: "right" });
    if (input.version) page.text(input.version, PAGE_W - MARGIN, PAGE_H - 80, 7.2, { color: IVORY, align: "right" });

    const titleLines = wrap(input.title, CONTENT_W, 24, 2);
    let titleY = PAGE_H - 112;
    for (const line of titleLines) {
      page.text(truncate(line, CONTENT_W, 24, true), MARGIN, titleY, 24, { bold: true, color: IVORY });
      titleY -= 27;
    }
    const detail = [input.client ? `Prepared for ${input.client}` : "", input.dates, input.guests].filter(Boolean).join("   ·   ");
    page.text(truncate(detail, CONTENT_W, 8.6), MARGIN, PAGE_H - 181, 8.6, { color: IVORY });
    this.y = PAGE_H - 220;

    if (input.heroName && input.hero) {
      const maxH = 158;
      const ratio = input.hero.height / input.hero.width;
      const height = Math.min(maxH, CONTENT_W * ratio);
      this.page.image(input.heroName, MARGIN, this.y - height, CONTENT_W, height);
      this.y -= height + 18;
    }
    this.page.rect(MARGIN, this.y - 2, 46, 2, CHAMPAGNE);
    this.y -= 18;
  }
}

function kindLabel(kind: DocumentKind) {
  switch (kind) {
    case "itinerary_detailed": return "Detailed itinerary";
    case "itinerary_compact": return "Compact itinerary";
    case "quotation": return "Quotation";
    case "booking_confirmation": return "Booking confirmation";
    case "payment_schedule": return "Payment schedule";
  }
}

function mealsList(meals: Itinerary["days"][number]["meals"]) {
  return [
    meals.breakfast ? "Breakfast" : "",
    meals.lunch ? "Lunch" : "",
    meals.dinner ? "Dinner" : "",
    meals.packedLunch ? "Packed lunch" : "",
  ].filter(Boolean);
}

function daySummary(day: Itinerary["days"][number]) {
  const parts: string[] = [];
  if (day.accommodation.name) parts.push(`Overnight: ${day.accommodation.name}${day.accommodation.mealPlan ? ` (${day.accommodation.mealPlan})` : ""}`);
  const meals = mealsList(day.meals);
  if (meals.length) parts.push(`Meals: ${meals.join(", ")}`);
  const transport = [day.transport.vehicle, day.transport.guide ? `Guide ${day.transport.guide}` : ""].filter(Boolean).join(" · ");
  if (transport || day.transport.distanceKm || day.transport.durationMin) {
    const time = day.transport.durationMin ? `${Math.floor(day.transport.durationMin / 60)}h ${day.transport.durationMin % 60}m` : "";
    parts.push(`Transport: ${[transport || "Guided transfer", day.transport.distanceKm ? `${day.transport.distanceKm} km` : "", time].filter(Boolean).join(" · ")}`);
  }
  if (day.parkVisits.length) parts.push(`Parks: ${day.parkVisits.join(", ")}`);
  return parts;
}

function scheduleRows(booking: Booking | null, itinerary: Itinerary, quote: QuoteResult, operator: Operator) {
  const depositDays = Number(operator.settings?.depositDueDays) || 7;
  const balanceDays = Number(operator.settings?.balanceDueDaysBeforeStart) || 30;
  const today = new Date().toISOString().slice(0, 10);
  const rows: Array<{ label: string; amount: number; dueDate: string }> = [];
  const total = booking ? booking.total : quote.clientTotal;
  const deposit = booking ? booking.deposit : quote.depositAmount;
  const balance = booking ? booking.balance : quote.balanceDue;
  if (deposit > 0) {
    rows.push({ label: "Deposit", amount: deposit, dueDate: booking ? booking.depositDueDate : shiftDate(today, depositDays) });
    rows.push({ label: "Balance", amount: balance, dueDate: booking ? booking.balanceDueDate : shiftDate(itinerary.startDate, -balanceDays) });
  } else {
    rows.push({ label: "Full payment", amount: total, dueDate: booking ? booking.balanceDueDate : shiftDate(itinerary.startDate, -balanceDays) });
  }
  return rows;
}

export async function buildItineraryDocument(input: {
  itinerary: Itinerary;
  quote: QuoteResult;
  operator: Operator;
  kind: DocumentKind;
  mode: "detailed" | "compact";
  booking?: Booking | null;
  issuedVersion?: number | null;
}): Promise<Blob> {
  const { itinerary, quote, operator, kind, booking } = input;
  const compact = kind === "itinerary_compact" || input.mode === "compact";
  const currency = quote.currency;
  const label = kindLabel(kind);
  const dayImages = kind === "itinerary_detailed"
    ? itinerary.days.flatMap((day) => day.images.slice(0, 1)).filter(Boolean)
    : [];
  const sources = Array.from(new Set([itinerary.heroImage, ...dayImages].filter(Boolean))).slice(0, 8);
  const loaded = await Promise.all(sources.map((source) => prepareImage(source)));
  const images = loaded.filter((image): image is PdfImage => Boolean(image));
  const imageBySource = new Map(images.map((image) => [image.source, image]));

  const doc = new PdfDoc(operator.companyName, itinerary.reference, label);
  doc.registerImages(images);

  doc.drawCover({
    title: itinerary.title,
    kindLabel: label,
    client: itinerary.clientName,
    dates: itinerary.startDate ? `${shortDate(itinerary.startDate)} — ${shortDate(itinerary.endDate)}` : "Dates to be confirmed",
    guests: `${quote.adults} adults${quote.children ? ` · ${quote.children} children` : ""} · ${quote.days} days`,
    operator,
    reference: itinerary.reference,
    version: input.issuedVersion ? `Version ${input.issuedVersion}` : "Working figures",
    hero: imageBySource.get(itinerary.heroImage) || null,
    heroName: doc.imageFor(itinerary.heroImage),
  });

  if (itinerary.introduction) {
    doc.heading(compact ? "In brief" : "The journey");
    doc.paragraph(itinerary.introduction, { maxLines: compact ? 5 : 14 });
    doc.gap(4);
  }

  if (!compact && itinerary.highlights.length) {
    doc.heading("Highlights");
    doc.bullets(itinerary.highlights, { max: 10 });
    doc.gap(4);
  }

  if (kind === "itinerary_detailed" || kind === "itinerary_compact") {
    doc.heading("The days", compact ? undefined : "Distances, properties and timings are those confirmed by the operator.");
    itinerary.days.forEach((day, index) => {
      doc.ensure(78);
      doc.gap(2);
      const dateText = day.date ? shortDate(day.date) : "Date to be confirmed";
      doc.page.text(`DAY ${String(index + 1).padStart(2, "0")}  ·  ${dateText.toUpperCase()}`, MARGIN, doc.y, 7.2, { bold: true, color: CHAMPAGNE, spacing: 1 });
      doc.y -= 15;
      const title = day.title || `Day ${index + 1}`;
      for (const line of wrap(title, CONTENT_W, 13, 2)) {
        doc.ensure(17);
        doc.page.text(line, MARGIN, doc.y, 13, { bold: true, color: FOREST });
        doc.y -= 17;
      }
      if (day.destination || day.from || day.to) {
        doc.ensure(12);
        const route = [day.destination, day.from || day.to ? [day.from, day.to].filter(Boolean).join(" → ") : ""].filter(Boolean).join(" · ");
        doc.page.text(truncate(route, CONTENT_W, 8.2), MARGIN, doc.y, 8.2, { color: MUTED });
        doc.y -= 13;
      }
      if (day.description) {
        doc.y -= 1;
        doc.paragraph(day.description, { maxLines: compact ? 3 : 16, color: CHARCOAL });
      }
      const details = daySummary(day);
      if (details.length) {
        doc.y -= 2;
        for (const detail of details) {
          for (const line of wrap(detail, CONTENT_W, 8.4, 3)) {
            doc.ensure(11.5);
            doc.page.text(line, MARGIN, doc.y, 8.4, { color: MUTED });
            doc.y -= 11.5;
          }
        }
      }
      const activities = day.activities.filter((activity) => activity.title);
      if (activities.length) {
        doc.y -= 1;
        for (const activity of activities) {
          doc.ensure(11.5);
          const time = activity.startTime ? `${activity.startTime} · ` : "";
          doc.page.text(truncate(`${time}${activity.title}`, CONTENT_W, 8.4, true), MARGIN, doc.y, 8.4, { bold: true });
          doc.y -= 11.5;
          if (!compact && activity.description) {
            for (const line of wrap(activity.description, CONTENT_W - 10, 8.1, 3)) {
              doc.ensure(10.5);
              doc.page.text(line, MARGIN + 10, doc.y, 8.1, { color: MUTED });
              doc.y -= 10.5;
            }
          }
        }
      }
      const photo = imageBySource.get(day.images[0]);
      const photoName = doc.imageFor(day.images[0]);
      if (!compact && photo && photoName) {
        doc.ensure(90);
        doc.y -= 4;
        const height = Math.min(130, CONTENT_W * (photo.height / photo.width));
        doc.page.image(photoName, MARGIN, doc.y - height, CONTENT_W, height);
        doc.y -= height + 12;
      }
      doc.rule();
    });
  } else {
    doc.heading("Journey at a glance");
    itinerary.days.forEach((day, index) => {
      doc.ensure(32);
      const dateText = day.date ? shortDate(day.date) : "";
      doc.page.text(`DAY ${String(index + 1).padStart(2, "0")}`, MARGIN, doc.y, 6.8, { bold: true, color: CHAMPAGNE, spacing: 0.9 });
      doc.page.text(truncate(day.title || "Untitled day", 320, 9.6, true), MARGIN + 62, doc.y, 9.6, { bold: true });
      doc.page.text(dateText, PAGE_W - MARGIN, doc.y, 7.6, { color: MUTED, align: "right" });
      doc.y -= 12;
      const detail = [day.destination, day.accommodation.name ? `Overnight: ${day.accommodation.name}` : ""].filter(Boolean).join(" · ");
      if (detail) {
        doc.page.text(truncate(detail, 330, 8), MARGIN + 62, doc.y, 8, { color: MUTED });
        doc.y -= 11;
      }
      doc.y -= 4;
    });
    doc.gap(4);
  }

  if (itinerary.optionalActivities.some((activity) => activity.title)) {
    doc.heading("Optional experiences", "Available on request. Not included in the journey price unless quoted below.");
    for (const activity of itinerary.optionalActivities.filter((item) => item.title)) {
      doc.ensure(16);
      doc.page.text(truncate(activity.title, 330, 9.2, true), MARGIN, doc.y, 9.2, { bold: true });
      if (activity.price) doc.page.text(money(activity.price, currency), PAGE_W - MARGIN, doc.y, 9, { align: "right" });
      doc.y -= 12;
      if (activity.description) doc.paragraph(activity.description, { size: 8.4, leading: 11, maxLines: 3 });
      doc.y -= 2;
    }
    doc.gap(2);
  }

  if (kind === "itinerary_detailed" || kind === "quotation") {
    doc.heading("What is included");
    if (itinerary.inclusions.included.length) doc.bullets(itinerary.inclusions.included, { max: 40 });
    for (const [labelText, value] of [
      ["Accommodation", itinerary.inclusions.accommodation],
      ["Transport", itinerary.inclusions.transport],
      ["Park fees", itinerary.inclusions.parkFees],
      ["Activities", itinerary.inclusions.activities],
    ] as Array<[string, string]>) {
      if (value) doc.labelValue(labelText, value, { maxLines: 5 });
    }
    doc.gap(2);
    doc.heading("Not included");
    if (itinerary.inclusions.excluded.length) doc.bullets(itinerary.inclusions.excluded, { max: 40 });
    else doc.paragraph("Nothing else is recorded as excluded. Confirm the final inclusions with the operator.", { color: MUTED, size: 8.6 });
    doc.gap(2);
  }

  if (kind === "booking_confirmation" && booking) {
    doc.heading("Booking");
    doc.keyValues([
      ["Booking reference", booking.reference],
      ["Status", labelize(booking.status)],
      ["Payment status", labelize(booking.paymentStatus)],
      ["Travelling", `${shortDate(booking.startDate)} — ${shortDate(booking.endDate)}`],
      ["Total", money(booking.total, booking.currency)],
      ["Paid to date", money(booking.paidTotal, booking.currency)],
      ["Balance", money(Math.max(0, booking.total - booking.paidTotal), booking.currency)],
    ]);
    doc.gap(4);
  }

  if (kind === "payment_schedule" || kind === "booking_confirmation" || kind === "quotation" || (kind === "itinerary_detailed" && !compact)) {
    doc.heading(kind === "payment_schedule" ? "Payments due" : kind === "quotation" ? "Your quotation" : "Price and payments", "All figures are in the trip currency.");
    if (kind === "quotation") {
      doc.ensure(80);
      doc.page.rect(MARGIN, doc.y - 58, CONTENT_W, 58, FOREST);
      doc.page.text("TOTAL", MARGIN + 16, doc.y - 21, 7.2, { bold: true, color: IVORY, spacing: 1.2 });
      doc.page.text(money(quote.clientTotal, currency), PAGE_W - MARGIN - 16, doc.y - 29, 17, { bold: true, color: IVORY, align: "right" });
      doc.page.text(`${money(quote.sellingPerTraveler, currency)} per traveller · ${quote.totalTravelers} travellers`, MARGIN + 16, doc.y - 45, 7.6, { color: IVORY });
      doc.y -= 72;

      doc.ensure(40);
      for (const tax of quote.taxes.filter((item) => item.amount > 0)) {
        doc.page.text(`${tax.label}${quote.taxMode === "inclusive" ? " (included)" : ""}`, MARGIN, doc.y, 8.8, { color: MUTED });
        doc.page.text(money(tax.amount, currency), PAGE_W - MARGIN, doc.y, 8.8, { align: "right" });
        doc.y -= 13;
      }
      if (quote.taxes.filter((item) => item.amount > 0).length) doc.rule();
      doc.keyValues([
        ["Deposit", money(quote.depositAmount, currency)],
        ["Balance", money(quote.balanceDue, currency)],
      ]);
      if (quote.conversion) {
        doc.paragraph(`Reference conversion: ${money(quote.conversion.total, quote.conversion.to)} at ${quote.conversion.rate} (${quote.conversion.from} to ${quote.conversion.to}${quote.conversion.asOf ? `, ${shortDate(quote.conversion.asOf)}` : ""}). Charged in ${currency}.`, { size: 8.2, color: MUTED, maxLines: 3 });
      }
      doc.gap(4);
    }

    const schedule = scheduleRows(booking || null, itinerary, quote, operator);
    for (const entry of schedule) {
      doc.ensure(18);
      doc.page.text(entry.label, MARGIN, doc.y, 9, { bold: true });
      doc.page.text(`Due ${shortDate(entry.dueDate)}`, MARGIN, doc.y - 11, 7.6, { color: MUTED });
      doc.page.text(money(entry.amount, currency), PAGE_W - MARGIN, doc.y, 9, { align: "right" });
      doc.y -= 22;
    }

    if (kind === "quotation" && quote.optionalServices.length) {
      doc.gap(2);
      doc.heading("Optional add-ons", "Priced separately and not included in the total above.");
      for (const service of quote.optionalServices) {
        doc.ensure(15);
        doc.page.text(truncate(service.label, 380, 8.8), MARGIN, doc.y, 8.8);
        doc.page.text(money(service.price, currency), PAGE_W - MARGIN, doc.y, 8.8, { align: "right" });
        doc.y -= 14;
      }
    }
    doc.gap(4);
  }

  if (kind !== "itinerary_compact" && kind !== "booking_confirmation") {
    const policyEntries: Array<[string, string]> = [
      ["Payment schedule", itinerary.policies.paymentSchedule],
      ["Booking conditions", itinerary.policies.bookingConditions],
      ["Cancellation policy", itinerary.policies.cancellationPolicy],
      ["Child policy", itinerary.policies.childPolicy],
      ["Important notes", itinerary.policies.importantNotes],
    ];
    const populated = policyEntries.filter(([, value]) => value.trim());
    if (populated.length) {
      doc.heading("Conditions", "Terms supplied by the operator for this journey.");
      for (const [heading, value] of populated) {
        doc.labelValue(heading, value, { maxLines: kind === "payment_schedule" ? 8 : 14 });
      }
      doc.gap(2);
    }
  }

  if (kind === "itinerary_detailed" || kind === "itinerary_compact") {
    doc.heading("Your host");
    doc.paragraph([operator.companyName, operator.contactName, operator.address].filter(Boolean).join(" · "), { size: 9 });
    doc.paragraph([operator.email, operator.phone, operator.website].filter(Boolean).join(" · "), { size: 8.6, color: MUTED });
    if (operator.footerNote) doc.paragraph(operator.footerNote, { size: 8, color: MUTED, maxLines: 5 });
  }

  // Assemble PDF objects.
  const pageStart = 3;
  const fontNumber = pageStart + doc.pages.length * 2;
  const imageBase = fontNumber + 2;
  const imageResources = images.map((_, index) => `/Im${index + 1} ${imageBase + index} 0 R`).join(" ");
  const resources = `/Font << /F1 ${fontNumber} 0 R /F2 ${fontNumber + 1} 0 R >>${images.length ? ` /XObject << ${imageResources} >>` : ""}`;
  const kids = doc.pages.map((_, index) => `${pageStart + index * 2} 0 R`).join(" ");
  const objects: Array<string | { stream: Uint8Array; dict?: string }> = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${doc.pages.length} >>`,
  ];
  doc.pages.forEach((page, index) => {
    const pageNumber = pageStart + index * 2;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << ${resources} >> /Contents ${pageNumber + 1} 0 R >>`);
    objects.push({ stream: latin1(page.stream()) });
  });
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  for (const image of images) {
    objects.push({
      stream: image.jpeg,
      dict: `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,
    });
  }

  const chunks: Uint8Array[] = [latin1("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  const offsets: number[] = [];
  let position = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(position);
    const head = latin1(`${index + 1} 0 obj\n`);
    const body = typeof object === "string"
      ? latin1(`${object}\nendobj\n`)
      : concat([
          latin1(`<< /Length ${object.stream.length}${object.dict ? ` ${object.dict}` : ""} >>\nstream\n`),
          object.stream,
          latin1("\nendstream\nendobj\n"),
        ]);
    chunks.push(head, body);
    position += head.length + body.length;
  });
  const xrefOffset = position;
  const xrefLines = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (const offset of offsets) xrefLines.push(`${String(offset).padStart(10, "0")} 00000 n `);
  chunks.push(latin1(`${xrefLines.join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
  const copy = concat(chunks);
  return new Blob([new Uint8Array(copy).buffer], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
