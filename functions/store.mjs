// Safari Store business API. Prices, stock, discounts and shipping are always
// recomputed here from the catalogue; the browser only sends slugs and choices.
import {
  STORE_CATEGORIES,
  DEMO_PRODUCTS,
  DEFAULT_SHIPPING_ZONES,
} from './store-catalog.mjs';

const PRODUCT_COLS =
  'id,slug,name,category,summary,description,price_tzs,compare_at_tzs,image,gallery,variants,stock,sku,featured,demo,status,design_id,created_at,updated_at';
const ORDER_COLS =
  'id,order_number,customer_name,email,phone,country,region,city,address,notes,items,subtotal,shipping,discount_code,discount_total,total,currency,shipping_zone,shipping_estimate,payment_method,payment_status,status,stock_committed,payment_reference,created_at,updated_at';
const ZONE_COLS = 'id,name,countries,fee,free_over,estimate,active,sort_order,created_at,updated_at';
const DISCOUNT_COLS = 'id,code,kind,amount,min_subtotal,max_uses,uses,active,expires_at,created_at,updated_at';
const DESIGN_COLS = 'id,name,subject,collection,photograph,placements,status,notes,created_at,updated_at';

const CATEGORY_KEYS = STORE_CATEGORIES.map((category) => category.key);
const PRODUCT_STATUSES = ['draft', 'active', 'archived'];
const ORDER_STATUSES = [
  'pending', 'awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded',
];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];
const OPEN_STATUSES = ['pending', 'awaiting_payment', 'paid', 'processing'];
const PAYMENT_METHODS = ['mpesa', 'tigopesa', 'airtel', 'card', 'bank'];
const DESIGN_STATUSES = ['draft', 'active', 'archived'];
const PLACEMENTS = ['Chest print', 'Full front', 'Full back', 'Sleeve', 'Mug wrap', 'Bottle wrap', 'Pocket', 'Lining'];

const slugifyId = (value) =>
  String(value || '').toLowerCase().normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);

