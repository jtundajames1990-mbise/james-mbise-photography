// Builds the horizontal signature lockup from outlined letterforms.
// Run: node dev/brand-proposals/build-lockup.mjs
import * as fontkit from 'fontkit';
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '../../public/brand');

const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';

const ARC = 'M11.82 44.26A22.88 22.88 0 1 1 52.18 44.26';
const HORIZON = 'M12.62 44.26H51.38';
const M_GLYPH = 'M28.75 35.42V14.96l6.98 11.9L42.7 14.96v20.46';
const J_HOOK = 'M28.75 35.42c0 5.02-6.51 6.14-8.18 2.05';

// Mark art ink box in the 64-unit source: dome ring edges + horizon caps.
const MARK_INK = { min: 8.32, max: 55.68, centerX: 32, centerY: 27.43 };

const serif = fontkit.openSync(path.join(here, 'fonts/CormorantGaramond-700.woff'));
const sans = fontkit.openSync(path.join(here, 'fonts/Manrope-500.woff'));

function shape(font, text, size, tracking, x0, baselineY) {
  const run = font.layout(text);
  const s = size / font.unitsPerEm;
  const track = tracking * size;
  let x = x0;
  let d = '';
  let ink = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  run.glyphs.forEach((glyph, i) => {
    const pos = run.positions[i];
    const p = glyph.path.transform(
      s, 0, 0, -s,
      x + (pos.xOffset || 0) * s,
      baselineY - (pos.yOffset || 0) * s,
    );
    d += p.toSVG();
    if (p.bbox.maxX > p.bbox.minX) {
      ink.minX = Math.min(ink.minX, p.bbox.minX);
      ink.maxX = Math.max(ink.maxX, p.bbox.maxX);
      ink.minY = Math.min(ink.minY, p.bbox.minY);
      ink.maxY = Math.max(ink.maxY, p.bbox.maxY);
    }
    x += pos.xAdvance * s + track;
  });
  return { d, ink, width: x - x0 - track };
}

function shapeWords(font, words, size, tracking, wordGap, x0, baselineY) {
  let x = x0;
  let d = '';
  let ink = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  words.forEach((word, i) => {
    const r = shape(font, word, size, tracking, x, baselineY);
    d += r.d;
    ink.minX = Math.min(ink.minX, r.ink.minX);
    ink.maxX = Math.max(ink.maxX, r.ink.maxX);
    ink.minY = Math.min(ink.minY, r.ink.minY);
    ink.maxY = Math.max(ink.maxY, r.ink.maxY);
    x += r.width + (i < words.length - 1 ? wordGap * size : 0);
  });
  return { d, ink, width: x - x0 };
}

// Geometry, in final units. Cap height of the wordmark sets the scale.
const CAP = 100;
const PHOTO_CAP = 0.33 * CAP;
const SERIF_SIZE = CAP / (serif.capHeight / serif.unitsPerEm);
const SANS_SIZE = PHOTO_CAP / (sans.capHeight / sans.unitsPerEm);
const LINE_GAP = 0.5 * CAP;
const BASELINE_GAP = CAP + LINE_GAP + PHOTO_CAP; // subline baseline in design space

const D = 1.02 * BASELINE_GAP;
const GAP = 0.46 * D;
const MARK_SCALE = D / (MARK_INK.max - MARK_INK.min);

const TRACK_WORD = 0.135;
const WORD_GAP = 0.5;
const SUB_SPAN = 0.73; // subline width as a fraction of the wordmark width

