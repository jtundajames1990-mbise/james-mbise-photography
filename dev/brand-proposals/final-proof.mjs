// Proof sheet built from the real files in public/brand.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '../../public/brand');
const IVORY = '#F3EBDD';
const FOREST = '#12372A';
const DEEP = '#0B0F0D';

const base = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="440" viewBox="0 0 1120 440">
  <rect width="1120" height="440" fill="${DEEP}"/>
  <text x="40" y="42" font-family="Helvetica, Arial" font-size="17" font-weight="700" letter-spacing="2.6" fill="${IVORY}">FINAL ASSETS — JAMES MBISE / MONOGRAM</text>
  <text x="40" y="66" font-family="Helvetica, Arial" font-size="11.5" fill="${IVORY}" fill-opacity=".55">Rendered from the files now in public/brand.</text>
  <rect x="40" y="86" width="250" height="300" rx="14" fill="${FOREST}"/>
  <rect x="310" y="86" width="250" height="300" rx="14" fill="${IVORY}"/>
  <rect x="580" y="86" width="250" height="300" rx="14" fill="${FOREST}"/>
  <rect x="850" y="86" width="250" height="300" rx="14" fill="${FOREST}"/>
  <text x="165" y="372" text-anchor="middle" font-family="Helvetica, Arial" font-size="10.5" letter-spacing="1.6" fill="${IVORY}" fill-opacity=".6">MONOGRAM · LIGHT INK</text>
  <text x="435" y="372" text-anchor="middle" font-family="Helvetica, Arial" font-size="10.5" letter-spacing="1.6" fill="#101713" fill-opacity=".6">MONOGRAM · DARK INK</text>
  <text x="705" y="372" text-anchor="middle" font-family="Helvetica, Arial" font-size="10.5" letter-spacing="1.6" fill="${IVORY}" fill-opacity=".6">FAVICON</text>
  <text x="975" y="372" text-anchor="middle" font-family="Helvetica, Arial" font-size="10.5" letter-spacing="1.6" fill="${IVORY}" fill-opacity=".6">SOCIAL / APP ICON</text>
</svg>`;

const svg = (f) => readFile(path.join(brand, f));
const layers = [
  { input: await sharp(await svg('jm-monogram-light.svg')).resize(210, 210).png().toBuffer(), left: 60, top: 131 },
  { input: await sharp(await svg('jm-monogram-dark.svg')).resize(210, 210).png().toBuffer(), left: 330, top: 131 },
  { input: await sharp(await svg('jm-favicon.svg')).resize(132, 132).png().toBuffer(), left: 639, top: 170 },
  { input: await sharp(path.join(brand, 'jm-social-icon-180.png')).resize(168, 168).toBuffer(), left: 891, top: 152 },
];

const out = path.join(here, 'final-proof.png');
await sharp(Buffer.from(base)).composite(layers).png().toFile(out);
console.log(out);
