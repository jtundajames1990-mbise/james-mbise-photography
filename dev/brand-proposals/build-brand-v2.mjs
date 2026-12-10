// Camera × JM identity v2 — builds all assets into dev/brand-proposals/out for review.
// Run: node dev/brand-proposals/build-brand-v2.mjs
import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '../../public/brand');
const out = path.join(here, 'out');
await mkdir(out, { recursive: true });

const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';

const serif = fontkit.openSync(path.join(here, 'fonts/CormorantGaramond-600.woff'));
const sans = fontkit.openSync(path.join(here, 'fonts/Manrope-500.woff'));

// ---------- Camera mark ----------

const JM = (weight) => `
    <path d="M25.5 44V16l7.7 13.8L40.9 16v28" fill="none" stroke-width="${weight}" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="M25.5 44c0 5.6-7.2 6.8-9 2.1" fill="none" stroke-width="${weight}" stroke-linecap="round"/>`;

// 96-unit mark. hm = hump mode: 'center' | 'lens'
function mark({ ink, gold, w = 1.9, jw = 4.0, hm = 'lens' } = {}) {
  const hump = hm === 'center'
    ? 'M30.5 27L35 18h23.5L63 27'
    : 'M44 27l4.5-9h20l4 9';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <g stroke="${ink}" transform="translate(11 25.5) scale(0.86)">${JM(jw)}</g>
  <g stroke="${gold}">
    <rect x="10" y="27" width="76" height="52" rx="11" stroke-width="${w}"/>
    <path d="${hump}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="63" cy="53" r="11.5" stroke-width="${w}"/>
    <circle cx="63" cy="53" r="5.6" stroke-width="${(w * 0.66).toFixed(2)}"/>
  </g>
</svg>`;
}

// ---------- Text ----------

function shape(font, text, size, tracking, x0, baselineY) {
  const run = font.layout(text);
  const s = size / font.unitsPerEm;
  const track = tracking * size;
  let x = x0, d = '';
  const ink = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  run.glyphs.forEach((glyph, i) => {
    const pos = run.positions[i];
    const p = glyph.path.transform(s, 0, 0, -s, x + (pos.xOffset || 0) * s, baselineY - (pos.yOffset || 0) * s);
    d += p.toSVG();
    if (p.bbox.maxX > p.bbox.minX) {
      ink.minX = Math.min(ink.minX, p.bbox.minX); ink.maxX = Math.max(ink.maxX, p.bbox.maxX);
      ink.minY = Math.min(ink.minY, p.bbox.minY); ink.maxY = Math.max(ink.maxY, p.bbox.maxY);
    }
    x += pos.xAdvance * s + track;
  });
  return { d, ink, width: x - x0 - track };
}

function shapeWords(font, words, size, tracking, wordGap, x0, baselineY) {
  let x = x0, d = '';
  const ink = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  words.forEach((word, i) => {
    const r = shape(font, word, size, tracking, x, baselineY);
    d += r.d;
    ink.minX = Math.min(ink.minX, r.ink.minX); ink.maxX = Math.max(ink.maxX, r.ink.maxX);
    ink.minY = Math.min(ink.minY, r.ink.minY); ink.maxY = Math.max(ink.maxY, r.ink.maxY);
    x += r.width + (i < words.length - 1 ? wordGap * size : 0);
  });
  return { d, ink, width: x - x0 };
}

const CAP = 100;
const PHOTO_CAP = 0.33 * CAP;
const SERIF_SIZE = CAP / (serif.capHeight / serif.unitsPerEm);
const SANS_SIZE = PHOTO_CAP / (sans.capHeight / sans.unitsPerEm);
const LINE_GAP = 0.5 * CAP;
const BASELINE_GAP = CAP + LINE_GAP + PHOTO_CAP;

const words = shapeWords(serif, ['JAMES', 'MBISE'], SERIF_SIZE, 0.17, 0.5, 0, 0);
const W1 = words.width;
const probe = shape(sans, 'PHOTOGRAPHER', SANS_SIZE, 0, 0, 0);
const TRACK_SUB = ((0.73 * W1 - probe.width) / 11) / SANS_SIZE;
const sub = shape(sans, 'PHOTOGRAPHER', SANS_SIZE, TRACK_SUB, 0, 0);
const subShift = words.ink.minX - sub.ink.minX;

// Mark visual ink box inside the 96-unit viewBox.
const MK = { x0: 10, x1: 86, y0: 17.1, y1: 79.95, cx: 48, cy: 48.5 };
const MK_H = MK.y1 - MK.y0;
const MK_W = MK.x1 - MK.x0;

function horizontal({ ink, gold }) {
  const D = 1.02 * BASELINE_GAP;
  const s = D / MK_H;
  const gap = 0.42 * D;
  const textX = MK_W * s + gap;
  const xMax = textX + Math.max(W1, subShift + sub.width);
  const pad = 0.08 * D;
  const yS = BASELINE_GAP;
  const yMin = Math.min(0, CAP + words.ink.minY, yS + sub.ink.minY);
  const yMax = Math.max(D, CAP + words.ink.maxY, yS + sub.ink.maxY);
  const yOff = pad - yMin;
  const vbW = xMax + pad * 2, vbH = yMax - yMin + pad * 2;
  const mkx = pad + (0 - MK.x0) * s;
  const mky = yOff + (0 - MK.y0) * s;
  return {
    vbW, vbH,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" fill="none">
  <g transform="translate(${mkx.toFixed(2)} ${mky.toFixed(2)}) scale(${s.toFixed(4)})">${mark({ ink, gold, w: 1.9, jw: 4 }).replace(/<svg[^>]*>|<\/svg>/g, '')}
  </g>
  <g transform="translate(${(pad + textX).toFixed(2)} ${(yOff + CAP).toFixed(2)})">
    <path d="${words.d}" fill="${ink}"/>
  </g>
  <g transform="translate(${(pad + textX + subShift).toFixed(2)} ${(yOff + yS).toFixed(2)})">
    <path d="${sub.d}" fill="${ink}" fill-opacity="0.7"/>
  </g>
</svg>
`,
  };
}

