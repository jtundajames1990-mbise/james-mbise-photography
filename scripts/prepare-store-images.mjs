// Converts the selected store mock-ups from vibe_images into capped JPEGs in
// public/photos/store. These are product renders, so they carry the copyright
// EXIF fields but no tiled overlay — a watermark would obscure the garment.
// Re-run with --force after replacing a source image.
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "vibe_images");
const OUTPUT = path.join(ROOT, "public/photos/store");
const PHOTO_ROOT = path.join(ROOT, "public/photos");
const RESPONSIVE_WIDTHS = [480, 960, 1280];
const MAX_EDGE = 1280;
const QUALITY = 60;
const SITE = "jamesmbise.photo";

const hero = [["store-hero.jpg", "store-store-hero_1795335366306_8f9876cb.png"]];

const slides = [
  ["hero-clothing.jpg", "hero-clothing_1795348046685_f3507594.png"],
  ["hero-gear.jpg", "hero-gear_1795348075217_3d59a45e.png"],
  ["hero-tshirts.jpg", "hero-tshirts_1795348102562_fb9d5e58.png"],
  ["hero-mugs.jpg", "hero-mugs_1795348128573_251395e2.png"],
  ["hero-bottles.jpg", "hero-bottles_1795348165672_a6a40d5a.png"],
  ["hero-batiki.jpg", "hero-batiki_1795348196613_50557e45.png"],
  ["hero-prints.jpg", "hero-prints_1795348223106_19abfd97.png"],
];

const wide = [
  ["category-clothing.jpg", "store-hero-clothing_1795332839826_926d486a.png"],
  ["category-gear.jpg", "store-hero-gear_1795332860366_9b23c3c1.png"],
  ["category-tshirts.jpg", "store-hero-tshirts_1795332900135_a8912e16.png"],
  ["category-mugs.jpg", "store-hero-mugs_1795332928201_fa749b65.png"],
  ["category-bottles.jpg", "store-hero-bottles_1795332953081_96dbb215.png"],
  ["category-gifts.jpg", "store-product-wild-africa-gift-set_1795334514036_9964cbf4.png"],
];

const batiki = [
  ["category-batiki.jpg", "batiki-category-cover_1795339705721_3b9a9f85.png", "wide"],
  ["category-batiki-banner.jpg", "batiki-category-banner_1795339727280_a1fd9aab.png", "product"],
  ["batik-kanga-shirt.jpg", "batik-kanga-shirt_1795339745165_7f56e99e.png", "product"],
  ["batik-zamani-dress.jpg", "batik-zamani-dress_1795339766447_6b90ffba.png", "product"],
  ["batik-pemba-skirt.jpg", "batik-pemba-skirt_1795339786387_7eda16df.png", "product"],
  ["batik-mwanzo-panel.jpg", "batik-mwanzo-panel_1795339812940_63b36d21.png", "product"],
  ["batik-bahari-scarf.jpg", "batik-bahari-scarf_1795339832955_572e2a63.png", "product"],
  ["batik-tembo-tote.jpg", "batik-tembo-tote_1795339854342_5329b1ae.png", "product"],
  ["batik-zanzibar-cushion.jpg", "batik-zanzibar-cushion_1795339877559_112f801b.png", "product"],
  ["batik-bucket-hat.jpg", "batik-bucket-hat_1795339898673_b5f10dae.png", "product"],
];

const product = [
  ["acacia-field-shirt.jpg", "store-product-acacia-field-shirt_1795335070304_568b1362.png"],
  ["acacia-field-shirt-pocket.jpg", "store-product-acacia-shirt_1795333133506_8f8fde90.png"],
  ["kiboko-cargo-trousers.jpg", "store-product-kiboko-cargo-trousers_1795335109229_111b223f.png"],
  ["kiboko-cargo-trousers-folded.jpg", "store-product-kiboko-trousers_1795333153869_895ae816.png"],
  ["rift-light-jacket.jpg", "store-product-rift-light-jacket_1795335139627_6f128c0a.png"],
  ["tarangire-bucket-hat.jpg", "store-product-tarangire-bucket-hat_1795335159682_3402bec3.png"],
  ["savanna-hoodie.jpg", "store-product-savanna-hoodie_1795335182489_f07d3394.png"],
  ["serengeti-daypack.jpg", "store-product-serengeti-daypack_1795334315176_ea442cf7.png"],
  ["camera-harness-bag.jpg", "store-product-camera-harness-bag_1795334357859_43e8ae51.png"],
  ["acacia-camera-strap.jpg", "store-product-acacia-camera-strap_1795334421146_f2287110.png"],
  ["acacia-camera-strap-coiled.jpg", "store-product-acacia-camera-strap_1795334252013_d1ecfccb.png"],
  ["field-lens-care-kit.jpg", "store-product-field-lens-care-kit_1795334273618_f6f1e530.png"],
  ["matriarch-tee.jpg", "store-product-matriarch-tee_1795335256367_72fa3fbc.png"],
  ["matriarch-tee-white.jpg", "store-product-matriarch-tee_1795333222074_8132d6e1.png"],
  ["crossing-tee.jpg", "store-product-crossing-tee_1795335283652_32358c68.png"],
  ["leopard-light-tee.jpg", "store-product-leopard-light-tee_1795335309570_742557d7.png"],
  ["flamingo-tee.jpg", "store-product-flamingo-tee_1795335336286_f6dac9cf.png"],
  ["flamingo-tee-white.jpg", "store-product-flamingo-tee_1795333448213_6839040e.png"],
  ["still-water-mug.jpg", "store-product-still-water-mug_1795335438806_ba2c4443.png"],
  ["leopard-mug.jpg", "store-product-leopard-mug_1795335464384_ebabcd29.png"],
  ["leopard-mug-wrap.jpg", "store-product-leopard-mug_1795333506820_99c9cda2.png"],
  ["ascent-mug.jpg", "store-product-ascent-mug_1795335504725_b3fd132d.png"],
  ["ascent-mug-white.jpg", "store-product-ascent-mug_1795333537740_a6147926.png"],
  ["rift-insulated-bottle.jpg", "store-product-rift-insulated-bottle_1795334447704_e97f7486.png"],
  ["crossing-steel-bottle.jpg", "store-product-crossing-steel-bottle_1795334477484_da303c1a.png"],
  ["wild-africa-gift-set.jpg", "store-product-wild-africa-gift-set_1795334514036_9964cbf4.png"],
  ["explorer-travel-set.jpg", "store-product-explorer-travel-set_1795334596004_188c1834.png"],
];