export function storeApplication(deps) {
  const {
    db, requireAdmin, fail, rows, now, text, optionalText, emailOf, phoneOf,
    integerOf, imageOf, uniqueSlug, addNotification, upsertContact, input,
  } = deps;

  const publicCache = new Map();
  async function cachedPublic(key, ttlMs, loader) {
    const cached = publicCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.promise || cached.value;
    const promise = loader();
    publicCache.set(key, { promise, expires: Date.now() + ttlMs });
    try {
      const value = await promise;
      if (publicCache.get(key)?.promise === promise) {
        publicCache.set(key, { value, expires: Date.now() + ttlMs });
      }
      return value;
    } catch (error) {
      if (publicCache.get(key)?.promise === promise) publicCache.delete(key);
      throw error;
    }
  }

  const today = () => new Date().toISOString().slice(0, 10);
  const randomCode = (length) => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  };
  const publicImage = (value) => {
    const image = optionalText(value, 500);
    return image && /^(https:\/\/|\/photos\/|\/uploads\/)[^\s]+$/.test(image) ? image : null;
  };
  const selectionEntries = (selections) => {
    if (!selections || typeof selections !== 'object' || Array.isArray(selections)) return [];
    return Object.entries(selections)
      .filter(([groupId, optionId]) => groupId && typeof optionId === 'string' && optionId)
      .sort(([left], [right]) => left.localeCompare(right));
  };
  const variantReservationKey = (slug, groupId, optionId) => JSON.stringify([slug, groupId, optionId]);

  // ---- catalogue ---------------------------------------------------------
  async function liveProducts() {
    return rows(await db.from('store_products').select(PRODUCT_COLS).limit(1000)) || [];
  }

  // Renaming a product must not retire the QR codes and bookmarks printed
  // against its previous address, so each rename leaves a forward pointer.
  async function resolveProductSlug(slug) {
    let current = slug;
    for (let hop = 0; hop < 5; hop += 1) {
      const found = rows(await db.from('store_slug_aliases').select('new_slug').eq('old_slug', current).limit(1));
      const next = found?.[0]?.new_slug;
      if (!next || next === current) break;
      current = next;
    }
    return current === slug ? null : current;
  }

  async function reservationMap(useCache = true) {
    const load = async () => {
      const orders = rows(await db.from('store_orders').select('status,stock_committed,items').limit(500)) || [];
      const reserved = new Map();
      for (const order of orders) {
        if (order.stock_committed || !OPEN_STATUSES.includes(order.status)) continue;
        for (const item of Array.isArray(order.items) ? order.items : []) {
          if (!item || typeof item.slug !== 'string') continue;
          const qty = Number(item.qty) || 0;
          reserved.set(item.slug, (reserved.get(item.slug) || 0) + qty);
          for (const [groupId, optionId] of selectionEntries(item.selections)) {
            const key = variantReservationKey(item.slug, groupId, optionId);
            reserved.set(key, (reserved.get(key) || 0) + qty);
          }
        }
      }
      return reserved;
    };
    return useCache ? cachedPublic('reservations', 5000, load) : load();
  }

  async function catalog(useCache = true) {
    const load = async () => {
      const live = await liveProducts();
      const source = live.length
        ? live
        : DEMO_PRODUCTS.map((product) => ({ id: `demo:${product.slug}`, ...product }));
      return { products: source, live: live.length > 0 };
    };
    return useCache ? cachedPublic('catalogue', 15000, load) : load();
  }

  function minimumStock(product) {
    if (!Array.isArray(product.variants) || product.variants.length === 0) return product.stock;
    let minimum = Infinity;
    for (const group of product.variants) {
      for (const option of group.options || []) minimum = Math.min(minimum, option.stock);
    }
    return Number.isFinite(minimum) ? minimum : 0;
  }

  function publicProduct(product, reserved = new Map()) {
    const productHeld = reserved.get(product.slug) || 0;
    const variants = (Array.isArray(product.variants) ? product.variants : []).map((group) => ({
      id: group.id,
      label: group.label,
      options: (group.options || []).map((option) => {
        const held = reserved.get(variantReservationKey(product.slug, group.id, option.id)) || 0;
        return {
          id: option.id,
          label: option.label,
          priceDelta: option.priceDelta,
          stock: Math.max(0, option.stock - held),
        };
      }),
    }));
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      category: product.category,
      summary: product.summary,
      description: product.description,
      price: product.price_tzs,
      compareAt: product.compare_at_tzs ?? null,
      image: product.image,
      gallery: Array.isArray(product.gallery) ? product.gallery : [],
      variants,
      stock: variants.length ? minimumStock({ variants }) : Math.max(0, product.stock - productHeld),
      sku: product.sku,
      featured: product.featured === true,
      demo: product.demo === true,
      status: product.status,
      designId: product.design_id || null,
      createdAt: product.created_at,
      updatedAt: product.updated_at,
    };
  }

  function selectionStock(product, selections) {
    const chosen = selections && typeof selections === 'object' ? selections : {};
    if (!Array.isArray(product.variants) || product.variants.length === 0) {
      return {
        stock: product.stock,
        priceDelta: 0,
        labels: [],
        selections: {},
        stockByVariant: [[product.slug, product.stock]],
      };
    }
    let stock = Infinity;
    let priceDelta = 0;
    const labels = [];
    const canonical = {};
    const stockByVariant = [];
    for (const group of product.variants) {
      const option = (group.options || []).find((item) => item.id === chosen[group.id]);
      if (!option) return null;
      canonical[group.id] = option.id;
      stock = Math.min(stock, option.stock);
      stockByVariant.push([variantReservationKey(product.slug, group.id, option.id), option.stock]);
      priceDelta += Number(option.priceDelta) || 0;
      labels.push(option.label);
    }
    return { stock: Number.isFinite(stock) ? stock : 0, priceDelta, labels, selections: canonical, stockByVariant };
  }

  function unitPrice(product, selections) {
    const match = selectionStock(product, selections);
    if (!match) return null;
    return product.price_tzs + match.priceDelta;
  }

  async function shippingZones(includeInactive = false, useCache = true) {
    const load = async () => {
      const stored = rows(await db.from('store_shipping_zones').select(ZONE_COLS).order('sort_order', { ascending: true }).limit(100)) || [];
      if (stored.length) {
        return stored
          .filter((zone) => includeInactive || zone.active)
          .map((zone) => ({
            id: zone.id,
            name: zone.name,
            countries: Array.isArray(zone.countries) ? zone.countries : [],
            fee: zone.fee,
            freeOver: zone.free_over,
            estimate: zone.estimate,
            active: zone.active,
            sortOrder: zone.sort_order,
          }));
      }
      return DEFAULT_SHIPPING_ZONES
        .filter((zone) => includeInactive || zone.active)
        .map((zone, index) => ({
          id: `default:${index + 1}`,
          name: zone.name,
          countries: zone.countries,
          fee: zone.fee,
          freeOver: zone.free_over,
          estimate: zone.estimate,
          active: zone.active,
          sortOrder: zone.sort_order,
        }));
    };
    return useCache ? cachedPublic(includeInactive ? 'shipping:admin' : 'shipping', 30000, load) : load();
  }

  function countryOptions(zones) {
    const set = new Set();
    for (const zone of zones) {
      for (const country of zone.countries) set.add(country);
    }
    set.add('Tanzania');
    return [...set].sort((a, b) => a.localeCompare(b));
  }

  async function discountFor(code, subtotal) {
    if (!code) return { discount: 0, record: null };
    const found = rows(await db.from('store_discounts')
      .select(DISCOUNT_COLS).eq('code', code).limit(1)) || [];
    const record = found[0];
    if (!record || !record.active) fail('discount_invalid', 400);
    if (record.expires_at && record.expires_at < today()) fail('discount_invalid', 400);
    if (record.max_uses !== null && record.max_uses !== undefined && record.uses >= record.max_uses) {
      fail('discount_invalid', 400);
    }
    if (subtotal < record.min_subtotal) fail('discount_invalid', 400);
    const raw = record.kind === 'percent'
      ? Math.floor((subtotal * record.amount) / 100)
      : record.amount;
    return { discount: Math.max(0, Math.min(subtotal, raw)), record };
  }

  async function makeOrderNumber() {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = `SS-${randomCode(6)}`;
      const found = rows(await db.from('store_orders')
        .select('id').eq('order_number', candidate).limit(1));
      if (!found?.length) return candidate;
    }
    fail('store_unavailable', 503);
  }

  function outOrder(order) {
    return {
      id: order.id,
      number: order.order_number,
      placedAt: order.created_at,
      status: order.status,
      paymentStatus: order.payment_status,
      paymentMethod: order.payment_method,
      paymentReference: order.payment_reference || null,
      customer: {
        name: order.customer_name,
        email: order.email,
        phone: order.phone,
        country: order.country,
        region: order.region || '',
        city: order.city,
        address: order.address,
        notes: order.notes || '',
      },
      items: Array.isArray(order.items) ? order.items : [],
      subtotal: order.subtotal,
      shipping: order.shipping,
      discountCode: order.discount_code || null,
      discountTotal: order.discount_total || 0,
      total: order.total,
      currency: order.currency,
      shippingZone: order.shipping_zone,
      shippingEstimate: order.shipping_estimate || '',
      stockCommitted: order.stock_committed === true,
      updatedAt: order.updated_at,
    };
  }

  // ---- admin product helpers --------------------------------------------
  function parseVariants(value) {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > 3) return null;
    const groups = [];
    for (const rawGroup of value) {
      const id = slugifyId(rawGroup?.id);
      const label = text(rawGroup?.label, 1, 40);
      if (!id || !label || !Array.isArray(rawGroup?.options) || rawGroup.options.length < 1 || rawGroup.options.length > 10) return null;
      if (groups.some((group) => group.id === id)) return null;
      const options = [];
      for (const rawOption of rawGroup.options) {
        const optionId = slugifyId(rawOption?.id);
        const optionLabel = text(rawOption?.label, 1, 40);
        const priceDelta = integerOf(rawOption?.priceDelta ?? 0, 0, 10000000);
        const stock = integerOf(rawOption?.stock ?? 0, 0, 9999);
        if (!optionId || !optionLabel || priceDelta === null || stock === null) return null;
        if (options.some((option) => option.id === optionId)) return null;
        options.push({ id: optionId, label: optionLabel, priceDelta, stock });
      }
      groups.push({ id, label, options });
    }
    return groups;
  }

  function parseGallery(value, fallback) {
    const list = Array.isArray(value) ? value : [];
    const cleaned = [];
    for (const entry of list.slice(0, 6)) {
      const image = publicImage(entry);
      if (!image) return null;
      if (!cleaned.includes(image)) cleaned.push(image);
    }
    if (fallback && !cleaned.includes(fallback)) cleaned.unshift(fallback);
    return cleaned.length ? cleaned : [fallback].filter(Boolean);
  }

  async function productRecord(body, current = null) {
    const record = {};
    if (body.name !== undefined || !current) {
      const name = text(body.name, 2, 120);
      if (!name) return null;
      record.name = name;
    }
    if (body.category !== undefined || !current) {
      if (!CATEGORY_KEYS.includes(body.category)) return null;
      record.category = body.category;
    }
    if (body.summary !== undefined || !current) {
      const summary = text(body.summary, 10, 300);
      if (!summary) return null;
      record.summary = summary;
    }
    if (body.description !== undefined || !current) {
      const description = text(body.description, 20, 6000);
      if (!description) return null;
      record.description = description;
    }
    if (body.price !== undefined || !current) {
      const price = integerOf(body.price, 1000, 100000000);
      if (price === null) return null;
      record.price_tzs = price;
    }
    if (body.compareAt !== undefined) {
      record.compare_at_tzs = body.compareAt === null || body.compareAt === ''
        ? null
        : integerOf(body.compareAt, 1000, 100000000);
      if (body.compareAt !== null && body.compareAt !== '' && record.compare_at_tzs === null) return null;
    }
    if (body.image !== undefined || !current) {
      const image = publicImage(body.image);
      if (!image) return null;
      record.image = image;
    }
    if (body.gallery !== undefined || !current) {
      const image = record.image || current?.image;
      const gallery = parseGallery(body.gallery, image);
      if (!gallery) return null;
      record.gallery = gallery;
    }
    if (body.variants !== undefined || !current) {
      const variants = parseVariants(body.variants ?? []);
      if (variants === null) return null;
      record.variants = variants;
    }
    if (body.stock !== undefined || !current) {
      const stock = integerOf(body.stock ?? 0, 0, 99999);
      if (stock === null) return null;
      record.stock = stock;
    }
    if (body.sku !== undefined || !current) {
      const sku = text(body.sku, 2, 40);
      if (!sku) return null;
      record.sku = sku;
    }
    if (body.featured !== undefined) record.featured = body.featured === true;
    if (body.status !== undefined) {
      if (!PRODUCT_STATUSES.includes(body.status)) return null;
      record.status = body.status;
    }
    if (body.demo !== undefined) record.demo = body.demo === true;
    if (body.designId !== undefined) {
      record.design_id = !body.designId ? null : (String(body.designId).match(/^[0-9a-f-]{36}$/) ? body.designId : null);
      if (body.designId && !record.design_id) return null;
    }
    return record;
  }

  function outAdminProduct(product) {
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      category: product.category,
      summary: product.summary,
      description: product.description,
      price: product.price_tzs,
      compareAt: product.compare_at_tzs,
      image: product.image,
      gallery: product.gallery,
      variants: product.variants,
      stock: product.stock,
      available: minimumStock(product),
      sku: product.sku,
      featured: product.featured,
      demo: product.demo,
      status: product.status,
      designId: product.design_id,
      createdAt: product.created_at,
      updatedAt: product.updated_at,
    };
  }

  function outDesign(design) {
    return {
      id: design.id,
      name: design.name,
      subject: design.subject,
      collection: design.collection,
      photograph: design.photograph,
      placements: design.placements,
      status: design.status,
      notes: design.notes || '',
      createdAt: design.created_at,
      updatedAt: design.updated_at,
    };
  }

  async function allocateStock(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    try {
      for (const item of items) {
        const found = rows(await db.from('store_products')
          .select(PRODUCT_COLS).eq('slug', item.slug).limit(1)) || [];
        const product = found[0];
        if (!product) continue; // demo fallback rows have no live stock record
        const qty = Number(item.qty) || 0;
        const selections = item.selections || {};
        if (!Array.isArray(product.variants) || product.variants.length === 0) {
          if (product.stock < qty) fail('stock_unavailable', 409);
          rows(await db.from('store_products')
            .update({ stock: product.stock - qty, updated_at: now() })
            .eq('id', product.id).select('id'));
          continue;
        }
        const variants = product.variants.map((group) => ({
          ...group,
          options: (group.options || []).map((option) => {
            if (option.id !== selections[group.id]) return option;
            if (option.stock < qty) fail('stock_unavailable', 409);
            return { ...option, stock: option.stock - qty };
          }),
        }));
        const selected = variants.map((group) => (group.options || []).find((option) => option.id === selections[group.id]));
        if (selected.some((option) => !option)) fail('invalid_input', 400);
        rows(await db.from('store_products')
          .update({ variants, updated_at: now() })
          .eq('id', product.id).select('id'));
      }
    } finally {
      publicCache.clear();
    }
  }

  async function releaseStock(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    try {
      for (const item of items) {
        const found = rows(await db.from('store_products')
          .select(PRODUCT_COLS).eq('slug', item.slug).limit(1)) || [];
        const product = found[0];
        if (!product) continue;
        const qty = Number(item.qty) || 0;
        const selections = item.selections || {};
        if (!Array.isArray(product.variants) || product.variants.length === 0) {
          rows(await db.from('store_products')
            .update({ stock: product.stock + qty, updated_at: now() })
            .eq('id', product.id).select('id'));
          continue;
        }
        const variants = product.variants.map((group) => ({
          ...group,
          options: (group.options || []).map((option) =>
            option.id === selections[group.id] ? { ...option, stock: option.stock + qty } : option),
        }));
        rows(await db.from('store_products')
          .update({ variants, updated_at: now() })
          .eq('id', product.id).select('id'));
      }
    } finally {
      publicCache.clear();
    }
  }

  // ---- routes ------------------------------------------------------------
  return async (ctx, path) => {
    const request = ctx.request;
    const method = request.method;
    const isStore = path.startsWith('/api/store') || path.startsWith('/api/admin/store');
    if (!isStore) return null;

    // ---- public: catalogue ----------------------------------------------
    if (path === '/api/store/products' && method === 'GET') {
      const params = new URL(request.url).searchParams;
      const { products, live } = await catalog();
      const reserved = await reservationMap();
      const query = (params.get('q') || '').trim().toLowerCase().slice(0, 80);
      const category = params.get('category') || '';
      const sort = params.get('sort') || 'featured';
      const min = integerOf(params.get('min') ?? '', 0, 100000000);
      const max = integerOf(params.get('max') ?? '', 0, 100000000);
      const page = integerOf(params.get('page') || 1, 1, 200) || 1;
      const limit = integerOf(params.get('limit') || 12, 1, 48) || 12;

      let list = products.filter((product) => product.status === 'active');
      if (category && CATEGORY_KEYS.includes(category)) {
        list = list.filter((product) => product.category === category);
      }
      if (query) {
        list = list.filter((product) =>
          `${product.name} ${product.summary} ${product.description} ${product.sku}`.toLowerCase().includes(query));
      }
      if (min !== null) list = list.filter((product) => product.price_tzs >= min);
      if (max !== null) list = list.filter((product) => product.price_tzs <= max);

      const sorters = {
        featured: (a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name),
        'price-asc': (a, b) => a.price_tzs - b.price_tzs,
        'price-desc': (a, b) => b.price_tzs - a.price_tzs,
        newest: (a, b) => String(b.created_at).localeCompare(String(a.created_at)),
        name: (a, b) => a.name.localeCompare(b.name),
      };
      list = [...list].sort(sorters[sort] || sorters.featured);

      const total = list.length;
      const pages = Math.max(1, Math.ceil(total / limit));
      const safePage = Math.min(page, pages);
      const slice = list.slice((safePage - 1) * limit, safePage * limit);
      const counts = {};
      for (const key of CATEGORY_KEYS) {
        counts[key] = products.filter((product) => product.status === 'active' && product.category === key).length;
      }
      const includeNewest = params.get('includeNewest') === 'true' || params.get('includeNewest') === '1';
      const newest = includeNewest
        ? products
          .filter((product) => product.status === 'active')
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
          .slice(0, 4)
          .map((product) => publicProduct(product, reserved))
        : undefined;
      return Response.json({
        products: slice.map((product) => publicProduct(product, reserved)),
        ...(includeNewest ? { newest } : {}),
        total,
        page: safePage,
        pages,
        catalogue: live ? 'live' : 'demo',
        categories: STORE_CATEGORIES.map((entry) => ({ ...entry, count: counts[entry.key] || 0 })),
      });
    }

    const productMatch = path.match(/^\/api\/store\/products\/([a-z0-9-]{1,120})$/);
    if (productMatch && method === 'GET') {
      const { products } = await catalog();
      const reserved = await reservationMap();
      const requested = productMatch[1];
      let product = products.find((item) => item.slug === requested && item.status === 'active');
      let redirectedFrom = null;
      if (!product) {
        const canonical = await resolveProductSlug(requested);
        // Only an active product answers at the old address — a renamed piece
        // that has since been unreleased stays private.
        const moved = canonical && products.find((item) => item.slug === canonical && item.status === 'active');
        if (moved) {
          product = moved;
          redirectedFrom = requested;
        }
      }
      if (!product) fail('not_found', 404);
      const related = products
        .filter((item) => item.status === 'active' && item.slug !== product.slug)
        .sort((a, b) => (a.category === product.category ? -1 : 0) - (b.category === product.category ? -1 : 0))
        .slice(0, 3)
        .map((item) => publicProduct(item, reserved));
      let design = null;
      if (product.design_id) {
        const found = rows(await db.from('store_designs').select(DESIGN_COLS).eq('id', product.design_id).limit(1)) || [];
        design = found[0] ? { name: found[0].name, subject: found[0].subject, collection: found[0].collection } : null;
      }
      return Response.json({
        product: publicProduct(product, reserved),
        related,
        design,
        ...(redirectedFrom ? { redirectedFrom } : {}),
      });
    }

    if (path === '/api/store/shipping' && method === 'GET') {
      const zones = await shippingZones();
      return Response.json({ zones, countries: countryOptions(zones) });
    }

    if (path === '/api/store/discounts/validate' && method === 'POST') {
      const body = await input(request);
      const code = text(body?.code, 2, 32);
      const subtotal = integerOf(body?.subtotal, 0, 1000000000);
      if (!code || subtotal === null) fail('invalid_input', 400);
      const result = await discountFor(code.toUpperCase(), subtotal);
      return Response.json({
        code: code.toUpperCase(),
        kind: result.record.kind,
        amount: result.record.amount,
        discount: result.discount,
      });
    }

    // ---- public: checkout ------------------------------------------------
    if (path === '/api/store/orders' && method === 'POST') {
      const body = await input(request, 32768);
      const key = typeof body?.key === 'string' ? body.key : '';
      if (!key.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)) fail('invalid_input', 400);
      const name = text(body?.name, 1, 120);
      const email = emailOf(body?.email);
      const phone = phoneOf(body?.phone);
      const country = text(body?.country, 2, 80);
      const region = optionalText(body?.region, 80);
      const city = text(body?.city, 1, 80);
      const address = text(body?.address, 5, 400);
      const notes = optionalText(body?.notes, 600);
      const paymentMethod = PAYMENT_METHODS.includes(body?.paymentMethod) ? body.paymentMethod : null;
      if (!name || !email || !phone || !country || !city || !address || !paymentMethod) fail('invalid_input', 400);
      if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 20) fail('invalid_input', 400);

      const { products } = await catalog(false);
      const reserved = await reservationMap(false);
      const items = [];
      const demand = new Map();
      for (const raw of body.items) {
        const product = products.find((item) => item.slug === raw?.slug && item.status === 'active');
        if (!product) fail('product_unavailable', 400);
        const qty = integerOf(raw?.qty, 1, 10);
        if (qty === null) fail('invalid_input', 400);
        const selections = raw?.selections && typeof raw.selections === 'object' ? raw.selections : {};
        const match = selectionStock(product, selections);
        if (!match) fail('invalid_input', 400);
        for (const [key, variantStock] of match.stockByVariant) {
          const nextDemand = (demand.get(key) || 0) + qty;
          if (variantStock - (reserved.get(key) || 0) < nextDemand) fail('stock_unavailable', 409);
          demand.set(key, nextDemand);
        }
        items.push({
          slug: product.slug,
          name: product.name,
          image: product.image,
          price: product.price_tzs + match.priceDelta,
          qty,
          selections: match.selections,
          variantLabel: match.labels.join(' · '),
          demo: product.demo === true,
        });
      }

      const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
      const zones = await shippingZones(false, false);
      const zone = zones.find((entry) => entry.id === body.shippingZoneId);
      if (!zone) fail('shipping_unavailable', 400);
      if (!zone.countries.some((entry) => entry.toLowerCase() === country.toLowerCase())) fail('shipping_unavailable', 400);

      const rawCode = optionalText(body?.discountCode, 32);
      const discount = rawCode
        ? await discountFor(rawCode.toUpperCase(), subtotal)
        : { discount: 0, record: null };
      const merchandise = subtotal - discount.discount;
      const shipping = zone.freeOver !== null && zone.freeOver !== undefined && merchandise >= zone.freeOver
        ? 0
        : zone.fee;
      const total = merchandise + shipping;

      const record = {
        idempotency_key: key,
        order_number: await makeOrderNumber(),
        customer_name: name,
        email,
        phone,
        country,
        region,
        city,
        address,
        notes,
        items,
        subtotal,
        shipping,
        discount_code: discount.record ? discount.record.code : null,
        discount_total: discount.discount,
        total,
        currency: 'TZS',
        shipping_zone: zone.name,
        shipping_estimate: zone.estimate,
        payment_method: paymentMethod,
        payment_status: 'pending',
        status: 'awaiting_payment',
        stock_committed: false,
        payment_reference: null,
        created_at: now(),
        updated_at: now(),
      };

      const inserted = rows(await db.from('store_orders')
        .insertIfAbsent(record, { onConflict: 'idempotency_key' })
        .select(ORDER_COLS));
      let stored = inserted?.[0];
      if (!stored) {
        const existing = rows(await db.from('store_orders')
          .select(ORDER_COLS).eq('idempotency_key', key).limit(1)) || [];
        if (!existing.length) fail('store_unavailable', 503);
        stored = existing[0];
      } else {
        publicCache.clear();
        await upsertContact({ email, name, phone, source: 'store', optIn: body?.newsletter === true });
        await addNotification({
          kind: 'store_order',
          reference: record.order_number,
          subject: `Safari Store order ${record.order_number} — TZS ${total.toLocaleString('en-US')}`,
          body: `${name} placed Safari Store order ${record.order_number}.\nMethod: ${paymentMethod} (test mode, awaiting payment).\nShip to: ${address}, ${city}${region ? `, ${region}` : ''}, ${country}.\nZone: ${zone.name}.\n\n${items.map((item) => `- ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ''} × ${item.qty}`).join('\n')}\n\nSubtotal: TZS ${subtotal.toLocaleString('en-US')}\nDiscount: TZS ${discount.discount.toLocaleString('en-US')}\nShipping: TZS ${shipping.toLocaleString('en-US')}\nTotal: TZS ${total.toLocaleString('en-US')}\n\nPayment is not connected; confirm payment manually before allocating stock.`,
        });
      }
      return Response.json({
        order: outOrder(stored),
        testMode: true,
        paymentNote:
          'Test mode: no payment provider is connected, so nothing has been charged. The studio will confirm payment and delivery with you directly.',
      }, { status: inserted?.length ? 201 : 200 });
    }

    if (path === '/api/store/orders/lookup' && method === 'POST') {
      const body = await input(request);
      const number = text(body?.number, 3, 32);
      const email = emailOf(body?.email);
      if (!number || !email) fail('invalid_input', 400);
      const found = rows(await db.from('store_orders')
        .select(ORDER_COLS).eq('order_number', number.toUpperCase()).limit(1)) || [];
      if (!found.length || found[0].email !== email) fail('not_found', 404);
      return Response.json({ order: outOrder(found[0]), testMode: true });
    }

    if (path === '/api/store/newsletter' && method === 'POST') {
      const body = await input(request);
      const email = emailOf(body?.email);
      const name = optionalText(body?.name, 120);
      if (!email) fail('invalid_input', 400);
      if (body?.consent !== true) fail('invalid_input', 400);
      await upsertContact({ email, name, phone: null, source: 'store_newsletter', optIn: true });
      return Response.json({ ok: true }, { status: 201 });
    }

    if (path === '/api/store/inquiries' && method === 'POST') {
      const body = await input(request);
      const name = text(body?.name, 1, 120);
      const email = emailOf(body?.email);
      const phone = body?.phone ? phoneOf(body.phone) : null;
      const topic = text(body?.topic, 2, 120);
      const message = text(body?.message, 10, 3000);
      if (!name || !email || !topic || !message) fail('invalid_input', 400);
      if (body?.phone && !phone) fail('invalid_input', 400);
      await upsertContact({ email, name, phone, source: 'store', optIn: body?.consent === true });
      await addNotification({
        kind: 'store_inquiry',
        reference: email,
        subject: `Safari Store inquiry — ${topic}`,
        body: `${name} (${email}${phone ? `, ${phone}` : ''}) wrote about ${topic}:\n\n${message}`,
      });
      return Response.json({ ok: true }, { status: 201 });
    }

    // ---- admin -----------------------------------------------------------
    if (path === '/api/admin/store/summary' && method === 'GET') {
      await requireAdmin(ctx);
      const [products, orders, designs, zones, discounts, inquiries] = await Promise.all([
        liveProducts(),
        db.from('store_orders').select(ORDER_COLS).order('created_at', { ascending: false }).limit(500),
        db.from('store_designs').select(DESIGN_COLS).limit(500),
        db.from('store_shipping_zones').select(ZONE_COLS).limit(100),
        db.from('store_discounts').select(DISCOUNT_COLS).limit(200),
        db.from('contacts').select('id,email,name,phone,source,topic,message,marketing_opt_in,created_at').limit(500),
      ]);
      const orderRows = rows(orders) || [];
      const paid = orderRows.filter((order) =>
        order.payment_status === 'paid' && order.status !== 'refunded' && order.status !== 'cancelled');
      const revenue = paid.reduce((sum, order) => sum + (order.total || 0), 0);
      const awaiting = orderRows.filter((order) => order.status === 'awaiting_payment');
      const topMap = new Map();
      for (const order of paid) {
        for (const item of Array.isArray(order.items) ? order.items : []) {
          const entry = topMap.get(item.slug) || { slug: item.slug, name: item.name, qty: 0, value: 0 };
          entry.qty += item.qty || 0;
          entry.value += (item.price || 0) * (item.qty || 0);
          topMap.set(item.slug, entry);
        }
      }
      const lowStock = products
        .filter((product) => product.status === 'active' && minimumStock(product) <= 3)
        .slice(0, 8)
        .map((product) => ({ slug: product.slug, name: product.name, stock: minimumStock(product) }));
      return Response.json({
        catalogue: products.length ? 'live' : 'demo',
        counts: {
          products: products.length,
          activeProducts: products.filter((product) => product.status === 'active').length,
          demoProducts: products.filter((product) => product.demo).length,
          orders: orderRows.length,
          awaitingPayment: awaiting.length,
          paidOrders: paid.length,
          designs: (rows(designs) || []).length,
          zones: (rows(zones) || []).length,
          discounts: (rows(discounts) || []).length,
          inquiries: (rows(inquiries) || []).filter((contact) => contact.source === 'store').length,
        },
        revenue,
        awaitingValue: awaiting.reduce((sum, order) => sum + (order.total || 0), 0),
        topProducts: [...topMap.values()].sort((a, b) => b.value - a.value).slice(0, 5),
        lowStock,
        recentOrders: orderRows.slice(0, 8).map(outOrder),
      });
    }

    if (path === '/api/admin/store/products' && method === 'GET') {
      await requireAdmin(ctx);
      const products = await liveProducts();
      return Response.json({
        products: products.map(outAdminProduct),
        catalogue: products.length ? 'live' : 'demo',
        demoCount: products.filter((product) => product.demo).length,
      });
    }

    if (path === '/api/admin/store/products' && method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const fields = await productRecord(body);
      if (!fields) fail('invalid_input', 400);
      const slug = await uniqueSlug('store_products', optionalText(body?.slug, 120) || fields.name);
      const record = {
        id: crypto.randomUUID(),
        slug,
        ...fields,
        gallery: fields.gallery || [fields.image],
        variants: fields.variants || [],
        stock: fields.stock ?? 0,
        featured: fields.featured === true,
        demo: fields.demo === true,
        status: fields.status || 'draft',
        design_id: fields.design_id ?? null,
        created_at: now(),
        updated_at: now(),
      };
      const inserted = rows(await db.from('store_products').insert(record).select(PRODUCT_COLS));
      publicCache.clear();
      return Response.json({ product: outAdminProduct(inserted[0]) }, { status: 201 });
    }

    const adminProduct = path.match(/^\/api\/admin\/store\/products\/([0-9a-f-]{36})$/);
    if (adminProduct && method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const found = rows(await db.from('store_products').select(PRODUCT_COLS).eq('id', adminProduct[1]).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const fields = await productRecord(body, found[0]);
      if (!fields) fail('invalid_input', 400);
      const patch = { ...fields, updated_at: now() };
      let supersededSlug = null;
      if (body.slug !== undefined) {
        const nextSlug = await uniqueSlug('store_products', body.slug, adminProduct[1]);
        if (nextSlug !== found[0].slug) {
          patch.slug = nextSlug;
          supersededSlug = found[0].slug;
        }
      }
      if (patch.image && !patch.gallery) {
        const gallery = Array.isArray(found[0].gallery) ? found[0].gallery : [];
        patch.gallery = [patch.image, ...gallery.filter((image) => image !== patch.image)];
      }
      const updated = rows(await db.from('store_products')
        .update(patch).eq('id', adminProduct[1]).select(PRODUCT_COLS));
      // Written only after the rename lands, so a failed patch leaves no pointer.
      // onConflict keeps a repeat save of the same rename from forking the chain.
      if (supersededSlug && updated?.length) {
        await db.from('store_slug_aliases').insertIfAbsent(
          {
            id: crypto.randomUUID(),
            product_id: adminProduct[1],
            old_slug: supersededSlug,
            new_slug: patch.slug,
            created_at: now(),
          },
          { onConflict: 'old_slug' },
        );
      }
      publicCache.clear();
      return Response.json({ product: outAdminProduct(updated[0]) });
    }
    if (adminProduct && method === 'DELETE') {
      await requireAdmin(ctx);
      const deleted = rows(await db.from('store_products')
        .delete().eq('id', adminProduct[1]).select('id'));
      if (!deleted?.length) fail('not_found', 404);
      await db.from('store_slug_aliases').delete().eq('product_id', adminProduct[1]);
      publicCache.clear();
      return Response.json({ ok: true });
    }

    if (path === '/api/admin/store/products/import-demo' && method === 'POST') {
      await requireAdmin(ctx);
      const existing = await liveProducts();
      const slugs = new Set(existing.map((product) => product.slug));
      let created = 0;
      for (const product of DEMO_PRODUCTS) {
        if (slugs.has(product.slug)) continue;
        rows(await db.from('store_products').insert({
          id: crypto.randomUUID(),
          ...product,
          created_at: now(),
          updated_at: now(),
        }).select('id'));
        created += 1;
      }
      publicCache.clear();
      return Response.json({ created }, { status: created ? 201 : 200 });
    }

    if (path === '/api/admin/store/designs' && method === 'GET') {
      await requireAdmin(ctx);
      const designs = rows(await db.from('store_designs')
        .select(DESIGN_COLS).order('created_at', { ascending: false }).limit(200)) || [];
      return Response.json({ designs: designs.map(outDesign) });
    }
    if (path === '/api/admin/store/designs' && method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request, 32768);
      const name = text(body?.name, 2, 120);
      const subject = text(body?.subject, 2, 80);
      const collection = text(body?.collection, 2, 80);
      const photograph = publicImage(body?.photograph);
      const placements = Array.isArray(body?.placements)
        ? body.placements.filter((entry) => PLACEMENTS.includes(entry))
        : [];
      const status = DESIGN_STATUSES.includes(body?.status) ? body.status : 'draft';
      if (!name || !subject || !collection || !photograph || !placements.length) fail('invalid_input', 400);
      const record = {
        id: crypto.randomUUID(),
        name, subject, collection,
        photograph,
        placements,
        status,
        notes: optionalText(body?.notes, 1000),
        created_at: now(),
        updated_at: now(),
      };
      const inserted = rows(await db.from('store_designs').insert(record).select(DESIGN_COLS));
      return Response.json({ design: outDesign(inserted[0]) }, { status: 201 });
    }
    const adminDesign = path.match(/^\/api\/admin\/store\/designs\/([0-9a-f-]{36})$/);
    if (adminDesign && method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request, 32768);
      const found = rows(await db.from('store_designs').select(DESIGN_COLS).eq('id', adminDesign[1]).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const patch = { updated_at: now() };
      if (body.name !== undefined) patch.name = text(body.name, 2, 120) || fail('invalid_input', 400);
      if (body.subject !== undefined) patch.subject = text(body.subject, 2, 80) || fail('invalid_input', 400);
      if (body.collection !== undefined) patch.collection = text(body.collection, 2, 80) || fail('invalid_input', 400);
      if (body.photograph !== undefined) patch.photograph = publicImage(body.photograph) || fail('invalid_input', 400);
      if (body.placements !== undefined) {
        const placements = Array.isArray(body.placements) ? body.placements.filter((entry) => PLACEMENTS.includes(entry)) : [];
        if (!placements.length) fail('invalid_input', 400);
        patch.placements = placements;
      }
      if (body.status !== undefined) {
        if (!DESIGN_STATUSES.includes(body.status)) fail('invalid_input', 400);
        patch.status = body.status;
      }
      if (body.notes !== undefined) patch.notes = optionalText(body.notes, 1000);
      const updated = rows(await db.from('store_designs')
        .update(patch).eq('id', adminDesign[1]).select(DESIGN_COLS));
      return Response.json({ design: outDesign(updated[0]) });
    }
    if (adminDesign && method === 'DELETE') {
      await requireAdmin(ctx);
      const deleted = rows(await db.from('store_designs').delete().eq('id', adminDesign[1]).select('id'));
      if (!deleted?.length) fail('not_found', 404);
      return Response.json({ ok: true });
    }

    if (path === '/api/admin/store/orders' && method === 'GET') {
      await requireAdmin(ctx);
      const orders = rows(await db.from('store_orders')
        .select(ORDER_COLS).order('created_at', { ascending: false }).limit(300)) || [];
      return Response.json({ orders: orders.map(outOrder) });
    }
    const adminOrder = path.match(/^\/api\/admin\/store\/orders\/([0-9a-f-]{36})$/);
    if (adminOrder && method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      const found = rows(await db.from('store_orders').select(ORDER_COLS).eq('id', adminOrder[1]).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const order = found[0];
      const patch = { updated_at: now() };
      let commit = false;
      let release = false;

      if (body.status !== undefined) {
        if (!ORDER_STATUSES.includes(body.status)) fail('invalid_input', 400);
        patch.status = body.status;
        if (body.status === 'cancelled' || body.status === 'refunded') release = true;
      }
      if (body.paymentStatus !== undefined) {
        if (!PAYMENT_STATUSES.includes(body.paymentStatus)) fail('invalid_input', 400);
        patch.payment_status = body.paymentStatus;
        if (body.paymentStatus === 'paid' && !order.stock_committed) commit = true;
        if (body.paymentStatus === 'refunded') release = true;
      }
      if (body.paymentReference !== undefined) patch.payment_reference = optionalText(body.paymentReference, 120);

      if (commit) {
        await allocateStock(order);
        patch.stock_committed = true;
        if (['pending', 'awaiting_payment', 'paid'].includes(order.status)) patch.status = 'processing';
        if (order.discount_code) {
          const discounts = rows(await db.from('store_discounts')
            .select(DISCOUNT_COLS).eq('code', order.discount_code).limit(1)) || [];
          if (discounts.length) {
            rows(await db.from('store_discounts')
              .update({ uses: discounts[0].uses + 1, updated_at: now() })
              .eq('id', discounts[0].id).select('id'));
          }
        }
      }
      if (release && order.stock_committed) {
        await releaseStock(order);
        patch.stock_committed = false;
      }
      if (release && body.status === undefined && body.paymentStatus === 'refunded') patch.status = 'refunded';

      const updated = rows(await db.from('store_orders')
        .update(patch).eq('id', adminOrder[1]).select(ORDER_COLS));
      publicCache.clear();
      return Response.json({ order: outOrder(updated[0]) });
    }

    if (path === '/api/admin/store/shipping-zones' && method === 'GET') {
      await requireAdmin(ctx);
      const zones = await shippingZones(true);
      return Response.json({ zones });
    }
    if (path === '/api/admin/store/shipping-zones' && method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request);
      const name = text(body?.name, 2, 120);
      const countries = Array.isArray(body?.countries)
        ? [...new Set(body.countries.map((entry) => text(entry, 2, 80)).filter(Boolean))].slice(0, 80)
        : [];
      const fee = integerOf(body?.fee, 0, 10000000);
      const freeOver = body?.freeOver === null || body?.freeOver === '' || body?.freeOver === undefined
        ? null
        : integerOf(body.freeOver, 0, 100000000);
      const estimate = text(body?.estimate, 3, 80);
      const sortOrder = integerOf(body?.sortOrder ?? 10, 0, 999);
      if (!name || !countries.length || fee === null || !estimate || sortOrder === null) fail('invalid_input', 400);
      if (body?.freeOver !== null && body?.freeOver !== '' && body?.freeOver !== undefined && freeOver === null) fail('invalid_input', 400);
      const record = {
        id: crypto.randomUUID(),
        name, countries, fee, free_over: freeOver, estimate,
        active: body?.active !== false,
        sort_order: sortOrder,
        created_at: now(),
        updated_at: now(),
      };
      rows(await db.from('store_shipping_zones').insert(record).select('id'));
      publicCache.clear();
      return Response.json({ zone: { ...record, freeOver: record.free_over } }, { status: 201 });
    }
    if (path === '/api/admin/store/shipping-zones/import-defaults' && method === 'POST') {
      await requireAdmin(ctx);
      const existing = rows(await db.from('store_shipping_zones').select('id').limit(100)) || [];
      if (existing.length) return Response.json({ created: 0 });
      for (const zone of DEFAULT_SHIPPING_ZONES) {
        rows(await db.from('store_shipping_zones').insert({
          id: crypto.randomUUID(),
          ...zone,
          created_at: now(),
          updated_at: now(),
        }).select('id'));
      }
      publicCache.clear();
      return Response.json({ created: DEFAULT_SHIPPING_ZONES.length }, { status: 201 });
    }
    const adminZone = path.match(/^\/api\/admin\/store\/shipping-zones\/([0-9a-f-]{36})$/);
    if (adminZone && method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      const found = rows(await db.from('store_shipping_zones').select(ZONE_COLS).eq('id', adminZone[1]).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const patch = { updated_at: now() };
      if (body.name !== undefined) patch.name = text(body.name, 2, 120) || fail('invalid_input', 400);
      if (body.countries !== undefined) {
        const countries = Array.isArray(body.countries)
          ? [...new Set(body.countries.map((entry) => text(entry, 2, 80)).filter(Boolean))].slice(0, 80)
          : [];
        if (!countries.length) fail('invalid_input', 400);
        patch.countries = countries;
      }
      if (body.fee !== undefined) {
        const fee = integerOf(body.fee, 0, 10000000);
        if (fee === null) fail('invalid_input', 400);
        patch.fee = fee;
      }
      if (body.freeOver !== undefined) {
        patch.free_over = body.freeOver === null || body.freeOver === ''
          ? null
          : integerOf(body.freeOver, 0, 100000000);
        if (body.freeOver !== null && body.freeOver !== '' && patch.free_over === null) fail('invalid_input', 400);
      }
      if (body.estimate !== undefined) patch.estimate = text(body.estimate, 3, 80) || fail('invalid_input', 400);
      if (body.active !== undefined) patch.active = body.active === true;
      if (body.sortOrder !== undefined) {
        const sortOrder = integerOf(body.sortOrder, 0, 999);
        if (sortOrder === null) fail('invalid_input', 400);
        patch.sort_order = sortOrder;
      }
      rows(await db.from('store_shipping_zones').update(patch).eq('id', adminZone[1]).select('id'));
      publicCache.clear();
      return Response.json({ ok: true });
    }
    if (adminZone && method === 'DELETE') {
      await requireAdmin(ctx);
      const deleted = rows(await db.from('store_shipping_zones').delete().eq('id', adminZone[1]).select('id'));
      if (!deleted?.length) fail('not_found', 404);
      publicCache.clear();
      return Response.json({ ok: true });
    }

    if (path === '/api/admin/store/discounts' && method === 'GET') {
      await requireAdmin(ctx);
      const discounts = rows(await db.from('store_discounts')
        .select(DISCOUNT_COLS).order('created_at', { ascending: false }).limit(200)) || [];
      return Response.json({ discounts });
    }
    if (path === '/api/admin/store/discounts' && method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request);
      const code = text(body?.code, 3, 24)?.toUpperCase();
      const kind = body?.kind === 'fixed' ? 'fixed' : body?.kind === 'percent' ? 'percent' : null;
      const amount = integerOf(body?.amount, 1, kind === 'percent' ? 90 : 10000000);
      const minSubtotal = integerOf(body?.minSubtotal ?? 0, 0, 1000000000);
      const maxUses = body?.maxUses === null || body?.maxUses === '' || body?.maxUses === undefined
        ? null
        : integerOf(body.maxUses, 1, 100000);
      const expiresAt = body?.expiresAt ? text(body.expiresAt, 10, 10) : null;
      if (!code || !/^[A-Z0-9-]{3,24}$/.test(code) || !kind || amount === null || minSubtotal === null) fail('invalid_input', 400);
      if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) fail('invalid_input', 400);
      const existing = rows(await db.from('store_discounts').select('id').eq('code', code).limit(1)) || [];
      if (existing.length) fail('invalid_input', 409);
      const record = {
        id: crypto.randomUUID(),
        code, kind, amount, min_subtotal: minSubtotal,
        max_uses: maxUses, uses: 0,
        active: body?.active !== false,
        expires_at: expiresAt,
        created_at: now(),
        updated_at: now(),
      };
      rows(await db.from('store_discounts').insert(record).select('id'));
      return Response.json({ discount: record }, { status: 201 });
    }
    const adminDiscount = path.match(/^\/api\/admin\/store\/discounts\/([0-9a-f-]{36})$/);
    if (adminDiscount && method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      const found = rows(await db.from('store_discounts').select(DISCOUNT_COLS).eq('id', adminDiscount[1]).limit(1)) || [];
      if (!found.length) fail('not_found', 404);
      const patch = { updated_at: now() };
      if (body.active !== undefined) patch.active = body.active === true;
      if (body.minSubtotal !== undefined) {
        const minSubtotal = integerOf(body.minSubtotal, 0, 1000000000);
        if (minSubtotal === null) fail('invalid_input', 400);
        patch.min_subtotal = minSubtotal;
      }
      if (body.maxUses !== undefined) {
        patch.max_uses = body.maxUses === null || body.maxUses === ''
          ? null
          : integerOf(body.maxUses, 1, 100000);
        if (body.maxUses !== null && body.maxUses !== '' && patch.max_uses === null) fail('invalid_input', 400);
      }
      if (body.expiresAt !== undefined) {
        if (body.expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.expiresAt))) fail('invalid_input', 400);
        patch.expires_at = body.expiresAt || null;
      }
      rows(await db.from('store_discounts').update(patch).eq('id', adminDiscount[1]).select('id'));
      return Response.json({ ok: true });
    }
    if (adminDiscount && method === 'DELETE') {
      await requireAdmin(ctx);
      const deleted = rows(await db.from('store_discounts').delete().eq('id', adminDiscount[1]).select('id'));
      if (!deleted?.length) fail('not_found', 404);
      return Response.json({ ok: true });
    }

    if (path === '/api/admin/store/inquiries' && method === 'GET') {
      await requireAdmin(ctx);
      const contacts = rows(await db.from('contacts')
        .select('id,email,name,phone,source,topic,message,marketing_opt_in,created_at')
        .order('created_at', { ascending: false }).limit(500)) || [];
      return Response.json({ inquiries: contacts.filter((contact) => contact.source === 'store') });
    }

    fail('not_found', 404);
  };
}
