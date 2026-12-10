// Generates the 2026 James Mbise Photographer identity set:
// SVG masters, transparent PNGs, favicons and watermarks.
//
// Run: node scripts/brand/build-logo-assets.mjs
//
// Colours are the approved palette. The mark is drawn once in a 64-unit grid
// and reused everywhere; wordmark lettering is converted to paths so exported
// files never depend on a local font being installed.

import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const here = path.dirname(fileURLToPath(import.meta.url));
const BRAND_DIR = path.join(root, 'public/brand');
const MASTER_DIR = path.join(root, 'assets/brand');

const C = {
  charcoal: '#171A18',
  forest: '#183D32',
  gold: '#C9A45C',
  white: '#FFFFFF',
  ivory: '#F3EBDD',
};

const scriptFont = fontkit.openSync(path.join(here, 'fonts/GreatVibes-Regular.ttf'));
const capsFont = fontkit.openSync(path.join(here, 'fonts/Manrope-500.woff'));

// Visual bounds of the mark inside its 64-unit design grid.
const MARK_BOX = { x: 4.5, y: 15.6, w: 55, h: 41.4 };

/* ————————————————— typography → paths ————————————————— */

function textPath(font, text, { size, tracking = 0 }) {
  const run = font.layout(text);
  const s = size / font.unitsPerEm;
  const track = tracking * size;
  let pen = 0;
  let d = '';
  const bbox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  run.glyphs.forEach((glyph, index) => {
    const pos = run.positions[index];
    const p = glyph.path.transform(s, 0, 0, -s, pen + (pos.xOffset || 0) * s, -(pos.yOffset || 0) * s);
    d += p.toSVG();
    if (p.bbox.maxX > p.bbox.minX) {
      bbox.minX = Math.min(bbox.minX, p.bbox.minX);
      bbox.maxX = Math.max(bbox.maxX, p.bbox.maxX);
      bbox.minY = Math.min(bbox.minY, p.bbox.minY);
      bbox.maxY = Math.max(bbox.maxY, p.bbox.maxY);
    }
    pen += pos.xAdvance * s + track;
  });
  return { d, bbox, width: pen - track };
}

const signature = (size) => textPath(scriptFont, 'James Mbise', { size });
const caps = (size, tracking = 0.42) => textPath(capsFont, 'PHOTOGRAPHER', { size, tracking });
const tagline = (size, tracking = 0.3) =>
  textPath(capsFont, 'CAPTURE • EXPLORE • INSPIRE', { size, tracking });

/* ————————————————— the mark ————————————————— */

const LENS = { cx: 31.5, cy: 40, r: 12.2, hex: 7.1, rot: 15, blade: 42 };

function markMarkup({ ink = C.white, gold = C.gold, weight = 1 } = {}) {
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const a = ((LENS.rot + i * 60) * Math.PI) / 180;
    pts.push(
      `${(LENS.cx + LENS.hex * Math.cos(a)).toFixed(2)} ${(
        LENS.cy +
        LENS.hex * Math.sin(a)
      ).toFixed(2)}`,
    );
  }
  let blades = '';
  for (let i = 0; i < 6; i += 1) {
    const a = ((LENS.rot + i * 60) * Math.PI) / 180;
    const b = ((LENS.rot + i * 60 + LENS.blade) * Math.PI) / 180;
    blades += `<path d="M${(LENS.cx + LENS.hex * Math.cos(a)).toFixed(2)} ${(
      LENS.cy +
      LENS.hex * Math.sin(a)
    ).toFixed(2)}L${(LENS.cx + LENS.r * Math.cos(b)).toFixed(2)} ${(
      LENS.cy +
      LENS.r * Math.sin(b)
    ).toFixed(2)}" stroke="${gold}" stroke-width="${(1.25 * weight).toFixed(2)}" stroke-linecap="round"/>`;
  }
  return `<rect x="4.5" y="23" width="55" height="34" rx="6.5" fill="none" stroke="${ink}" stroke-width="${(1.9 * weight).toFixed(2)}"/>
  <path d="M22.8 23l3.5-6.6h10.4l3.5 6.6" fill="none" stroke="${ink}" stroke-width="${(1.9 * weight).toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="51" cy="28.2" r="${(1.45 * weight).toFixed(2)}" fill="${gold}"/>
  <circle cx="${LENS.cx}" cy="${LENS.cy}" r="${LENS.r}" fill="none" stroke="${gold}" stroke-width="${(1.75 * weight).toFixed(2)}"/>
  <path d="M${pts.join('L')}Z" fill="none" stroke="${gold}" stroke-width="${(1.35 * weight).toFixed(2)}" stroke-linejoin="round"/>
  ${blades}`;
}

