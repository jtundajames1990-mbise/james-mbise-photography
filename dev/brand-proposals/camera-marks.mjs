// Prototypes the camera + JM mark, three restrained treatments.
// Run: node dev/brand-proposals/camera-marks.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'camera-marks.png');

const IVORY = '#F3EBDD';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';

const M = 'M25.5 44V16l7.7 13.8L40.9 16v28';
const J = 'M25.5 44c0 5.6-7.2 6.8-9 2.1';

const jm = (g, ink, weight = 4.0) => `
    <path d="${M}" fill="none" stroke="${ink}" stroke-width="${weight}" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="${J}" fill="none" stroke="${ink}" stroke-width="${weight}" stroke-linecap="round"/>`;

// A — full body + hump + lens, JM inside body.
const conceptA = ({ ink = IVORY, gold = CHAMPAGNE } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <rect x="10" y="27" width="76" height="52" rx="11" stroke="${gold}" stroke-width="1.9"/>
  <path d="M31 27l4.5-9h22L62 27" stroke="${gold}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  <g transform="translate(11 25.5) scale(0.86)">${jm({}, ink)}
  </g>
  <circle cx="68" cy="53" r="11.5" stroke="${gold}" stroke-width="1.9"/>
  <circle cx="68" cy="53" r="5.8" stroke="${gold}" stroke-width="1.2"/>
</svg>`;

// B — no body; hump + base line + lens as the M's right leg lands on it.
const conceptB = ({ ink = IVORY, gold = CHAMPAGNE } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <path d="M12 26l4.5-9h22l4.5 9" stroke="${gold}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 74h80" stroke="${gold}" stroke-width="1.9" stroke-linecap="round"/>
  <g transform="translate(9 24) scale(0.82)">${jm({}, ink)}
  </g>
  <circle cx="66" cy="50" r="12" stroke="${gold}" stroke-width="1.9"/>
  <circle cx="66" cy="50" r="6" stroke="${gold}" stroke-width="1.2"/>
</svg>`;

// C — hairline body opening on the left; lens touches the opening.
const conceptC = ({ ink = IVORY, gold = CHAMPAGNE } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <path d="M10 46V38c0-6 5-11 11-11h8l4.5-9h22L60 27h7c6 0 11 5 11 11v25c0 6-5 11-11 11H21c-6 0-11-5-11-11v-6"
        stroke="${gold}" stroke-width="1.9" stroke-linecap="round"/>
  <g transform="translate(9 25.5) scale(0.86)">${jm({}, ink)}
  </g>
  <circle cx="67" cy="53" r="11.5" stroke="${gold}" stroke-width="1.9"/>
  <circle cx="67" cy="53" r="5.8" stroke="${gold}" stroke-width="1.2"/>
</svg>`;

const SVGs = { A: conceptA(), B: conceptB(), C: conceptC() };

async function raster(svg, size) {
  return sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();
}

const W = 1400, H = 760;
const comps = [];

const panels = [
  { key: 'A', label: 'A — BODY + LENS', bg: FOREST, x: 30 },
  { key: 'B', label: 'B — HUMP + BASE', bg: FOREST, x: 490 },
  { key: 'C', label: 'C — OPEN FRAME', bg: FOREST, x: 950 },
];

for (const p of panels) {
  comps.push({
    input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="470"><rect width="420" height="470" fill="${p.bg}"/></svg>`),
    left: p.x, top: 90,
  });
  const big = await raster(SVGs[p.key], 260);
  comps.push({ input: big, left: p.x + 80, top: 130 });

  let sx = p.x + 42;
  for (const s of [64, 40, 24]) {
    const img = await raster(SVGs[p.key], s);
    comps.push({ input: img, left: sx, top: 460 + (64 - s) / 2 });
    sx += s + 34;
  }
}

// Signature preview with concept A's mark.
const sig = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 190">
  <rect width="1180" height="190" fill="${FOREST}"/>
  <g transform="translate(60 53) scale(1.6)">${conceptA().replace(/<svg[^>]*>|<\/svg>/g, '')}</g>
  <g transform="translate(262 49)" fill="${IVORY}">
    <text font-family="Georgia, serif" font-size="58" font-weight="600" letter-spacing="6">JAMES MBISE</text>
    <text y="42" font-family="Helvetica, Arial" font-size="15" letter-spacing="11" fill="${IVORY}" fill-opacity="0.7">PHOTOGRAPHER</text>
  </g>
</svg>`;
comps.push({ input: await sharp(Buffer.from(sig)).png().toBuffer(), left: 30, top: 588 });

const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#0b0f0d"/>
  <text x="30" y="42" fill="${IVORY}" font-family="Helvetica, Arial" font-size="19" font-weight="700" letter-spacing="3">CAMERA × JM — THREE RESTRAINED TREATMENTS</text>
  <text x="30" y="70" fill="#8b968f" font-family="Helvetica, Arial" font-size="13" letter-spacing="1">Hairline champagne linework · flat, no gradients · shown at 260 / 64 / 40 / 24 px</text>
</svg>`);

await sharp(base).composite(comps).png().toFile(OUT);
console.log('wrote', OUT);
