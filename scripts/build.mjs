import './check-node.mjs';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { works } from '../data/works.ts';
import { PRODUCTION_ORIGIN } from '../lib/site-url.ts';
import { STORE_CATEGORIES } from '../functions/store-catalog.mjs';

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

const [journalData, safariData, storeData] = await Promise.all([
  publicJson('/api/posts'),
  publicJson('/api/safari-groups'),
  publicJson('/api/store/products?limit=48'),
]);
const slugged = (items) =>
  (Array.isArray(items) ? items : []).filter(
    (item) => typeof item?.slug === 'string' && /^[a-z0-9-]{1,120}$/.test(item.slug),
  );
const journalPosts = slugged(journalData?.posts);
const safariGroups = slugged(safariData?.groups).filter((group) => group.status !== 'closed');
const storeProducts = slugged(storeData?.products);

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
  ...storeProducts.map((product) => [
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

// Only store imagery referenced by shipped pages is bundled; the admin picks
// products from the gallery photos or an external URL, so unused mock-up
// renders would just inflate the release.
const storePhotos = path.join(root, 'dist/photos/store');
const referencedStore = new Set();
for (const dir of ['components', 'pages', 'data', 'functions', 'lib']) {
  for (const entry of await readdir(path.join(root, dir), { recursive: true })) {
    if (!/\.(mjs|ts|tsx)$/.test(entry)) continue;
    const text = await readFile(path.join(root, dir, entry), 'utf8');
    for (const match of text.matchAll(/\/photos\/store\/([A-Za-z0-9._-]+)\.jpg/g)) {
      referencedStore.add(match[1]);
    }
  }
}
for (const file of await readdir(storePhotos)) {
  const base = file.replace(/-\d+\.webp$/, '').replace(/\.jpg$/, '');
  if (!referencedStore.has(base)) await rm(path.join(storePhotos, file));
}
// imageSources emits only the 1280 WebP candidate; smaller variants would
// just add release weight without ever being requested.
for (const dir of ['photos', 'photos/store']) {
  for (const file of await readdir(path.join(root, 'dist', dir))) {
    if (file.endsWith('-480.webp') || file.endsWith('-960.webp')) {
      await rm(path.join(root, 'dist', dir, file));
    }
  }
}

// Same for brand exports: only icons used by the document and manifest ship;
// the lockup and watermark masters stay in the repository.
const referencedBrand = new Set();
const brandScan = ['index.html', 'public/site.webmanifest'];
for (const file of brandScan) {
  const text = await readFile(path.join(root, file), 'utf8').catch(() => '');
  for (const match of text.matchAll(/\/brand\/([A-Za-z0-9._-]+)/g)) referencedBrand.add(match[1]);
}
const brandPhotos = path.join(root, 'dist/brand');
for (const file of await readdir(brandPhotos)) {
  if (!referencedBrand.has(file)) await rm(path.join(brandPhotos, file));
}

// Product pages use responsive WebP; keep smaller JPEGs for social cards and legacy clients.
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