// x/y are the visual top-left of the mark; width is its rendered ink width in
// the surrounding coordinate system (not the 64-unit grid).
function placeMark({ width, x = 0, y = 0, ink = C.white, gold = C.gold, weight = 1 }) {
  const scale = width / MARK_BOX.w;
  const height = MARK_BOX.h * scale;
  const box = { minX: x, minY: y, maxX: x + width, maxY: y + height };
  const markup = `<g transform="translate(${(x - MARK_BOX.x * scale).toFixed(2)} ${(
    y -
    MARK_BOX.y * scale
  ).toFixed(2)}) scale(${scale.toFixed(4)})">${markMarkup({ ink, gold, weight })}</g>`;
  return { markup, box, width, height };
}

function markSVG({ ink, gold, weight = 1, tile = null, markWidth = 50 }) {
  const markH = (markWidth * MARK_BOX.h) / MARK_BOX.w;
  const placed = placeMark({
    width: markWidth,
    x: 32 - markWidth / 2,
    y: 32 - markH / 2,
    ink,
    gold,
    weight,
  });
  const bg = tile ? `<rect width="64" height="64" rx="14" fill="${tile}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <title>James Mbise Photographer — camera aperture mark</title>
  ${bg}
  ${placed.markup}
</svg>`;
}

/* ————————————————— SVG document assembly ————————————————— */

function union(...boxes) {
  const out = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const box of boxes) {
    if (!box) continue;
    out.minX = Math.min(out.minX, box.minX);
    out.minY = Math.min(out.minY, box.minY);
    out.maxX = Math.max(out.maxX, box.maxX);
    out.maxY = Math.max(out.maxY, box.maxY);
  }
  return out;
}

function svgDocument(parts, { pad = 8 } = {}) {
  const box = union(...parts.map((p) => p.box));
  const minX = box.minX - pad;
  const minY = box.minY - pad;
  const width = box.maxX - box.minX + pad * 2;
  const height = box.maxY - box.minY + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(2)} ${minY.toFixed(
    2,
  )} ${width.toFixed(2)} ${height.toFixed(2)}" fill="none">
