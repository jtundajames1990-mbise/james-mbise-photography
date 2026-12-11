// Catalogue fixtures for the store smoke tests. They are created through the
// owner API at runtime, so the production bundle and database ship no sample
// inventory.
export const STORE_FIXTURES = [
  {
    slug: "acacia-field-shirt",
    name: "Acacia Field Shirt",
    category: "clothing",
    summary: "Breathable cotton poplin shirt with a discreet printed chest pocket.",
    description:
      "A long-sleeve field shirt in washed cotton poplin, cut loose enough to move in and light enough to dry before the afternoon drive. The chest pocket carries a small print of Ascent, James's giraffe study from Tarangire.",
    price: 98000,
    image: "/photos/store/acacia-field-shirt.jpg",
    gallery: ["/photos/store/acacia-field-shirt.jpg", "/photos/store/acacia-field-shirt-pocket.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 5 },
          { id: "m", label: "M", priceDelta: 0, stock: 8 },
          { id: "l", label: "L", priceDelta: 0, stock: 4 },
          { id: "xl", label: "XL", priceDelta: 5000, stock: 2 },
        ],
      },
      {
        id: "colour",
        label: "Colour",
        options: [
          { id: "sand", label: "Warm sand", priceDelta: 0, stock: 9 },
          { id: "forest", label: "Forest", priceDelta: 0, stock: 6 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-CL-001",
    featured: true,
    status: "active",
  },
  {
    slug: "matriarch-tee",
    name: "Matriarch T-Shirt",
    category: "tshirts",
    summary: "Heavyweight tee with Matriarch printed across the chest.",
    description:
      "A 240 gsm cotton tee with a large chest print of Matriarch, the elephant study from Tarangire. The design features original wildlife photography by James Mbise, printed to order.",
    price: 68000,
    image: "/photos/store/matriarch-tee.jpg",
    gallery: ["/photos/store/matriarch-tee.jpg", "/photos/store/matriarch-tee-white.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 6 },
          { id: "m", label: "M", priceDelta: 0, stock: 10 },
          { id: "l", label: "L", priceDelta: 0, stock: 8 },
          { id: "xl", label: "XL", priceDelta: 4000, stock: 4 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-TS-001",
    featured: true,
    status: "active",
  },
  {
    slug: "crossing-tee",
    name: "The Crossing T-Shirt",
    category: "tshirts",
    summary: "Wide back print of the Mara River crossing.",
    description:
      "A boxy cotton tee with The Crossing printed edge-to-edge across the back, leaving the front clean. The design features original wildlife photography by James Mbise, printed to order.",
    price: 68000,
    image: "/photos/store/crossing-tee.jpg",
    gallery: ["/photos/store/crossing-tee.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 5 },
          { id: "m", label: "M", priceDelta: 0, stock: 9 },
          { id: "l", label: "L", priceDelta: 0, stock: 7 },
          { id: "xl", label: "XL", priceDelta: 4000, stock: 3 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-TS-002",
    featured: false,
    status: "active",
  },
  {
    slug: "leopard-light-tee",
    name: "Leopard Light T-Shirt",
    category: "tshirts",
    summary: "Small left-chest print of Chiaroscuro.",
    description:
      "A light cotton tee with a small left-chest print of Chiaroscuro, the leopard in first light. Quiet enough for town, specific enough for the bush.",
    price: 62000,
    image: "/photos/store/leopard-light-tee.jpg",
    gallery: ["/photos/store/leopard-light-tee.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 4 },
          { id: "m", label: "M", priceDelta: 0, stock: 8 },
          { id: "l", label: "L", priceDelta: 0, stock: 6 },
          { id: "xl", label: "XL", priceDelta: 4000, stock: 2 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-TS-003",
    featured: false,
    status: "active",
  },
  {
    slug: "flamingo-tee",
    name: "Lake Natron T-Shirt",
    category: "tshirts",
    summary: "Undertow printed large across the front.",
    description:
      "A relaxed tee carrying Undertow, the flamingo flock at Lake Natron, across the full front. The design features original wildlife photography by James Mbise, printed to order.",
    price: 68000,
    image: "/photos/store/flamingo-tee.jpg",
    gallery: ["/photos/store/flamingo-tee.jpg", "/photos/store/flamingo-tee-white.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 3 },
          { id: "m", label: "M", priceDelta: 0, stock: 7 },
          { id: "l", label: "L", priceDelta: 0, stock: 5 },
          { id: "xl", label: "XL", priceDelta: 4000, stock: 2 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-TS-004",
    featured: false,
    status: "active",
  },
  {
    slug: "still-water-mug",
    name: "Still Water Mug",
    category: "mugs",
    summary: "Stoneware mug with a wrapped Still Water print.",
    description:
      "A 350 ml stoneware mug with a full-wrap print of Still Water, the Tarangire waterhole at first light. Dishwasher safe. The design features original wildlife photography by James Mbise.",
    price: 38000,
    image: "/photos/store/still-water-mug.jpg",
    gallery: ["/photos/store/still-water-mug.jpg"],
    variants: [],
    stock: 18,
    sku: "JM-MG-001",
    featured: true,
    status: "active",
  },
  {
    slug: "kanga-batik-shirt",
    name: "Kanga Batik Shirt",
    category: "batiki",
    summary: "Boxy camp-collar shirt in screen-printed indigo cotton.",
    description:
      "A short-sleeve camp-collar shirt cut boxy through the body and finished with horn buttons. The indigo cloth carries an ochre and cream pattern adapted from wax-resist batik.",
    price: 95000,
    image: "/photos/store/batik-kanga-shirt.jpg",
    gallery: ["/photos/store/batik-kanga-shirt.jpg"],
    variants: [
      {
        id: "size",
        label: "Size",
        options: [
          { id: "s", label: "S", priceDelta: 0, stock: 6 },
          { id: "m", label: "M", priceDelta: 0, stock: 9 },
          { id: "l", label: "L", priceDelta: 0, stock: 7 },
          { id: "xl", label: "XL", priceDelta: 0, stock: 2 },
        ],
      },
    ],
    stock: 0,
    sku: "JM-BK-001",
    featured: true,
    status: "active",
  },
];
