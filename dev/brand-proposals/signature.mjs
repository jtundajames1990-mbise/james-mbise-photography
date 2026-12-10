// Stacked signature: serif wordmark, framed subline, tapered sweep arc.
// Run: node dev/brand-proposals/signature.mjs
import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'out');
await mkdir(out, { recursive: true });

const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';

const f600 = fontkit.openSync(path.join(here, 'fonts/CormorantGaramond-600.woff'));
const f700 = fontkit.openSync(path.join(here, 'fonts/CormorantGaramond-700.woff'));
const sans = fontkit.openSync(path.join(here, 'fonts/Manrope-500.woff'));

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

// Filled, tapered arc: thick centre rounding to fine points.
function taperedArc(x0, x1, chordY, sag, maxW, n = 90) {
  const top = [], bottom = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const yc = chordY - sag * Math.sin(Math.PI * t);
    const w = maxW * Math.pow(Math.sin(Math.PI * t), 0.72);
    top.push([x, yc - w / 2]);
    bottom.push([x, yc + w / 2]);
  }
  const fmt = (p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  const d = `M${fmt(top[0])}` + top.slice(1).map((p) => `L${fmt(p)}`).join('') +
    bottom.reverse().slice(1).map((p) => `L${fmt(p)}`).join('') + 'Z';
  return d;
}

const CAP = 100;
const PHOTO_CAP = 0.33 * CAP;
const LINE_GAP = 0.38 * CAP;
const BASELINE_SUB = CAP + LINE_GAP + PHOTO_CAP;
const TRACK_WORD = 0.135;
const WORD_GAP = 0.5;

function signature({ font = f700, ink, accent }) {
  const serifSize = CAP / (font.capHeight / font.unitsPerEm);
  const sansSize = PHOTO_CAP / (sans.capHeight / sans.unitsPerEm);
  const words = shapeWords(font, ['JAMES', 'MBISE'], serifSize, TRACK_WORD, WORD_GAP, 0, 0);
  const W = words.width;

  const subTextW = 0.66 * W;
  const probe = shape(sans, 'PHOTOGRAPHER', sansSize, 0, 0, 0);
  const TRACK_SUB = ((subTextW - probe.width) / 11) / sansSize;
  const sub = shape(sans, 'PHOTOGRAPHER', sansSize, TRACK_SUB, 0, 0);

  const gap = 0.032 * W;
  const ruleLen = (W - sub.width - 2 * gap) / 2;
  const ruleY = -(BASELINE_SUB - PHOTO_CAP / 2); // relative: we emit in baseline space below
  const subLeft = ruleLen + gap;

  const ARC_GAP = 0.52 * CAP;
  const arcChord = BASELINE_SUB + ARC_GAP;
  const arcSag = 0.235 * CAP;
  const arcW = 0.09 * CAP;
  const arcD = taperedArc(0, W, arcChord, arcSag, arcW);

  const pad = 0.3 * CAP;
  const yTop = -CAP - pad;
  const yBot = arcChord + pad * 0.6;
  const vbW = W + pad * 2;
  const vbH = yBot - yTop;

  const ruleYAbs = BASELINE_SUB - PHOTO_CAP / 2;
  return {
    W, vbW, vbH,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" fill="none">
  <g transform="translate(${pad.toFixed(2)} ${(pad + CAP).toFixed(2)})">
    <path d="${words.d}" fill="${ink}"/>
  </g>
  <g transform="translate(${pad.toFixed(2)} ${(pad + BASELINE_SUB).toFixed(2)})">
    <path d="${sub.d}" fill="${accent}"/>
  </g>
  <g stroke="${accent}" stroke-width="1.7" stroke-linecap="round">
    <line x1="${pad.toFixed(2)}" y1="${(pad + ruleYAbs).toFixed(2)}" x2="${(pad + ruleLen).toFixed(2)}" y2="${(pad + ruleYAbs).toFixed(2)}"/>
    <line x1="${(pad + W - ruleLen).toFixed(2)}" y1="${(pad + ruleYAbs).toFixed(2)}" x2="${(pad + W).toFixed(2)}" y2="${(pad + ruleYAbs).toFixed(2)}"/>
  </g>
  <g transform="translate(${pad.toFixed(2)} ${pad.toFixed(2)})">
    <path d="${arcD}" fill="${accent}"/>
  </g>
</svg>
`,
  };
}

const light = signature({ ink: IVORY, accent: CHAMPAGNE });
const dark = signature({ ink: CHARCOAL, accent: CHAMPAGNE });
const light600 = signature({ font: f600, ink: IVORY, accent: CHAMPAGNE });

await writeFile(path.join(out, 'signature-light.svg'), light.svg);
await writeFile(path.join(out, 'signature-dark.svg'), dark.svg);
await writeFile(path.join(out, 'signature-light-600.svg'), light600.svg);

const brand = path.resolve(here, '../../public/brand');
await writeFile(path.join(brand, 'james-mbise-signature-light.svg'), light.svg);
await writeFile(path.join(brand, 'james-mbise-signature-dark.svg'), dark.svg);
await sharp(Buffer.from(light.svg)).resize({ width: 1600 }).png().toFile(path.join(brand, 'james-mbise-signature-light.png'));
await sharp(Buffer.from(dark.svg)).resize({ width: 1600 }).png().toFile(path.join(brand, 'james-mbise-signature-dark.png'));

// ---- Proof sheet ----
const W = 1500, H = 1560;
const comps = [];
const panel = (x, y, w, h, bg) => comps.push({
  input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/></svg>`),
  left: x, top: y,
});
async function center(svg, width, px, py, pw, ph) {
  const buf = await sharp(Buffer.from(svg)).resize({ width }).png().toBuffer();
  const m = await sharp(buf).metadata();
  comps.push({ input: buf, left: px + Math.round((pw - m.width) / 2), top: py + Math.round((ph - m.height) / 2) });
}