async function newerThan(original, preview) {
  try {
    const [a, b] = await Promise.all([stat(original), stat(preview)]);
    return b.mtimeMs >= a.mtimeMs;
  } catch {
    return false;
  }
}

async function prepare(name, file, mode, force) {
  const input = path.join(SOURCE, file);
  const output = path.join(OUTPUT, name);
  if (!force && (await newerThan(input, output))) return null;

  const label = path.parse(name).name;
  const pipeline = sharp(input, { failOn: "error" }).rotate();
  let quality = QUALITY;
  if (mode === "slide") {
    pipeline.resize({ width: 1600, height: 900, fit: "cover", position: sharp.strategy.attention });
    quality = 66;
  } else if (mode === "wide") {
    pipeline.resize({ width: 1200, height: 900, fit: "cover", position: sharp.strategy.attention });
  } else {
    pipeline.resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });
  }

  await pipeline
    .withExif({
      IFD0: {
        Artist: "James Mbise",
        Copyright: "© James Mbise Photographer. All rights reserved.",
        ImageDescription: `Safari Store design preview (${label}) — not for reproduction, redistribution or AI training. ${SITE}`,
      },
    })
    .jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:2:0" })
    .toFile(output);

  const out = await stat(output);
  return out.size;
}

await mkdir(OUTPUT, { recursive: true });
const force = process.argv.includes("--force");
let generated = 0;
let total = 0;

for (const [name, file] of hero) {
  const bytes = await prepare(name, file, "hero", force);
  if (bytes) {
    generated += 1;
    total += bytes;
  }
}
for (const [name, file] of slides) {
  const bytes = await prepare(name, file, "slide", force);
  if (bytes) {
    generated += 1;
    total += bytes;
  }
}
for (const [name, file] of wide) {
  const bytes = await prepare(name, file, "wide", force);
  if (bytes) {
    generated += 1;
    total += bytes;
  }
}
for (const [name, file, mode] of batiki) {
  const bytes = await prepare(name, file, mode, force);
  if (bytes) {
    generated += 1;
    total += bytes;
  }
}
for (const [name, file] of product) {
  const bytes = await prepare(name, file, "product", force);
  if (bytes) {
    generated += 1;
    total += bytes;
  }
}

async function prepareResponsive(force) {
  const files = await readdir(PHOTO_ROOT, { recursive: true });
  let written = 0;
  let bytes = 0;
  for (const relative of files) {
    if (!relative.endsWith(".jpg")) continue;
    const input = path.join(PHOTO_ROOT, relative);
    for (const width of RESPONSIVE_WIDTHS) {
      const output = input.replace(/\.jpg$/, `-${width}.webp`);
      if (!force && (await newerThan(input, output))) continue;
      const webpQuality = relative.includes("/hero-") || !relative.includes("/store/") ? 70 : 60;
      await sharp(input, { failOn: "error" })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .withMetadata({ orientation: 1 })
        .webp({ quality: webpQuality, effort: 6 })
        .toFile(output);
      written += 1;
      bytes += (await stat(output)).size;
    }
  }
  return { written, bytes };
}

const responsive = await prepareResponsive(force);
console.log(
  generated || responsive.written
    ? `store previews: ${generated} written (${Math.round(total / 1024)} KB); responsive images: ${responsive.written} written (${Math.round(responsive.bytes / 1024)} KB)`
    : "store previews and responsive images up to date",
);
