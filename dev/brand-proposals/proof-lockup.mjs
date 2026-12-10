// Renders the lockup proof sheet from the generated SVGs.
// Run: node dev/brand-proposals/proof-lockup.mjs
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '../../public/brand');
const OUT = path.join(here, 'proof-lockup.png');

const W = 1400;
const H = 980;

const light = await readFile(path.join(brand, 'jm-lockup-light.svg'));
const dark = await readFile(path.join(brand, 'jm-lockup-dark.svg'));

async function png(svg, width) {
  return sharp(svg).resize({ width }).png().toBuffer();
}

const panels = [
  { left: 40, top: 80, w: 1320, h: 190, fill: '#12372A', svg: light, lockW: 1080 },
  { left: 40, top: 286, w: 1320, h: 190, fill: '#F3EBDD', svg: dark, lockW: 1080 },
];

const composites = [];
for (const p of panels) {
  composites.push({
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}"><rect width="${p.w}" height="${p.h}" fill="${p.fill}"/></svg>`,
    ),
    left: p.left,
    top: p.top,
  });
  const img = await png(p.svg, p.lockW);
  const meta = await sharp(img).metadata();
  composites.push({
    input: img,
    left: p.left + Math.round((p.w - p.lockW) / 2),
    top: p.top + Math.round((p.h - meta.height) / 2),
  });
}

// Size ladder
composites.push({
  input: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="330"><rect width="1320" height="330" fill="#12372A"/></svg>`,
  ),
  left: 40,
  top: 506,
});
const sizes = [520, 360, 260, 180];
let x = 40;
for (const s of sizes) {
  const img = await png(light, s);
  const meta = await sharp(img).metadata();
  composites.push({ input: img, left: x, top: 506 + Math.round((330 - meta.height) / 2) });
  x += s + 90;
}

const base = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" fill="#0b0f0d"/>
    <text x="40" y="46" fill="#F3EBDD" font-family="Helvetica, Arial" font-size="20" font-weight="700" letter-spacing="3">SIGNATURE LOCKUP — OUTLINED</text>
    <text x="40" y="70" fill="#8b968f" font-family="Helvetica, Arial" font-size="13" letter-spacing="1">Ring height sets the scale · subline tracked to 73% · optical left alignment</text>
    <text x="40" y="880" fill="#8b968f" font-family="Helvetica, Arial" font-size="13" letter-spacing="1">SIZE LADDER — 520 / 360 / 260 / 180 px</text>
  </svg>`,
);

await sharp(base).composite(composites).png().toFile(OUT);
console.log('wrote', OUT);