${parts.map((p) => p.markup).join('\n')}
</svg>`;
}

/* ————————————————— lockups ————————————————— */

function horizontalLockup({
  ink = C.white,
  gold = C.gold,
  includeTagline = false,
  nameSize = 60,
  capsSize = 13.4,
  capsTracking = 0.42,
  taglineSize = 8.2,
  markWidth = 76,
  gap = 22,
  divider = true,
}) {
  const name = signature(nameSize);
  const track = caps(capsSize, capsTracking);
  const nameW = name.bbox.maxX - name.bbox.minX;
  const nameH = name.bbox.maxY - name.bbox.minY;
  const capsW = track.bbox.maxX - track.bbox.minX;

  const nameTop = 0;
  const nameBaseline = -name.bbox.minY;
  const nameInk = { minX: 0, minY: nameTop, maxX: nameW, maxY: nameTop + nameH };
  const gapToCaps = capsSize * 0.72;
  const capsBaseline = nameInk.maxY + gapToCaps;
  const capsInk = { minX: 0, minY: capsBaseline - capsSize * 0.72, maxX: capsW, maxY: capsBaseline };

  const markH = (markWidth * MARK_BOX.h) / MARK_BOX.w;
  const markW = markWidth;
  const textX = markW + gap;
  const textCenterY = (nameInk.minY + capsInk.maxY) / 2;
  const mark = placeMark({
    width: markWidth,
    x: 0,
    y: textCenterY - markH / 2,
    ink,
    gold,
  });

  const parts = [mark];
  if (divider) {
    const dx = markW + gap / 2;
    parts.push({
      markup: `<path d="M${dx.toFixed(2)} ${(nameInk.minY + 7).toFixed(2)}V${(capsInk.maxY - 1).toFixed(
        2,
      )}" stroke="${gold}" stroke-width="0.8" opacity="0.65"/>`,
      box: { minX: dx - 0.5, minY: nameInk.minY + 7, maxX: dx + 0.5, maxY: capsInk.maxY - 1 },
    });
  }
  parts.push({
    markup: `<path d="${name.d}" fill="${ink}" transform="translate(${(
      textX -
      name.bbox.minX
    ).toFixed(2)} ${nameBaseline.toFixed(2)})"/>`,
    box: { minX: textX, minY: nameInk.minY, maxX: textX + nameW, maxY: nameInk.maxY },
  });
  parts.push({
    markup: `<path d="${track.d}" fill="${ink}" fill-opacity="0.8" transform="translate(${(
      textX +
      nameW / 2 -
      capsW / 2 -
      track.bbox.minX
    ).toFixed(2)} ${capsBaseline.toFixed(2)})"/>`,
    box: {
      minX: textX + nameW / 2 - capsW / 2,
      minY: capsInk.minY,
      maxX: textX + nameW / 2 + capsW / 2,
      maxY: capsInk.maxY,
    },
  });
  if (includeTagline) {
    const tag = tagline(taglineSize, 0.3);
    const tagW = tag.bbox.maxX - tag.bbox.minX;
    const tagBaseline = capsInk.maxY + taglineSize * 1.85;
    parts.push({
      markup: `<path d="${tag.d}" fill="${gold}" transform="translate(${(
        textX +
        nameW / 2 -
        tagW / 2 -
        tag.bbox.minX
      ).toFixed(2)} ${tagBaseline.toFixed(2)})"/>`,
      box: {
        minX: textX + nameW / 2 - tagW / 2,
        minY: tagBaseline - taglineSize * 0.72,
        maxX: textX + nameW / 2 + tagW / 2,
        maxY: tagBaseline,
      },
    });
  }
  return svgDocument(parts, { pad: 8 });
}

function stackedLockup({
  ink = C.white,
  gold = C.gold,
  includeTagline = true,
  nameSize = 62,
  capsSize = 12.6,
  capsTracking = 0.44,
  taglineSize = 8,
  markWidth = 56,
}) {
  const name = signature(nameSize);
  const track = caps(capsSize, capsTracking);
  const tag = includeTagline ? tagline(taglineSize, 0.3) : null;
  const nameW = name.bbox.maxX - name.bbox.minX;
  const nameH = name.bbox.maxY - name.bbox.minY;
  const capsW = track.bbox.maxX - track.bbox.minX;
  const tagW = tag ? tag.bbox.maxX - tag.bbox.minX : 0;
  const markW = markWidth;
  const markH = (markWidth * MARK_BOX.h) / MARK_BOX.w;

  const contentW = Math.max(nameW, capsW, tagW, markW);
  const centerX = contentW / 2;

  const markTop = 0;
  const nameTop = markTop + markH + 9;
  const nameBaseline = nameTop - name.bbox.minY;
  const nameInk = {
    minX: centerX - nameW / 2,
    minY: nameTop,
    maxX: centerX + nameW / 2,
    maxY: nameTop + nameH,
  };
  const capsBaseline = nameInk.maxY + capsSize * 1.0;
  const capsInk = {
    minX: centerX - capsW / 2,
    minY: capsBaseline - capsSize * 0.72,
    maxX: centerX + capsW / 2,
    maxY: capsBaseline,
  };
  const tagBaseline = capsInk.maxY + taglineSize * 1.9;

  const parts = [placeMark({ width: markWidth, x: centerX - markW / 2, y: markTop, ink, gold })];
  parts.push({
    markup: `<path d="${name.d}" fill="${ink}" transform="translate(${(
      centerX -
      nameW / 2 -
      name.bbox.minX
    ).toFixed(2)} ${nameBaseline.toFixed(2)})"/>`,
    box: nameInk,
  });
  parts.push({
    markup: `<path d="${track.d}" fill="${ink}" fill-opacity="0.8" transform="translate(${(
      centerX -
      capsW / 2 -
      track.bbox.minX
    ).toFixed(2)} ${capsBaseline.toFixed(2)})"/>`,
    box: capsInk,
  });
  if (tag) {
    parts.push({
      markup: `<path d="${tag.d}" fill="${gold}" transform="translate(${(
        centerX -
        tagW / 2 -
        tag.bbox.minX
      ).toFixed(2)} ${tagBaseline.toFixed(2)})"/>`,
      box: {
        minX: centerX - tagW / 2,
        minY: tagBaseline - taglineSize * 0.72,
        maxX: centerX + tagW / 2,
        maxY: tagBaseline,
      },
    });
  }
  return svgDocument(parts, { pad: 8 });
}

