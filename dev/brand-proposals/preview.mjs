// Renders monogram directions to a single comparison sheet (local design scratch, never published).
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const IVORY = '#F3EBDD';
const CHARCOAL = '#101713';
const CHAMPAGNE = '#C5A46D';
const FOREST = '#12372A';
const DEEP = '#0B0F0D';

// Each concept: a 64x64 mark expressed with a color token for the ink.
const marks = {
  A: (ink) => `
    <path d="M12 47 L21.5 15 L30 30 L38.5 15 L43.5 47 C43.6 52.6 35.4 53.8 31.6 49.4"
      fill="none" stroke="${ink}" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="miter"/>
    <circle cx="38.5" cy="9.2" r="2.2" fill="${CHAMPAGNE}"/>`,
  B: (ink) => `
    <path d="M32 5 A27 27 0 1 1 6.9 45.9" fill="none" stroke="${CHAMPAGNE}"
      stroke-width="1.6" stroke-linecap="round"/>
    <path d="M24.5 44 V16 L32.5 30 L40.5 16 V44" fill="none" stroke="${ink}"
      stroke-width="3.3" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="M24.5 16 V44 C24.5 49.4 17.6 50.6 15.8 46" fill="none" stroke="${ink}"
      stroke-width="3.3" stroke-linecap="round"/>`,
  C: (ink) => `
    <rect x="8.5" y="8.5" width="47" height="47" rx="9" fill="none" stroke="${CHAMPAGNE}"
      stroke-width="1.4" stroke-opacity=".85"/>
    <path d="M26.5 45 V18 L34 30.5 L41.5 18 V45" fill="none" stroke="${ink}"
      stroke-width="3.2" stroke-linecap="butt" stroke-linejoin="miter"/>
    <path d="M18.5 18 V42 C18.5 47.6 12.5 48.6 11 44.2" fill="none" stroke="${ink}"
      stroke-width="3.2" stroke-linecap="round"/>`,
};

const labels = {
  A: ['A — SUMMIT', 'One stroke: twin peaks resolving into a J'],
  B: ['B — ARC', 'Refined arc and ligature of the current mark'],
  C: ['C — SQUARE SEAL', 'Framed ligature, built for app + favicon'],
};

const cells = [];
const colX = [30, 360, 690];
const cellW = 300;
const rowY = [96, 430];
const cellH = 312;

Object.keys(marks).forEach((key, i) => {
  const x = colX[i];
  [0, 1].forEach((r) => {
    const y = rowY[r];
    const dark = r === 0;
    const ink = dark ? IVORY : CHARCOAL;
    const [title, sub] = labels[key];
    cells.push(`
      <g>
        <rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="14"
          fill="${dark ? FOREST : IVORY}" ${dark ? '' : `stroke="${CHARCOAL}" stroke-opacity=".10"`}/>
        <g transform="translate(${x + cellW / 2 - 61} ${y + 46}) scale(1.9)">
          ${marks[key](ink)}
        </g>
        <text x="${x + cellW / 2}" y="${y + 236}" text-anchor="middle"
          font-family="Helvetica, Arial" font-size="13" font-weight="700"
          letter-spacing="2.2" fill="${dark ? IVORY : CHARCOAL}">${title}</text>
        <text x="${x + cellW / 2}" y="${y + 259}" text-anchor="middle"
          font-family="Helvetica, Arial" font-size="10.5"
          fill="${dark ? IVORY : CHARCOAL}" fill-opacity=".62">${sub}</text>
      </g>`);
  });
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1020" height="770" viewBox="0 0 1020 770">
  <rect width="1020" height="770" fill="${DEEP}"/>
  <text x="30" y="44" font-family="Helvetica, Arial" font-size="19" font-weight="700"
    letter-spacing="3" fill="${IVORY}">JAMES MBISE — MONOGRAM DIRECTIONS</text>
  <text x="30" y="70" font-family="Helvetica, Arial" font-size="11.5"
    fill="${IVORY}" fill-opacity=".55">Same mark on forest (dark UI) and ivory (print / light UI). Champagne accent stays fixed.</text>
  ${cells.join('\n')}
</svg>`;

const out = path.join(here, 'monogram-options.png');
await sharp(Buffer.from(svg)).png().toFile(out);
console.log(out);