function build({ ink, arc, watermark = false }) {
  const words = shapeWords(
    serif, ['JAMES', 'MBISE'], SERIF_SIZE, TRACK_WORD, WORD_GAP, 0, 0,
  );
  const W1 = words.width;

  // Track PHOTOGRAPHER out to a deliberate fraction of the wordmark width.
  const probe = shape(sans, 'PHOTOGRAPHER', SANS_SIZE, 0, 0, 0);
  const gaps = 'PHOTOGRAPHER'.length - 1;
  const TRACK_SUB = ((SUB_SPAN * W1 - probe.width) / gaps) / SANS_SIZE;
  const sub = shape(sans, 'PHOTOGRAPHER', SANS_SIZE, TRACK_SUB, 0, 0);
  const subShift = words.ink.minX - sub.ink.minX; // optical left alignment

  const textX = D + GAP;
  const markTop = (BASELINE_GAP - D) / 2;
  const tx = D / 2 - MARK_INK.centerX * MARK_SCALE;
  const ty = markTop + D / 2 - MARK_INK.centerY * MARK_SCALE;

  const markPaths = `
    <path d="${ARC}" fill="none" stroke="${arc}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="${HORIZON}" fill="none" stroke="${arc}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="${M_GLYPH}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="butt" stroke-linejoin="round"/>
    <path d="${J_HOOK}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;

  // Design space: JAMES baseline at CAP, subline baseline at BASELINE_GAP.
  const yMin = Math.min(markTop, CAP + words.ink.minY, BASELINE_GAP + sub.ink.minY);
  const yMax = Math.max(markTop + D, CAP + words.ink.maxY, BASELINE_GAP + sub.ink.maxY);
  const xMax = textX + Math.max(W1, subShift + sub.width);
  const pad = 0.1 * D;
  const vbW = xMax + pad * 2;
  const vbH = yMax - yMin + pad * 2;
  const yOff = pad - yMin; // translation that puts ink top at pad

  return {
    width: xMax,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" fill="none">
  <g transform="translate(${(pad + tx).toFixed(2)} ${(yOff + ty).toFixed(2)}) scale(${MARK_SCALE.toFixed(4)})">${markPaths}
  </g>
  <g transform="translate(${(pad + textX).toFixed(2)} ${(yOff + CAP).toFixed(2)})">
    <path d="${words.d}" fill="${ink}"/>
  </g>
  <g transform="translate(${(pad + textX + subShift).toFixed(2)} ${(yOff + BASELINE_GAP).toFixed(2)})">
    <path d="${sub.d}" fill="${ink}" fill-opacity="${watermark ? 0.74 : 0.7}"/>
  </g>
</svg>
`,
    raw: { words, sub, W1, xMax, D, GAP, textX, vbW, vbH, pad, MARK_SCALE, tx, ty, TRACK_SUB },
  };
}

const light = build({ ink: IVORY, arc: CHAMPAGNE });
const dark = build({ ink: CHARCOAL, arc: CHAMPAGNE });
const wmLight = build({ ink: IVORY, arc: IVORY, watermark: true });
const wmDark = build({ ink: CHARCOAL, arc: CHARCOAL, watermark: true });

await writeFile(path.join(brand, 'jm-lockup-light.svg'), light.svg);
await writeFile(path.join(brand, 'jm-lockup-dark.svg'), dark.svg);
await writeFile(path.join(brand, 'james-mbise-wordmark-light.svg'), light.svg);
await writeFile(path.join(brand, 'james-mbise-wordmark-dark.svg'), dark.svg);
await writeFile(path.join(brand, 'jm-watermark-light.svg'), wmLight.svg);
await writeFile(path.join(brand, 'jm-watermark-dark.svg'), wmDark.svg);

// Banner: forest field, generous margins, centred lockup.
const bannerW = 2000;
const bannerH = Math.round(bannerW / 3.6);
const lockupW = Math.round(bannerW * 0.66);
const lockupH = Math.round(lockupW * (light.raw.vbH / light.raw.vbW));
const bx = Math.round((bannerW - lockupW) / 2);
const by = Math.round((bannerH - lockupH) / 2);
const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="${bannerW}" height="${bannerH}" viewBox="0 0 ${bannerW} ${bannerH}">
  <rect width="${bannerW}" height="${bannerH}" fill="${FOREST}"/>
  ${light.svg.replace(/<svg[^>]*>/, `<svg x="${bx}" y="${by}" width="${lockupW}" height="${lockupH}" viewBox="${light.raw.vbW ? `0 0 ${light.raw.vbW.toFixed(1)} ${light.raw.vbH.toFixed(1)}` : ''}">`).replace(/<\/svg>\s*$/, '</svg>')}
</svg>
`;
await writeFile(path.join(brand, 'jm-lockup-banner.svg'), banner);
await sharp(Buffer.from(banner)).png().toFile(path.join(brand, 'jm-lockup-banner.png'));

const stats = {
  wordmarkWidth: Math.round(light.raw.W1),
  viewBox: `${light.raw.vbW.toFixed(0)}x${light.raw.vbH.toFixed(0)}`,
  ratio: (light.raw.vbW / light.raw.vbH).toFixed(2),
  subTrackingEm: light.raw.TRACK_SUB.toFixed(3),
  capPx: Math.round(SERIF_SIZE),
  subPx: Math.round(SANS_SIZE),
};
console.log('lockup', JSON.stringify(stats));