panel(25, 75, 1450, 370, FOREST);
await center(light.svg, 1120, 25, 75, 1450, 370);
panel(25, 465, 1450, 370, IVORY);
await center(dark.svg, 1120, 25, 465, 1450, 370);

// Weight comparison
panel(25, 855, 720, 320, FOREST);
await center(light600.svg, 560, 25, 855, 720, 320);
comps.push({
  input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="40"><text x="360" y="26" text-anchor="middle" fill="#8b968f" font-family="Helvetica" font-size="14" letter-spacing="2">600 — LIGHTER</text></svg>`),
  left: 25, top: 1178,
});
panel(755, 855, 720, 320, FOREST);
await center(light.svg, 560, 755, 855, 720, 320);
comps.push({
  input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="40"><text x="360" y="26" text-anchor="middle" fill="#8b968f" font-family="Helvetica" font-size="14" letter-spacing="2">700 — RECOMMENDED</text></svg>`),
  left: 755, top: 1178,
});

// Size ladder
panel(25, 1240, 1450, 280, FOREST);
let sx = 45;
for (const w of [500, 340, 230, 165]) {
  const buf = await sharp(Buffer.from(light.svg)).resize({ width: w }).png().toBuffer();
  const m = await sharp(buf).metadata();
  comps.push({ input: buf, left: sx, top: 1240 + Math.round((280 - m.height) / 2) });
  sx += w + 62;
}

const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#0b0f0d"/>
  <text x="25" y="42" fill="${IVORY}" font-family="Helvetica, Arial" font-size="20" font-weight="700" letter-spacing="3">JAMES MBISE — STACKED SIGNATURE</text>
  <text x="25" y="66" fill="#8b968f" font-family="Helvetica, Arial" font-size="13" letter-spacing="1">Justified rules · outlined serif · tapered sweep arc · 560 / 380 / 260 / 180 px</text>
</svg>`);

await sharp(base).composite(comps).png().toFile(path.join(here, 'signature-proof.png'));
console.log('wrote signature proof, W=', Math.round(light.W));
