import './check-node.mjs';
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { works } from '../data/works.ts';
import { PRODUCTION_ORIGIN } from '../lib/site-url.ts';
import { DEMO_PRODUCTS, STORE_CATEGORIES } from '../functions/store-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Same origin the QR codes encode, so sitemap and scanned links cannot drift.
const site = process.env.VITE_SITE_URL?.replace(/\/+$/, '') || PRODUCTION_ORIGIN;
const lastmod = new Date().toISOString().slice(0, 10);

const xmlEscape = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

// Image entries let image search index the actual artwork behind each page.
const imageEntries = (items) =>
  items
    .filter((item) => typeof item.image === 'string' && item.image.startsWith('/photos/'))
    .map((item) => ({ loc: `${site}${item.image}`, title: item.title || item.name }));

// Published journal notes and safari departures are database rows, so they are
// read from the public API at build time. An offline build still produces a
// valid sitemap for the static routes.
async function publicJson(pathname) {
  try {
    const response = await fetch(`${site}/functions/v1/app${pathname}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

const [journalData, safariData] = await Promise.all([
  publicJson('/api/posts'),
  publicJson('/api/safari-groups'),
]);
const slugged = (items) =>
  (Array.isArray(items) ? items : []).filter(
    (item) => typeof item?.slug === 'string' && /^[a-z0-9-]{1,120}$/.test(item.slug),
  );
const journalPosts = slugged(journalData?.posts);
const safariGroups = slugged(safariData?.groups).filter((group) => group.status !== 'closed');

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
  ...works.map((work) => [`/shop/${work.slug}`, 0.8, undefined, imageEntries([work])]),
  ...journalPosts.map((post) => [
    `/journal/${post.slug}`,
    0.7,
    (post.published_at || post.created_at || '').slice(0, 10) || lastmod,
  ]),
  ...safariGroups.map((group) => [`/safaris/${group.slug}`, 0.7]),
  ...STORE_CATEGORIES.map((category) => [`/safari-store/category/${category.key}`, 0.8]),
  ...DEMO_PRODUCTS.filter((product) => product.status !== 'draft').map((product) => [
    `/safari-store/product/${product.slug}`,
    0.7,
    undefined,
    imageEntries([product]),
  ]),
];
const uniqueRoutes = [
  ...new Map(routes.map(([route, priority, mod, images]) => [route, [priority, mod, images]])).entries(),
].map(([route, [priority, mod, images]]) => [route, priority, mod, images]);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.sitemaps.org/schemas/sitemap-image/1.1">
${uniqueRoutes
  .map(([route, priority, mod, images]) => {
    const imageMarkup = (images || [])
      .map(
        (image) =>
          `<image:image><image:loc>${xmlEscape(image.loc)}</image:loc>${
            image.title ? `<image:title>${xmlEscape(image.title)}</image:title>` : ''
          }</image:image>`,
      )
      .join('');
    return `  <url><loc>${xmlEscape(site + route)}</loc><lastmod>${mod || lastmod}</lastmod><priority>${priority}</priority>${imageMarkup}</url>`;
  })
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