function wordmarkStacked({ ink = C.white, nameSize = 74 }) {
  const name = signature(nameSize);
  const track = caps(nameSize * 0.17, 0.44);
  const nameW = name.bbox.maxX - name.bbox.minX;
  const nameH = name.bbox.maxY - name.bbox.minY;
  const capsW = track.bbox.maxX - track.bbox.minX;
  const contentW = Math.max(nameW, capsW);
  const centerX = contentW / 2;
  const nameTop = 0;
  const nameBaseline = -name.bbox.minY;
  const capsBaseline = nameTop + nameH + nameSize * 0.2;
  return svgDocument(
    [
      {
        markup: `<path d="${name.d}" fill="${ink}" transform="translate(${(
          centerX -
          nameW / 2 -
          name.bbox.minX
        ).toFixed(2)} ${nameBaseline.toFixed(2)})"/>`,
        box: { minX: centerX - nameW / 2, minY: nameTop, maxX: centerX + nameW / 2, maxY: nameTop + nameH },
      },
      {
        markup: `<path d="${track.d}" fill="${ink}" fill-opacity="0.8" transform="translate(${(
          centerX -
          capsW / 2 -
          track.bbox.minX
        ).toFixed(2)} ${capsBaseline.toFixed(2)})"/>`,
        box: {
          minX: centerX - capsW / 2,
          minY: capsBaseline - nameSize * 0.125,
          maxX: centerX + capsW / 2,
          maxY: capsBaseline,
        },
      },
    ],
    { pad: 10 },
  );
}

function signatureOnly({ ink = C.white, nameSize = 76 }) {
  const name = signature(nameSize);
  const w = name.bbox.maxX - name.bbox.minX;
  const h = name.bbox.maxY - name.bbox.minY;
  return svgDocument(
    [
      {
        markup: `<path d="${name.d}" fill="${ink}" transform="translate(${(-name.bbox.minX).toFixed(
          2,
        )} ${(-name.bbox.minY).toFixed(2)})"/>`,
        box: { minX: 0, minY: 0, maxX: w, maxY: h },
      },
    ],
    { pad: 8 },
  );
}

function watermark({ ink = C.white, gold = C.gold, nameSize = 48 }) {
  const name = signature(nameSize);
  const track = caps(nameSize * 0.2, 0.42);
  const nameW = name.bbox.maxX - name.bbox.minX;
  const nameH = name.bbox.maxY - name.bbox.minY;
  const capsW = track.bbox.maxX - track.bbox.minX;
  const markW = nameSize * 0.98;
  const markH = (markW * MARK_BOX.h) / MARK_BOX.w;
  const gap = nameSize * 0.28;
  const nameX = markW + gap;
  const nameTop = 0;
  const nameBaseline = -name.bbox.minY;
  const nameInkBottom = nameTop + nameH;
  const capsBaseline = nameInkBottom + nameSize * 0.22;
  const capsInkTop = capsBaseline - nameSize * 0.2 * 0.72;
  const markTop = (nameInkBottom - markH) / 2;

  return svgDocument(
    [
      placeMark({ width: markW, x: 0, y: markTop, ink, gold }),
      {
        markup: `<path d="${name.d}" fill="${ink}" transform="translate(${(nameX - name.bbox.minX).toFixed(
          2,
        )} ${nameBaseline.toFixed(2)})"/>`,
        box: { minX: nameX, minY: nameTop, maxX: nameX + nameW, maxY: nameInkBottom },
      },
      {
        markup: `<path d="${track.d}" fill="${ink}" fill-opacity="0.82" transform="translate(${(
          nameX +
          nameW / 2 -
          capsW / 2 -
          track.bbox.minX
        ).toFixed(2)} ${capsBaseline.toFixed(2)})"/>`,
        box: {
          minX: nameX + nameW / 2 - capsW / 2,
          minY: capsInkTop,
          maxX: nameX + nameW / 2 + capsW / 2,
          maxY: capsBaseline,
        },
      },
    ],
    { pad: 6 },
  );
}

