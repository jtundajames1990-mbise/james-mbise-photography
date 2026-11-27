import './check-node.mjs';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { works } from '../data/works.ts';
import { DEMO_PRODUCTS, STORE_CATEGORIES } from '../functions/store-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://james-photography-8twh6hazued.qoder.website';
const lastmod = new Date().toISOString().slice(0, 10);
const routes = [
  ['/', 1.0],
  ['/work', 0.9],
  ['/shop', 0.9],
  ['/journal', 0.7],
  ['/safaris', 0.7],
  ['/rentals', 0.7],
  ['/about', 0.6],
  ['/contact', 0.6],
  ['/licensing', 0.5],
  ['/safari-store', 0.9],
  ['/safari-store/collections', 0.8],
  ['/safari-store/shipping-returns', 0.5],
  ...works.map((work) => [`/shop/${work.slug}`, 0.8]),
  ...STORE_CATEGORIES.map((category) => [`/safari-store/category/${category.key}`, 0.8]),
  ...DEMO_PRODUCTS.filter((product) => product.status !== 'draft').map((product) => [
    `/safari-store/product/${product.slug}`,
    0.7,
  ]),
];
const uniqueRoutes = [...new Map(routes.map(([route, priority]) => [route, priority])).entries()];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${uniqueRoutes
  .map(
    ([route, priority]) =>
      `  <url><loc>${site}${route}</loc><lastmod>${lastmod}</lastmod><priority>${priority}</priority></url>`,
  )
  .join('\n')}
</urlset>
`;
await writeFile(path.join(root, 'public/sitemap.xml'), sitemap);

// Set this before importing Vite: the desktop terminal can inherit development mode.
process.env.NODE_ENV = 'production';
const { build } = await import('vite');
await build({ mode: 'production' });

// Product pages use responsive WebP; keep smaller JPEGs for social cards and legacy clients.
const storePhotos = path.join(root, 'dist/photos/store');
for (const file of await readdir(storePhotos)) {
  if (!file.endsWith('.jpg') || file.startsWith('hero-') || file.startsWith('category-') || file === 'store-hero.jpg') continue;
  const imagePath = path.join(storePhotos, file);
  const optimized = await sharp(imagePath)
    .rotate()
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .withMetadata()
    .jpeg({ quality: 50, mozjpeg: true, chromaSubsampling: '4:2:0' })
    .toBuffer();
  await writeFile(imagePath, optimized);
}