function stacked({ ink, gold, rules = true }) {
  const markPx = Math.round(0.55 * Math.max(W1, subShift + sub.width) * (MK_H / MK_W));
  const s = markPx / MK_H;
  const textGap = 46;
  const wordY = markPx + textGap + CAP;
  const subY = wordY + LINE_GAP + PHOTO_CAP;
  const textW = Math.max(W1, subShift + sub.width);
  const totalW = Math.max(markPx * (MK_W / MK_H), textW);
  const ruleLen = 108, ruleGap = 26;
  const wordLeft = (totalW - W1) / 2;
  const subLeft = (totalW - (subShift + sub.width)) / 2 + subShift;
  const subRight = subLeft + sub.width;
  const rulesSvg = rules ? `
  <line x1="${(subLeft - ruleGap - ruleLen).toFixed(1)}" y1="${(subY - PHOTO_CAP / 2).toFixed(1)}" x2="${(subLeft - ruleGap).toFixed(1)}" y2="${(subY - PHOTO_CAP / 2).toFixed(1)}" stroke="${gold}" stroke-width="1.6" stroke-linecap="round"/>
  <line x1="${(subRight + ruleGap).toFixed(1)}" y1="${(subY - PHOTO_CAP / 2).toFixed(1)}" x2="${(subRight + ruleGap + ruleLen).toFixed(1)}" y2="${(subY - PHOTO_CAP / 2).toFixed(1)}" stroke="${gold}" stroke-width="1.6" stroke-linecap="round"/>` : '';
  const extra = rules ? ruleLen + ruleGap + 16 : 0;
  const pad = 40;
  const vbW = totalW + (extra * 2) + pad * 2;
  const vbH = subY + pad * 1.6;
  const mkx = pad + extra + (totalW - markPx * (MK_W / MK_H)) / 2 - MK.x0 * s;
  const mky = pad - MK.y0 * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" fill="none">
  <g transform="translate(${mkx.toFixed(2)} ${mky.toFixed(2)}) scale(${s.toFixed(4)})">${mark({ ink, gold, w: 1.9, jw: 4 }).replace(/<svg[^>]*>|<\/svg>/g, '')}
  </g>
  <g transform="translate(${(pad + extra + wordLeft).toFixed(2)} ${(pad + wordY).toFixed(2)})">
    <path d="${words.d}" fill="${ink}"/>
  </g>
  <g transform="translate(${(pad + extra + subLeft).toFixed(2)} ${(pad + subY).toFixed(2)})">
    <path d="${sub.d}" fill="${ink}" fill-opacity="0.7"/>
  </g>${rulesSvg}
</svg>
`;
}

function icon({ size = 64, inset = 7, w = 2.6, jw = 5.4 } = {}) {
  const s = (size - inset * 2) / MK_H;
  const tx = inset - MK.x0 * s;
  const ty = inset - MK.y0 * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${(size * 0.22).toFixed(1)}" fill="${FOREST}"/>
  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})">${mark({ ink: IVORY, gold: CHAMPAGNE, w, jw }).replace(/<svg[^>]*>|<\/svg>/g, '')}
  </g>
</svg>
`;
}

