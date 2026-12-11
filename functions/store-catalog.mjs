// Safari Store taxonomy and shipping defaults.
// Product inventory lives in the store_products table; nothing here is stock.

export const STORE_CATEGORIES = [
  {
    key: 'clothing',
    name: 'Safari Clothing',
    blurb: 'Field shirts, cargo trousers, light jackets and hats built for long days in the bush.',
    image: '/photos/store/category-clothing.jpg',
  },
  {
    key: 'gear',
    name: 'Safari Gear & Accessories',
    blurb: 'Packs, camera carry and small field tools chosen for dust, heat and long drives.',
    image: '/photos/store/category-gear.jpg',
  },
  {
    key: 'tshirts',
    name: 'Wildlife Photography T-Shirts',
    blurb: 'Heavyweight cotton tees printed with original Tanzanian wildlife photographs.',
    image: '/photos/store/category-tshirts.jpg',
  },
  {
    key: 'mugs',
    name: 'Wildlife Mugs',
    blurb: 'Stoneware mugs carrying a quiet piece of the bush to your morning.',
    image: '/photos/store/category-mugs.jpg',
  },
  {
    key: 'bottles',
    name: 'Safari Water Bottles',
    blurb: 'Reusable insulated bottles for game drives, walks and camp mornings.',
    image: '/photos/store/category-bottles.jpg',
  },
  {
    key: 'gifts',
    name: 'Exclusive Collections',
    blurb: 'Limited gift sets and paired editions made to travel well.',
    image: '/photos/store/category-gifts.jpg',
  },
  {
    key: 'batiki',
    name: 'African Batiki',
    blurb: 'Batik-inspired shirts, wrap pieces and home textiles in indigo, ochre and clay.',
    image: '/photos/store/category-batiki.jpg',
    banner: '/photos/store/category-batiki-banner.jpg',
    story:
      'Pattern has always travelled in East Africa — stamped, painted and dyed onto cloth, then worn as a record of place. This collection gathers batik-inspired shirts, wrap pieces and textiles in indigo, ochre and clay, cut for everyday wear. Every listing names its process: some pieces are hand-dyed wax-resist cotton, others are machine-printed.',
  },
];

export const DEFAULT_SHIPPING_ZONES = [
  {
    name: 'Arusha & Kilimanjaro — local delivery',
    countries: ['Tanzania'],
    fee: 5000,
    free_over: 300000,
    estimate: '1–2 working days (estimated)',
    active: true,
    sort_order: 1,
  },
  {
    name: 'Tanzania — other regions',
    countries: ['Tanzania'],
    fee: 12000,
    free_over: 500000,
    estimate: '2–4 working days (estimated)',
    active: true,
    sort_order: 2,
  },
  {
    name: 'East Africa',
    countries: ['Kenya', 'Uganda', 'Rwanda', 'Burundi'],
    fee: 45000,
    free_over: null,
    estimate: '5–9 working days (estimated)',
    active: true,
    sort_order: 3,
  },
  {
    name: 'International',
    countries: [
      'United Kingdom', 'Ireland', 'Germany', 'France', 'Netherlands', 'Belgium',
      'Spain', 'Portugal', 'Italy', 'Switzerland', 'Austria', 'Sweden', 'Norway',
      'Denmark', 'Finland', 'Poland', 'Czechia', 'United States', 'Canada',
      'Australia', 'New Zealand', 'Japan', 'Singapore', 'United Arab Emirates',
      'South Africa',
    ],
    fee: 120000,
    free_over: null,
    estimate: '10–16 working days (estimated)',
    active: true,
    sort_order: 4,
  },
];
