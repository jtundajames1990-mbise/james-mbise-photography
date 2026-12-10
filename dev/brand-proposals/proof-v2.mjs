// Proof sheet for camera × JM identity v2.
// Run: node dev/brand-proposals/proof-v2.mjs
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'out');

const IVORY = '#F3EBDD', FOREST = '#12372A', CHARCOAL = '#101713';

const read = (f) => readFile(path.join(out, f));
const [hL, hD, sL, sD, fav] = await Promise.all([
  read('jm-lockup-light.svg'), read('jm-lockup-dark.svg'),
  read('jm-stacked-light.svg'), read('jm-stacked-dark.svg'),
  read('jm-favicon-v2.svg'),
]);

async function sized(svg, width) {
  const buf = await sharp(svg).resize({ width }).png().toBuffer();
  return { buf, meta: await sharp(buf).metadata() };
}

const comps = [];
async function panel({ x, y, w, h, bg }) {
  comps.push({
    input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/></svg>`),
    left: x, top: y,
  });
}
async function place(svg, width, x, y) {
  const { buf, meta } = await sized(svg, width);
  comps.push({ input: buf, left: x, top: Math.round(y), w: meta.width });
  return meta;
}
async function centerIn(svg, width, px, py, pw, ph) {
  const { buf, meta } = await sized(svg, width);
  comps.push({ input: buf, left: px + Math.round((pw - meta.width) / 2), top: py + Math.round((ph - meta.height) / 2) });
}

// Horizontal lockups
await panel({ x: 25, y: 75, w: 1450, h: 230, bg: FOREST });
await centerIn(hL, 1260, 25, 75, 1450, 230);
await panel({ x: 25, y: 315, w: 1450, h: 230, bg: IVORY });
await centerIn(hD, 1260, 25, 315, 1450, 230);

// Stacked
await panel({ x: 25, y: 560, w: 720, h: 500, bg: FOREST });
await centerIn(sL, 470, 25, 560, 720, 500);
await panel({ x: 755, y: 560, w: 720, h: 500, bg: IVORY });
await centerIn(sD, 470, 755, 560, 720, 500);

// Icons
await panel({ x: 25, y: 1075, w: 1450, h: 150, bg: '#0b0f0d' });
const iconPng = await sharp(await read('jm-icon.png')).resize(96, 96).toBuffer();
comps.push({ input: iconPng, left: 45, top: 1102 });
const f64 = await sized(fav, 64), f40 = await sized(fav, 40), f24 = await sized(fav, 24);
comps.push({ input: f64.buf, left: 175, top: 1118 });
comps.push({ input: f40.buf, left: 255, top: 1130 });
comps.push({ input: f24.buf, left: 315, top: 1138 });

const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1260">
  <rect width="1500" height="1260" fill="#0b0f0d"/>
  <text x="25" y="42" fill="${IVORY}" font-family="Helvetica, Arial" font-size="20" font-weight="700" letter-spacing="3">JAMES MBISE — CAMERA × JM IDENTITY</text>
  <text x="25" y="66" fill="#8b968f" font-family="Helvetica, Arial" font-size="13" letter-spacing="1">Hairline champagne body · flat ivory monogram · framed subline · icon 96 / 64 / 40 / 24 px</text>
</svg>`);

await sharp(base).composite(comps).png().toFile(path.join(here, 'proof-v2.png'));
console.log('wrote proof-v2.png');