// ---------- Emit ----------

const hLight = horizontal({ ink: IVORY, gold: CHAMPAGNE });
const hDark = horizontal({ ink: CHARCOAL, gold: CHAMPAGNE });
const sLight = stacked({ ink: IVORY, gold: CHAMPAGNE });
const sDark = stacked({ ink: CHARCOAL, gold: CHAMPAGNE });

const files = {
  'jm-lockup-light.svg': hLight.svg,
  'jm-lockup-dark.svg': hDark.svg,
  'jm-stacked-light.svg': sLight,
  'jm-stacked-dark.svg': sDark,
  'jm-icon.svg': icon({ size: 512, inset: 56, w: 2.4, jw: 5.2 }),
  'jm-favicon-v2.svg': icon({ size: 64, inset: 6, w: 2.4, jw: 5.0 }),
  'jm-mark-light.svg': mark({ ink: IVORY, gold: CHAMPAGNE }),
  'jm-mark-dark.svg': mark({ ink: CHARCOAL, gold: CHAMPAGNE }),
};
for (const [n, svg] of Object.entries(files)) await writeFile(path.join(out, n), svg);

await sharp(Buffer.from(files['jm-icon.svg'])).resize(512, 512).png().toFile(path.join(out, 'jm-icon.png'));
await sharp(Buffer.from(files['jm-icon.svg'])).resize(180, 180).png().toFile(path.join(out, 'jm-icon-180.png'));

// Banner
const bannerW = 2000, bannerH = 556;
const lockW = Math.round(bannerW * 0.66);
const lockH = Math.round(lockW * (hLight.vbH / hLight.vbW));
const bannerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bannerW}" height="${bannerH}">
  <rect width="${bannerW}" height="${bannerH}" fill="${FOREST}"/>
  <svg x="${Math.round((bannerW - lockW) / 2)}" y="${Math.round((bannerH - lockH) / 2)}" width="${lockW}" height="${lockH}" viewBox="0 0 ${hLight.vbW.toFixed(1)} ${hLight.vbH.toFixed(1)}">${hLight.svg.replace(/<svg[^>]*>|<\/svg>/g, '')}</svg>
</svg>`;
await writeFile(path.join(out, 'jm-banner.svg'), bannerSvg);
await sharp(Buffer.from(bannerSvg)).png().toFile(path.join(out, 'jm-banner.png'));

console.log('wrote assets to', out);