/* ————————————————— rasterisation ————————————————— */

async function png(svg, width) {
  const buf = Buffer.from(svg);
  const meta = await sharp(buf, { density: 384 }).metadata();
  const aspect = meta.height / meta.width;
  return sharp(buf, { density: 384 })
    .resize({ width, height: Math.round(width * aspect) })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/* ————————————————— output ————————————————— */

await mkdir(BRAND_DIR, { recursive: true });
await mkdir(MASTER_DIR, { recursive: true });

const files = {};
files['jm-lockup-light.svg'] = horizontalLockup({ ink: C.white });
files['jm-lockup-dark.svg'] = horizontalLockup({ ink: C.charcoal });
files['jm-lockup-banner.svg'] = horizontalLockup({ ink: C.white, includeTagline: true });
files['jm-lockup-stacked-light.svg'] = stackedLockup({ ink: C.white });
files['jm-lockup-stacked-dark.svg'] = stackedLockup({ ink: C.charcoal });
files['jm-monogram-light.svg'] = markSVG({ ink: C.white });
files['jm-monogram-dark.svg'] = markSVG({ ink: C.charcoal });
files['jm-favicon.svg'] = markSVG({ ink: C.white, tile: C.charcoal, weight: 1.4, markWidth: 44 });
files['jm-social-icon.svg'] = markSVG({ ink: C.white, tile: C.charcoal, weight: 1.15, markWidth: 48 });
files['james-mbise-wordmark-light.svg'] = wordmarkStacked({ ink: C.white });
files['james-mbise-wordmark-dark.svg'] = wordmarkStacked({ ink: C.charcoal });
files['james-mbise-signature-light.svg'] = signatureOnly({ ink: C.white });
files['james-mbise-signature-dark.svg'] = signatureOnly({ ink: C.charcoal });
files['jm-signature-light.svg'] = signatureOnly({ ink: C.white, nameSize: 64 });
files['jm-signature-dark.svg'] = signatureOnly({ ink: C.charcoal, nameSize: 64 });
files['jm-watermark-light.svg'] = watermark({ ink: C.white });
files['jm-watermark-dark.svg'] = watermark({ ink: C.charcoal });

for (const [file, svg] of Object.entries(files)) {
  await writeFile(path.join(BRAND_DIR, file), svg);
  await writeFile(path.join(MASTER_DIR, file), svg);
}

const pngs = {};
pngs['jm-watermark-light.png'] = await png(files['jm-watermark-light.svg'], 1600);
pngs['jm-watermark-dark.png'] = await png(files['jm-watermark-dark.svg'], 1600);
pngs['jm-signature-light.png'] = await png(files['jm-signature-light.svg'], 900);
pngs['jm-signature-dark.png'] = await png(files['jm-signature-dark.svg'], 900);
pngs['jm-lockup-light.png'] = await png(files['jm-lockup-light.svg'], 1600);
pngs['jm-lockup-dark.png'] = await png(files['jm-lockup-dark.svg'], 1600);
pngs['jm-lockup-stacked-light.png'] = await png(files['jm-lockup-stacked-light.svg'], 800);
pngs['jm-lockup-stacked-dark.png'] = await png(files['jm-lockup-stacked-dark.svg'], 800);
pngs['jm-lockup-banner.png'] = await png(files['jm-lockup-banner.svg'], 1800);
pngs['jm-social-icon-180.png'] = await png(files['jm-social-icon.svg'], 180);
pngs['jm-social-icon-512.png'] = await png(files['jm-social-icon.svg'], 512);
pngs['jm-favicon-32.png'] = await png(files['jm-favicon.svg'], 32);
pngs['jm-favicon-48.png'] = await png(files['jm-favicon.svg'], 48);

for (const [file, buf] of Object.entries(pngs)) {
  await writeFile(path.join(BRAND_DIR, file), buf);
}

console.log(`Wrote ${Object.keys(files).length} SVG files and ${Object.keys(pngs).length} PNG files.`);
