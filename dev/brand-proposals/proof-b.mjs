// Proof sheet for direction B (refined arc): large on both backgrounds + a favicon size ladder.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';
const DEEP = '#0B0F0D';

// Refined B. Gap is centred on the J hook so the hook reads as if it punches through the ring.
const mark = (ink) => `
  <path d="M5.85 39.5 A27.2 27.2 0 1 1 21.8 57.2" fill="none" stroke="${CHAMPAGNE}"
    stroke-width="1.5" stroke-linecap="round"/>
  <path d="M25.5 44 V16 L33.2 29.8 L40.9 16 V44" fill="none" stroke="${ink}"
    stroke-width="3.2" stroke-linecap="butt" stroke-linejoin="miter"/>
  <path d="M25.5 44 C25.5 49.6 18.3 50.8 16.5 46.1" fill="none" stroke="${ink}"
    stroke-width="3.2" stroke-linecap="round"/>`;

const place = (x, y, scale, ink) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${mark(ink)}</g>`;

const ladder = [16, 24, 32, 48, 64, 96];
let lx = 640;
const ladderSvg = ladder
  .map((px) => {
    const s = px / 64;
    const g = place(lx, 300 - px / 2 + 40, s, IVORY);
    const label = `<text x="${lx + px / 2}" y="368" text-anchor="middle" font-family="Helvetica, Arial"
      font-size="10" fill="${IVORY}" fill-opacity=".5">${px}</text>`;
    lx += px + 22;
    return g + label;
  })
  .join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="430" viewBox="0 0 1040 430">
  <rect width="1040" height="430" fill="${DEEP}"/>
  <text x="30" y="42" font-family="Helvetica, Arial" font-size="17" font-weight="700"
    letter-spacing="2.6" fill="${IVORY}">DIRECTION B — REFINED ARC</text>
  <text x="30" y="66" font-family="Helvetica, Arial" font-size="11.5" fill="${IVORY}"
    fill-opacity=".55">The hook now punches through the ring gap. Check the 16–32px ladder for favicon legibility.</text>

  <rect x="30" y="86" width="270" height="300" rx="14" fill="${FOREST}"/>
  ${place(30 + 135 - 91, 86 + 150 - 91, 2.85, IVORY)}
  <text x="165" y="376" text-anchor="middle" font-family="Helvetica, Arial" font-size="11"
    letter-spacing="1.8" fill="${IVORY}" fill-opacity=".6">ON FOREST</text>

  <rect x="320" y="86" width="270" height="300" rx="14" fill="${IVORY}"/>
  ${place(320 + 135 - 91, 86 + 150 - 91, 2.85, CHARCOAL)}
  <text x="455" y="376" text-anchor="middle" font-family="Helvetica, Arial" font-size="11"
    letter-spacing="1.8" fill="${CHARCOAL}" fill-opacity=".6">ON IVORY</text>

  <rect x="610" y="86" width="400" height="300" rx="14" fill="${FOREST}"/>
  <text x="640" y="118" font-family="Helvetica, Arial" font-size="11" letter-spacing="1.8"
    fill="${IVORY}" fill-opacity=".6">SIZE LADDER</text>
  ${ladderSvg}
</svg>`;

const out = path.join(here, 'proof-b.png');
await sharp(Buffer.from(svg)).png().toFile(out);
console.log(out);
