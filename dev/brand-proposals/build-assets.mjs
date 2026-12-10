// Generates the full brand asset set from one geometry definition.
// Run: node dev/brand-proposals/build-assets.mjs
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '../../public/brand');

const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';

// Sunrise dome around the JM signet.
const ARC = 'M11.82 44.26A22.88 22.88 0 1 1 52.18 44.26';
const HORIZON = 'M12.62 44.26H51.38';
const M_GLYPH = 'M28.75 35.42V14.96l6.98 11.9L42.7 14.96v20.46';
const J_HOOK = 'M28.75 35.42c0 5.02-6.51 6.14-8.18 2.05';

const mark = ({ ink, arc = CHAMPAGNE, weight = 3, ring = 1.6 }) => `
    <path d="${ARC}" fill="none" stroke="${arc}" stroke-width="${ring}" stroke-linecap="round"/>
    <path d="${HORIZON}" fill="none" stroke="${arc}" stroke-width="${ring}" stroke-linecap="round"/>
    <path d="${M_GLYPH}" fill="none" stroke="${ink}" stroke-width="${weight}" stroke-linecap="butt" stroke-linejoin="round"/>
    <path d="${J_HOOK}" fill="none" stroke="${ink}" stroke-width="${weight}" stroke-linecap="round"/>`;

const monogram = (ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">${mark({ ink })}
</svg>
`;

const wordmark = (ink, subOpacity) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 96" fill="none">
  <g transform="translate(4 4)">${mark({ ink })}
  </g>
  <text x="106" y="49" fill="${ink}" font-family="'Cormorant Garamond', Georgia, serif" font-size="35" font-weight="600" letter-spacing="3.2">JAMES MBISE</text>
  <text x="108" y="72" fill="${ink}" opacity="${subOpacity}" font-family="Manrope, Arial, sans-serif" font-size="10" font-weight="500" letter-spacing="5.4">PHOTOGRAPHER</text>
</svg>
`;

const watermark = (ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 96" fill="none">
  <g transform="translate(4 4)">${mark({ ink, arc: ink })}
  </g>
  <text x="106" y="48" fill="${ink}" font-family="'Cormorant Garamond', Georgia, serif" font-size="33" font-weight="600" letter-spacing="3">JAMES MBISE</text>
  <text x="108" y="71" fill="${ink}" opacity=".72" font-family="Manrope, Arial, sans-serif" font-size="10" font-weight="500" letter-spacing="5.2">PHOTOGRAPHER</text>
</svg>
`;

const favicon = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="12" fill="${FOREST}"/>
  <g transform="translate(7 7) scale(0.78125)">${mark({ ink: IVORY, weight: 4.1, ring: 2.05 })}
  </g>
</svg>
`;

const social512 = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="72" fill="${FOREST}"/>
  <rect x="24" y="24" width="464" height="464" rx="56" fill="none" stroke="${CHAMPAGNE}" stroke-opacity=".42" stroke-width="3"/>
  <g transform="translate(128 128) scale(4)">${mark({ ink: IVORY, weight: 3, ring: 1.6 })}
  </g>
</svg>
`;

const files = {
  'jm-monogram-light.svg': monogram(IVORY),
  'jm-monogram-dark.svg': monogram(CHARCOAL),
  'james-mbise-wordmark-light.svg': wordmark(IVORY, '.68'),
  'james-mbise-wordmark-dark.svg': wordmark(CHARCOAL, '.68'),
  'jm-watermark-light.svg': watermark(IVORY),
  'jm-watermark-dark.svg': watermark(CHARCOAL),
  'jm-favicon.svg': favicon(),
  'jm-social-icon.svg': social512(),
};

for (const [name, svg] of Object.entries(files)) {
  await writeFile(path.join(brand, name), svg);
}

const social = Buffer.from(files['jm-social-icon.svg']);
await sharp(social).resize(512, 512).png().toFile(path.join(brand, 'jm-social-icon.png'));
await sharp(social).resize(180, 180).png().toFile(path.join(brand, 'jm-social-icon-180.png'));

console.log('wrote', Object.keys(files).length, 'svg + 2 png to', brand);
