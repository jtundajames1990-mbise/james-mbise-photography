export type Category = "Wildlife" | "Birds" | "Landscapes";

export type Work = {
  slug: string;
  title: string;
  year: number;
  location: string;
  category: Category;
  orientation: "landscape" | "portrait";
  image: string;
  blurb: string;
  featured?: boolean;
};

export const works: Work[] = [
  {
    slug: "still-water",
    title: "Still Water",
    year: 2024,
    location: "Tarangire National Park, Tanzania",
    category: "Wildlife",
    orientation: "landscape",
    image: "/photos/james-still-water.jpg",
    blurb:
      "At first light a breeding herd comes down to the same waterhole it has used for years. The dry season makes everyone patient — the elephants, and the photographer.",
    featured: true,
  },
  {
    slug: "north-ridge",
    title: "The Rift Wall",
    year: 2025,
    location: "Lake Manyara, Tanzania",
    category: "Landscapes",
    orientation: "landscape",
    image: "/photos/james-north-ridge.jpg",
    blurb:
      "The escarpment holds the evening light while a herd of elephants crosses the flats below. I waited three evenings for the haze to fall exactly like this.",
    featured: true,
  },
  {
    slug: "the-crossing",
    title: "The Crossing",
    year: 2025,
    location: "Mara River, Serengeti",
    category: "Wildlife",
    orientation: "landscape",
    image: "/photos/james-the-crossing.jpg",
    blurb:
      "The migration gathers at the bank for an hour, then commits. Dust, spray, and the sound of ten thousand hooves — over in minutes, remembered for years.",
    featured: true,
  },
  {
    slug: "atlas",
    title: "Matriarch",
    year: 2024,
    location: "Tarangire National Park, Tanzania",
    category: "Wildlife",
    orientation: "portrait",
    image: "/photos/james-atlas.jpg",
    blurb:
      "She walked out of the bush and stood in the last light, close enough that I could count the scars. Older than any elephant I have photographed.",
  },
  {
    slug: "undertow",
    title: "Undertow",
    year: 2023,
    location: "Lake Natron, Tanzania",
    category: "Birds",
    orientation: "landscape",
    image: "/photos/james-undertow.jpg",
    blurb:
      "Tens of thousands of lesser flamingos feeding in the soda shallows at dawn, the mountain behind them still blue with shadow.",
    featured: true,
  },
  {
    slug: "chiaroscuro",
    title: "Chiaroscuro",
    year: 2024,
    location: "Serengeti National Park, Tanzania",
    category: "Wildlife",
    orientation: "portrait",
    image: "/photos/james-chiaroscuro.jpg",
    blurb:
      "A leopard in an acacia at first light — half in shadow, half in gold. I switched the engine off and let the light do the work.",
  },
  {
    slug: "dunes",
    title: "Dust",
    year: 2023,
    location: "Serengeti National Park, Tanzania",
    category: "Wildlife",
    orientation: "landscape",
    image: "/photos/james-dunes.jpg",
    blurb:
      "A family of elephants walking into the sunset, dust catching the last light. The title was the easiest decision of the trip.",
  },
  {
    slug: "ascent",
    title: "Ascent",
    year: 2025,
    location: "Tarangire National Park, Tanzania",
    category: "Wildlife",
    orientation: "portrait",
    image: "/photos/james-ascent.jpg",
    blurb:
      "A Maasai giraffe reaching for the top of an acacia, neck against the evening sky. It fed for ten minutes; I made four frames.",
  },
  {
    slug: "harvest",
    title: "The Catch",
    year: 2024,
    location: "Lake Manyara, Tanzania",
    category: "Birds",
    orientation: "landscape",
    image: "/photos/james-harvest.jpg",
    blurb:
      "An African fish eagle takes a tilapia from the shallows. One frame out of forty — and the only one that kept the water intact.",
  },
  {
    slug: "silence",
    title: "Silence",
    year: 2023,
    location: "Ngorongoro Conservation Area, Tanzania",
    category: "Wildlife",
    orientation: "portrait",
    image: "/photos/james-silence.jpg",
    blurb:
      "A lioness resting in golden grass at the end of a long night. She opened her eyes once, looked through me, and went back to sleep.",
  },
];

export type SizeKey = "S" | "M" | "L";
export type FrameKey = "none" | "black" | "white";

export const sizes: { key: SizeKey; label: string; dimensions: string; price: number }[] = [
  { key: "S", label: "Small", dimensions: "30 × 40 cm", price: 120 },
  { key: "M", label: "Medium", dimensions: "50 × 70 cm", price: 190 },
  { key: "L", label: "Large", dimensions: "70 × 100 cm", price: 320 },
];

export const frames: { key: FrameKey; label: string; price: number }[] = [
  { key: "none", label: "Unframed", price: 0 },
  { key: "black", label: "Black oak", price: 140 },
  { key: "white", label: "White oak", price: 140 },
];

export const FREE_SHIPPING_THRESHOLD = 300;
export const SHIPPING_FLAT = 18;

export function getWork(slug: string) {
  return works.find((work) => work.slug === resolveWorkSlug(slug));
}

// Renaming a work's slug would silently retire every QR code, bookmark and
// shared link pointing at the old address. Add `"old-slug": "new-slug"` here
// whenever a slug changes and the previous address keeps resolving.
export const workSlugAliases: Record<string, string> = {};

export function resolveWorkSlug(slug: string) {
  return workSlugAliases[slug] ?? slug;
}

export function getSize(key: SizeKey) {
  return sizes.find((size) => size.key === key)!;
}

export function getFrame(key: FrameKey) {
  return frames.find((frame) => frame.key === key)!;
}

export function unitPrice(size: SizeKey, frame: FrameKey) {
  return getSize(size).price + getFrame(frame).price;
}

export function lineKey(workId: string, size: SizeKey, frame: FrameKey) {
  return `${workId}:${size}:${frame}`;
}

export function shippingFor(subtotal: number) {
  if (subtotal <= 0) return 0;
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FLAT;
}

export const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
