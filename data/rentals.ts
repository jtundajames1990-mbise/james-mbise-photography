export type RentalCategory = "Bodies" | "Lenses";

export type RentalItem = {
  slug: string;
  name: string;
  category: RentalCategory;
  spec: string;
  description: string;
  dailyRate: number;
  deposit: number;
  includes: string[];
  image: string;
};

export const rentalItems: RentalItem[] = [
  {
    slug: "canon-r5",
    name: "Canon EOS R5",
    category: "Bodies",
    spec: "45 MP full frame · 20 fps · animal eye AF",
    description:
      "The body I reach for first on safari. Fast enough for a river crossing, quiet enough for a leopard at rest, and reliable in dust and heat.",
    dailyRate: 55,
    deposit: 900,
    includes: [
      "Body with battery grip",
      "Two LP-E6NH batteries and charger",
      "128 GB CFexpress card",
      "Rain and dust cover",
    ],
    image: "/photos/rental-canon-r5.jpg",
  },
  {
    slug: "sony-a1",
    name: "Sony α1",
    category: "Bodies",
    spec: "50 MP full frame · 30 fps · bird eye AF",
    description:
      "The fastest body in the kit, kept for birds in flight and the migration. Blackout-free viewfinder, deep buffer, and tracking that holds on a fish eagle.",
    dailyRate: 70,
    deposit: 1200,
    includes: [
      "Body with vertical grip",
      "Two NP-FZ100 batteries and charger",
      "128 GB CFexpress Type A card",
      "Rain and dust cover",
    ],
    image: "/photos/rental-sony-a1.jpg",
  },
  {
    slug: "canon-600",
    name: "Canon RF 600mm f/4 L IS",
    category: "Lenses",
    spec: "Super-telephoto prime · 5.5-stop IS",
    description:
      "The long lens for low light and distance — lions at dawn, elephants across a valley. Heavy, so it comes with a gimbal and a bean bag.",
    dailyRate: 95,
    deposit: 2500,
    includes: ["Lens hood and caps", "Gimbal head", "Bean bag", "Hard travel case"],
    image: "/photos/rental-canon-600.jpg",
  },
  {
    slug: "sony-200-600",
    name: "Sony FE 200–600mm G",
    category: "Lenses",
    spec: "Telephoto zoom · OSS · internal zoom",
    description:
      "The most flexible safari lens I own: wide enough for a herd, long enough for a portrait, and it doesn't extend when you zoom — which keeps the dust out.",
    dailyRate: 45,
    deposit: 900,
    includes: ["Lens hood and caps", "Tripod collar", "Soft case"],
    image: "/photos/rental-sony-200600.jpg",
  },
  {
    slug: "sigma-150-600",
    name: "Sigma 150–600mm Sports",
    category: "Lenses",
    spec: "Telephoto zoom · 4-stop OS · weather sealed",
    description:
      "A dependable long zoom for a first safari or a second body. Solid in the dust, quick to focus, and forgiving when the action moves closer than expected.",
    dailyRate: 30,
    deposit: 500,
    includes: ["Lens hood and caps", "Tripod collar", "Adapter for E-mount", "Soft case"],
    image: "/photos/rental-sigma-150600.jpg",
  },
  {
    slug: "teleconverter",
    name: "1.4× teleconverter",
    category: "Lenses",
    spec: "RF and E-mount · 40% more reach",
    description:
      "Adds reach without adding a second long lens. Best on the 600mm and the 200–600mm when the subject stays far away — a cheetah on the horizon, a nest in a thorn tree.",
    dailyRate: 15,
    deposit: 250,
    includes: ["Front and rear caps", "Protective pouch"],
    image: "/photos/rental-teleconverter.jpg",
  },
];

export const rentalCategories = ["All", "Bodies", "Lenses"] as const;
export type RentalFilter = (typeof rentalCategories)[number];

export function getRental(slug: string) {
  return rentalItems.find((item) => item.slug === slug);
}

export function toISODate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function rentalDays(start: string, end: string) {
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 1;
  return Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000));
}

export function rentalQuote(item: RentalItem, days: number) {
  const base = item.dailyRate * days;
  const discount = days >= 7 ? Math.round(base * 0.15) : 0;
  const rental = base - discount;
  return { days, base, discount, rental, deposit: item.deposit, total: rental + item.deposit };
}

export function makeRentalNumber() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  const random = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `RP-${stamp}${random}`;
}
