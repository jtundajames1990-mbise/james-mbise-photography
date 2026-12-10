// Business API for the James Mbise studio. Dependency injection is only for local tests.
// Public routes: checkout, contact capture, live chat. Owner routes require the
// studio account session (password + two-factor); the platform identity is only
// used to gate first-time studio setup and password reset.
import { storeApplication } from './store.mjs';
import { studioApplication } from './studio-auth.mjs';
import { customerApplication } from './customer-auth.mjs';
import { securityApplication } from './security.mjs';
import { invoiceApplication } from './invoices.mjs';
import { DEFAULT_PROFILES } from './invoice-engine.mjs';
import { DEMO_PRODUCTS, DEFAULT_SHIPPING_ZONES } from './store-catalog.mjs';

/**
 * @param {{
 *   db: any,
 *   requireUser: any,
 *   verifyIdToken: any,
 *   BackendError: any,
 *   backend?: string,
 *   health?: null | (() => Record<string, unknown>),
 *   webhookSecret?: string | null,
 * }} options
 */
export function application({ db, requireUser, verifyIdToken, BackendError, backend = 'sites', health = null, webhookSecret = null }) {
  const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  /** @type {(code: string, status?: number) => never} */
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = (result) => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
  const now = () => new Date().toISOString();
  const OWNER_WHATSAPP = '255747534320';
  const OWNER_EMAIL = 'hello@jamesmbise.photo';
  const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'completed', 'cancelled'];
  const GROUP_STATUSES = ['open', 'full', 'closed'];
  const REQUEST_STATUSES = ['new', 'confirmed', 'declined'];
  // Order receipts live beside the order; standalone invoices (drafts, tax,
  // payments, verification tokens) live in manual_invoices and are handled by
  // the invoice module.
  const MANUAL_INVOICE_TABLE = 'manual_invoices';
  const CATALOG = {
    'still-water': { title: 'Still Water', image: '/photos/james-still-water.jpg' },
    'north-ridge': { title: 'The Rift Wall', image: '/photos/james-north-ridge.jpg' },
    'the-crossing': { title: 'The Crossing', image: '/photos/james-the-crossing.jpg' },
    atlas: { title: 'Matriarch', image: '/photos/james-atlas.jpg' },
    undertow: { title: 'Undertow', image: '/photos/james-undertow.jpg' },
    chiaroscuro: { title: 'Chiaroscuro', image: '/photos/james-chiaroscuro.jpg' },
    dunes: { title: 'Dust', image: '/photos/james-dunes.jpg' },
    ascent: { title: 'Ascent', image: '/photos/james-ascent.jpg' },
    harvest: { title: 'The Catch', image: '/photos/james-harvest.jpg' },
    silence: { title: 'Silence', image: '/photos/james-silence.jpg' },
  };
  const SIZES = {
    S: { label: 'Small', dimensions: '30 × 40 cm', price: 120 },
    M: { label: 'Medium', dimensions: '50 × 70 cm', price: 190 },
    L: { label: 'Large', dimensions: '70 × 100 cm', price: 320 },
  };
  const FRAMES = {
    none: { label: 'Unframed', price: 0 },
    black: { label: 'Black oak', price: 140 },
    white: { label: 'White oak', price: 140 },
  };

  const DEMO_STAMP = '2026-11-20T09:30:00.000Z';
  const DEMO_ORDER_ID = '33333333-3333-4333-8333-333333333333';
  const DEMO_INVOICE_ID = '55555555-5555-4555-8555-555555555555';
  const DEMO_NOTICE_ID = '66666666-6666-4666-8666-666666666666';
  const DEMO_CHAT_ID = '77777777-7777-4777-8777-777777777777';
  const DEMO_GROUP_ID = '88888888-8888-4888-8888-888888888888';
  const DEMO_REQUEST_ID = '99999999-9999-4999-8999-999999999999';
  const DEMO_ORDER_ITEMS = [{
    workSlug: 'atlas',
    title: 'Matriarch',
    image: '/photos/james-atlas.jpg',
    sizeLabel: 'Medium',
    sizeDimensions: '50 × 70 cm',
    frameLabel: 'Black oak',
    qty: 2,
    unitPrice: 330,
  }];
  const DEMO_ORDER = {
    id: DEMO_ORDER_ID,
    order_number: 'JM-DEMO01',
    customer_name: 'Amina Demo',
    email: 'amina@example.com',
    phone: '+255 700 000 000',
    address: '12 Test Road\nArusha\nTanzania',
    notes: 'Sample order — no payment or fulfilment will occur.',
    items: DEMO_ORDER_ITEMS,
    subtotal: 660,
    shipping: 0,
    total: 660,
    status: 'new',
    created_at: DEMO_STAMP,
  };
  const DEMO_INVOICE = {
    id: DEMO_INVOICE_ID,
    order_id: DEMO_ORDER_ID,
    invoice_number: 'INV-DEMO1234',
    customer_name: DEMO_ORDER.customer_name,
    email: DEMO_ORDER.email,
    phone: DEMO_ORDER.phone,
    address: DEMO_ORDER.address,
    items: DEMO_ORDER_ITEMS,
    subtotal: DEMO_ORDER.subtotal,
    shipping: DEMO_ORDER.shipping,
    total: DEMO_ORDER.total,
    status: 'issued',
    notes: 'Demo invoice only.',
    discount: 0,
    due_at: '2026-12-19',
    paid_at: null,
    issued_at: DEMO_STAMP,
    updated_at: DEMO_STAMP,
  };
  const DEMO_INVOICE_VIEW = {
    id: DEMO_INVOICE_ID,
    source: 'manual',
    invoiceNumber: 'INV-DEMO1234',
    profileKey: 'photographer',
    currency: 'USD',
    status: 'pending',
    finalized: true,
    cancelled: false,
    customer: {
      name: DEMO_ORDER.customer_name,
      email: DEMO_ORDER.email,
      phone: DEMO_ORDER.phone,
      address: DEMO_ORDER.address,
    },
    items: [{
      description: 'Matriarch',
      detail: 'Medium · 50 × 70 cm · Black oak',
      quantity: 2,
      unitPriceMinor: 33000,
      taxable: true,
      taxRateBp: 0,
      subtotalMinor: 66000,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: 66000,
      catalogProductId: 'atlas',
    }],
    amounts: {
      subtotalMinor: 66000,
      discountMinor: 0,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 66000,
      amountPaidMinor: 0,
      balanceDueMinor: 66000,
    },
    taxSettings: { inclusive: false, exempt: true, shippingTaxable: false, label: 'VAT', defaultRateBp: 0 },
    taxBreakdown: [],
    issuer: {
      businessName: DEFAULT_PROFILES.photographer.businessName,
      email: DEFAULT_PROFILES.photographer.email,
      phone: DEFAULT_PROFILES.photographer.phone,
      website: DEFAULT_PROFILES.photographer.website,
      address: DEFAULT_PROFILES.photographer.address,
      footerNote: DEFAULT_PROFILES.photographer.footerNote,
      paymentInstructions: DEFAULT_PROFILES.photographer.paymentInstructions,
      taxLabel: 'VAT',
      logoUrl: null,
    },
    notes: 'Demo invoice only.',
    dueAt: '2026-12-19',
    paidAt: null,
    issuedAt: DEMO_STAMP,
    finalizedAt: DEMO_STAMP,
    cancelledAt: null,
    cancelReason: null,
    correctsInvoiceId: null,
    hasVerification: false,
  };
  const DEMO_NOTICE = {
    id: DEMO_NOTICE_ID,
    order_id: DEMO_ORDER_ID,
    order_number: DEMO_ORDER.order_number,
    email: DEMO_ORDER.email,
    phone: DEMO_ORDER.phone,
    subject: 'Demo order received — James Mbise',
    body: 'Sample notice for the read-only studio demo. Nothing is sent.',
    status: 'ready',
    created_at: DEMO_STAMP,
  };
  const DEMO_CHAT = {
    id: DEMO_CHAT_ID,
    name: 'Neema Demo',
    email: 'neema@example.com',
    phone: '+255 712 000 000',
    unread_for_owner: 1,
    last_message_at: DEMO_STAMP,
    created_at: DEMO_STAMP,
  };
  const DEMO_MESSAGES = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      conversation_id: DEMO_CHAT_ID,
      sender: 'customer',
      body: 'Hello — is the large Matriarch print available for delivery in Arusha?',
      created_at: DEMO_STAMP,
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      conversation_id: DEMO_CHAT_ID,
      sender: 'owner',
      body: 'Yes. This is a sample reply in demo mode; no message has been sent.',
      created_at: '2026-11-20T09:35:00.000Z',
    },
  ];
  const DEMO_CONTACT = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    email: 'amina@example.com',
    name: 'Amina Demo',
    phone: '+255 700 000 000',
    source: 'checkout',
    topic: null,
    message: null,
    marketing_opt_in: true,
    created_at: DEMO_STAMP,
    updated_at: DEMO_STAMP,
  };
  const DEMO_CAMPAIGN = {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    subject: 'Demo field note',
    body: 'Sample campaign content. No recipients are contacted.',
    recipient_count: 1,
    sent_count: 0,
    status: 'ready_to_send',
    created_at: DEMO_STAMP,
  };
  const DEMO_ALERT = {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    kind: 'order',
    reference: DEMO_ORDER.order_number,
    subject: 'Demo order JM-DEMO01 — $660',
    body: 'Sample alert for the read-only studio demo.',
    created_at: DEMO_STAMP,
  };
  const DEMO_POST = {
    id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    slug: 'first-light-on-the-rim',
    title: 'First light on the rim',
    excerpt: 'A sample field note about the Ngorongoro highlands.',
    body: 'We left Arusha before the town had woken. The road climbs slowly, then all at once.\n\nThis is sample journal content for the studio demo.',
    image: '/photos/james-north-ridge.jpg',
    category: 'Travel',
    published: true,
    published_at: DEMO_STAMP,
    created_at: DEMO_STAMP,
    updated_at: DEMO_STAMP,
  };
  const DEMO_GROUP = {
    id: DEMO_GROUP_ID,
    slug: 'tarangire-dry-season',
    title: 'Tarangire in the dry season',
    destination: 'Tarangire National Park',
    start_date: '2027-09-12',
    end_date: '2027-09-16',
    price: 2400,
    deposit: 400,
    seats: 6,
    seatsTaken: 2,
    description: 'Sample safari group for the read-only demo. No booking will be created.',
    itinerary: 'Day 1 | Arusha to Tarangire\nDay 2 | Silale swamp\nDay 3 | River circuits\nDay 4 | Tarangire',
    image: '/photos/james-north-ridge.jpg',
    status: 'open',
    created_at: DEMO_STAMP,
    updated_at: DEMO_STAMP,
  };
  const DEMO_REQUEST = {
    id: DEMO_REQUEST_ID,
    group_id: DEMO_GROUP_ID,
    name: 'Neema Demo',
    email: 'neema@example.com',
    phone: '+255 712 000 000',
    party_size: 2,
    message: 'Sample request — travelling with my sister.',
    status: 'new',
    created_at: DEMO_STAMP,
  };
  const DEMO_STORE_ITEM = {
    slug: 'acacia-field-shirt',
    name: 'Acacia Field Shirt',
    image: '/photos/store/acacia-field-shirt.jpg',
    price: 98000,
    qty: 1,
    selections: { size: 'm', colour: 'forest' },
    variantLabel: 'M · Forest',
    demo: true,
  };
  const DEMO_STORE_ORDER = {
    id: '12121212-1212-4212-8212-121212121212',
    number: 'SS-DEMO01',
    placedAt: DEMO_STAMP,
    status: 'paid',
    paymentStatus: 'paid',
    paymentMethod: 'mpesa',
    paymentReference: null,
    customer: {
      name: 'Amina Demo',
      email: 'amina@example.com',
      phone: '+255 700 000 000',
      country: 'Tanzania',
      region: 'Arusha',
      city: 'Arusha',
      address: '12 Test Road',
      notes: 'Demo order only.',
    },
    items: [DEMO_STORE_ITEM],
    subtotal: 98000,
    shipping: 15000,
    discountCode: null,
    discountTotal: 0,
    total: 113000,
    currency: 'TZS',
    shippingZone: 'Tanzania',
    shippingEstimate: '2–4 working days',
    stockCommitted: false,
    updatedAt: DEMO_STAMP,
  };
  const DEMO_DESIGN = {
    id: '13131313-1313-4313-8313-131313131313',
    name: 'Ascent field print',
    subject: 'Ascent',
    collection: 'Safari Clothing',
    photograph: '/photos/james-ascent.jpg',
    placements: ['Chest print', 'Pocket'],
    status: 'active',
    notes: 'Sample design placement.',
    createdAt: DEMO_STAMP,
    updatedAt: DEMO_STAMP,
  };
  const DEMO_DISCOUNT = {
    id: '14141414-1414-4414-8414-141414141414',
    code: 'DEMO10',
    kind: 'percent',
    amount: 10,
    min_subtotal: 50000,
    max_uses: 20,
    uses: 0,
    active: true,
    expires_at: '2027-12-31',
    created_at: DEMO_STAMP,
    updated_at: DEMO_STAMP,
  };
  const DEMO_INQUIRY = {
    id: '15151515-1515-4515-8515-151515151515',
    email: 'neema@example.com',
    name: 'Neema Demo',
    phone: '+255 712 000 000',
    source: 'store',
    topic: 'Sizing',
    message: 'Sample question about the field shirt fit.',
    marketing_opt_in: false,
    created_at: DEMO_STAMP,
  };
  const demoMinimumStock = (product) => {
    if (!Array.isArray(product.variants) || product.variants.length === 0) return product.stock || 0;
    const stocks = product.variants.flatMap((group) => (group.options || []).map((option) => option.stock || 0));
    return stocks.length ? Math.min(...stocks) : 0;
  };
  const DEMO_ADMIN_PRODUCTS = DEMO_PRODUCTS.map((product) => ({
    id: `demo:${product.slug}`,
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
    available: demoMinimumStock(product),
    sku: product.sku,
    featured: product.featured === true,
    demo: true,
    status: product.status,
    designId: product.design_id || null,
    createdAt: product.created_at,
    updatedAt: product.updated_at,
  }));
  const DEMO_ZONES = DEFAULT_SHIPPING_ZONES.map((zone, index) => ({
    id: `default:${index + 1}`,
    name: zone.name,
    countries: zone.countries,
    fee: zone.fee,
    freeOver: zone.free_over,
    estimate: zone.estimate,
    active: zone.active,
    sortOrder: zone.sort_order,
  }));

  const text = (value, min, max) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < min || trimmed.length > max) return null;
    return trimmed;
  };
  const optionalText = (value, max) => (value === undefined || value === null || value === '' ? null : text(value, 1, max));
  const emailOf = (value) => {
    const email = text(value, 3, 200);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email.toLowerCase();
  };
  const phoneOf = (value) => {
    const phone = text(value, 5, 40);
    if (!phone || !/^[+0-9][0-9 ()-]{4,38}$/.test(phone)) return null;
    return phone;
  };

  async function input(request, limit = 16384) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) fail('invalid_input', 400);
    const reader = request.body?.getReader(); if (!reader) fail('invalid_input', 400);
    let size = 0; const chunks = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) { await reader.cancel(); fail('payload_too_large', 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail('invalid_input', 400); }
  }

  // A missing studio table means the auth migration has not been applied yet;
  // report that precisely instead of a generic provider error.
  const studioRows = (result) => {
    if (result.error) {
      const code = result.error.code;
      if (code === 'PGRST205' || code === '42P01') fail('desk_not_ready', 503);
      fail(code, result.error.status);
    }
    return result.data;
  };

  const studio = studioApplication({ db, requireUser, verifyIdToken, fail, rows: studioRows, now, input });
  const customer = customerApplication({ db, verifyIdToken, fail, rows, now, input });

  async function requireAdmin(ctx) {
    const { account } = await studio.requireAccount(ctx);
    return { user: { id: account.id, email: account.email }, admin: account };
  }
  const ownerEmail = (admin) => admin?.email || OWNER_EMAIL;
  const security = securityApplication({ db, requireAdmin, fail, now, input });
  const invoices = invoiceApplication({
    db, requireAdmin, fail, rows, now, input, webhookSecret,
    consume: (bucket, key, limit) => security.consume(bucket, key, limit),
  });

  async function upsertContact({ email, name, phone, source, optIn }) {
    const stamp = now();
    const inserted = rows(await db.from('contacts')
      .insertIfAbsent({ email, name, phone, source, marketing_opt_in: !!optIn, created_at: stamp, updated_at: stamp }, { onConflict: 'email' })
      .select('id'));
    if (!inserted?.length) {
      const patch = { updated_at: stamp, source };
      if (name) patch.name = name;
      if (phone) patch.phone = phone;
      if (optIn) patch.marketing_opt_in = true;
      rows(await db.from('contacts').update(patch).eq('email', email).select('id'));
    }
  }

  async function addNotification({ kind, reference, subject, body }) {
    rows(await db.from('notifications').insert({
      kind, reference, subject, body,
      email_status: 'ready', whatsapp_status: 'ready',
      created_at: now(),
    }).select('id'));
  }

  function makeOrderNumber() {
    const stamp = Date.now().toString(36).toUpperCase().slice(-4);
    const random = Math.random().toString(36).toUpperCase().slice(2, 5);
    return `JM-${stamp}${random}`;
  }
  function randomCode(length) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  }
  function makeInvoiceNumber() {
    return `INV-${randomCode(8)}`;
  }
  const slugify = (value) => String(value || '').toLowerCase().normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  const dateOf = (value) => {
    const date = text(value, 10, 10);
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  };
  const integerOf = (value, min, max) => {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return Number.isInteger(number) && number >= min && number <= max ? number : null;
  };
  const imageOf = (value) => {
    const image = optionalText(value, 500);
    return image && /^(https:\/\/|\/)[^\s]+$/.test(image) ? image : null;
  };
  async function uniqueSlug(table, desired, currentId) {
    const base = slugify(desired);
    if (!base) fail('invalid_input', 400);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const found = rows(await db.from(table).select('id').eq('slug', candidate).limit(1));
      if (!found?.length || (currentId && found[0].id === currentId)) return candidate;
    }
    fail('invalid_input', 409);
  }

  async function ensureInvoice(order) {
    const existing = rows(await db.from('invoices')
      .select('id,invoice_number,status,issued_at').eq('order_id', order.id).limit(1));
    if (existing?.length) return existing[0];
    const record = {
      order_id: order.id,
      invoice_number: makeInvoiceNumber(),
      customer_name: order.customer_name,
      email: order.email,
      phone: order.phone,
      address: order.address,
      items: order.items,
      subtotal: order.subtotal,
      shipping: order.shipping,
      discount: 0,
      total: order.total,
      status: 'issued',
      notes: null,
      due_at: null,
      paid_at: null,
      issued_at: now(),
      updated_at: now(),
    };
    const inserted = rows(await db.from('invoices')
      .insertIfAbsent(record, { onConflict: 'order_id' })
      .select('id,invoice_number,status,issued_at'));
    if (inserted?.length) return inserted[0];
    const found = rows(await db.from('invoices')
      .select('id,invoice_number,status,issued_at').eq('order_id', order.id).limit(1));
    if (!found?.length) fail('invoice_unavailable', 503);
    return found[0];
  }

  function amountOf(value, max = 1000000) {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number <= max
      ? Math.round(number * 100) / 100
      : null;
  }

  function receiptText(order, invoiceNumber) {
    const lines = order.items.map((item) => `- ${item.title}, ${item.sizeDimensions}, ${item.frameLabel} × ${item.qty}: $${item.unitPrice * item.qty}`);
    return [
      `Hello ${order.customer_name},`,
      '',
      `Thank you for your order ${order.order_number}. It has reached the studio in Arusha.`,
      `Invoice ${invoiceNumber} is ready to view: /invoice/${invoiceNumber}`,
      '',
      ...lines,
      '',
      `Subtotal: $${order.subtotal}`,
      `Shipping: ${order.shipping === 0 ? 'Complimentary' : `$${order.shipping}`}`,
      `Total: $${order.total}`,
      '',
      'Payment in this demo store is simulated, so no card has been charged. James reviews every order and will follow up about printing and delivery.',
      '',
      'James Mbise',
      'Arusha, Tanzania',
    ].join('\n');
  }

  async function ensureCustomerNotice(order, invoiceNumber) {
    const existing = rows(await db.from('customer_notices')
      .select('id,status,subject,body').eq('order_id', order.id).limit(1));
    if (existing?.length) return existing[0];
    const record = {
      order_id: order.id,
      order_number: order.order_number,
      email: order.email,
      phone: order.phone,
      subject: `Order ${order.order_number} received — James Mbise`,
      body: receiptText(order, invoiceNumber),
      status: 'ready',
      created_at: now(),
    };
    const inserted = rows(await db.from('customer_notices').insert(record).select('id,status,subject,body'));
    return inserted?.[0] || null;
  }

  async function seatsTaken(groupId) {
    const requests = rows(await db.from('safari_requests')
      .select('party_size,status').eq('group_id', groupId).limit(500));
    return (requests || []).filter((row) => row.status === 'confirmed')
      .reduce((sum, row) => sum + (row.party_size || 0), 0);
  }

  async function countRows(table) {
    const data = rows(await db.from(table).select('id').limit(1000));
    return data?.length || 0;
  }

  const store = storeApplication({
    db, requireAdmin, fail, rows, now, text, optionalText, emailOf, phoneOf,
    integerOf, imageOf, uniqueSlug, addNotification, upsertContact, input,
  });

  function demoResponse(path, method, fail) {
    if (path === '/api/studio/logout' || path === '/api/studio/session' || path === '/api/studio/account') {
      return null;
    }
    if (method !== 'GET') fail('demo_read_only', 403);
    if (path === '/api/admin/overview') {
      return Response.json({
        counts: { orders: 1, contacts: 1, conversations: 1, campaigns: 1, posts: 1, groups: 1, requests: 1, invoices: 1, newOrders: 1, newRequests: 1 },
        recentOrders: [DEMO_ORDER],
        recentChats: [DEMO_CHAT],
        alerts: [DEMO_ALERT],
        demo: true,
        readOnly: true,
      });
    }
    if (path === '/api/admin/orders') {
      return Response.json({ orders: [{ ...DEMO_ORDER, invoice: DEMO_INVOICE, notice: DEMO_NOTICE }], demo: true });
    }
    if (path === '/api/admin/invoices/profiles') {
      return Response.json({ profiles: Object.values(DEFAULT_PROFILES), demo: true });
    }
    if (path === '/api/admin/invoices') {
      return Response.json({ invoices: [DEMO_INVOICE_VIEW], demo: true });
    }
    if (path === `/api/admin/invoices/${DEMO_INVOICE_ID}`) {
      return Response.json({ invoice: DEMO_INVOICE_VIEW, payments: [], events: [], demo: true });
    }
    if (path === '/api/admin/chats') {
      return Response.json({ chats: [DEMO_CHAT], demo: true });
    }
    if (path === `/api/admin/chats/${DEMO_CHAT_ID}`) {
      return Response.json({
        chat: DEMO_CHAT,
        messages: DEMO_MESSAGES,
        ownerEmail: 'demo@example.com',
        whatsapp: '+255 700 000 000',
        demo: true,
      });
    }
    if (path === '/api/admin/contacts') {
      return Response.json({ contacts: [DEMO_CONTACT], demo: true });
    }
    if (path === '/api/admin/posts') {
      return Response.json({ posts: [DEMO_POST], demo: true });
    }
    if (path === '/api/admin/safari-groups') {
      return Response.json({ groups: [DEMO_GROUP], demo: true });
    }
    if (path === '/api/admin/safari-requests') {
      return Response.json({ requests: [DEMO_REQUEST], demo: true });
    }
    if (path === '/api/admin/campaigns') {
      return Response.json({ campaigns: [DEMO_CAMPAIGN], demo: true });
    }
    if (path === '/api/admin/alerts') {
      return Response.json({ alerts: [DEMO_ALERT], ownerEmail: 'demo@example.com', whatsapp: '+255 700 000 000', demo: true });
    }
    if (path === '/api/admin/store/summary') {
      return Response.json({
        catalogue: 'demo',
        counts: {
          products: DEMO_ADMIN_PRODUCTS.length,
          activeProducts: DEMO_ADMIN_PRODUCTS.filter((product) => product.status === 'active').length,
          demoProducts: DEMO_ADMIN_PRODUCTS.length,
          orders: 1,
          awaitingPayment: 0,
          paidOrders: 1,
          designs: 1,
          zones: DEMO_ZONES.length,
          discounts: 1,
          inquiries: 1,
        },
        revenue: DEMO_STORE_ORDER.total,
        awaitingValue: 0,
        topProducts: [{ slug: DEMO_STORE_ITEM.slug, name: DEMO_STORE_ITEM.name, qty: 1, value: DEMO_STORE_ITEM.price }],
        lowStock: DEMO_ADMIN_PRODUCTS.filter((product) => product.available <= 3).map((product) => ({
          slug: product.slug,
          name: product.name,
          stock: product.available,
        })),
        recentOrders: [DEMO_STORE_ORDER],
        demo: true,
      });
    }
    if (path === '/api/admin/store/products') {
      return Response.json({ products: DEMO_ADMIN_PRODUCTS, catalogue: 'demo', demoCount: DEMO_ADMIN_PRODUCTS.length, demo: true });
    }
    if (path === '/api/admin/store/designs') {
      return Response.json({ designs: [DEMO_DESIGN], demo: true });
    }
    if (path === '/api/admin/store/orders') {
      return Response.json({ orders: [DEMO_STORE_ORDER], demo: true });
    }
    if (path === '/api/admin/store/shipping-zones') {
      return Response.json({ zones: DEMO_ZONES, demo: true });
    }
    if (path === '/api/admin/store/discounts') {
      return Response.json({ discounts: [DEMO_DISCOUNT], demo: true });
    }
    if (path === '/api/admin/store/inquiries') {
      return Response.json({ inquiries: [DEMO_INQUIRY], demo: true });
    }
    if (path === '/api/admin/security') {
      return Response.json({
        ready: true,
        lastError: null,
        summary: { events24h: 0, rateLimited24h: 0, blocked24h: 0, botLike24h: 0, unique24h: 0, pruned: 0 },
        topRoutes: [],
        events: [],
        blocks: [],
        settings: { overlay_enabled: true, overlay_text: 'James Mbise · Demo', overlay_opacity: 16, rate_limit_enabled: true, log_retention_days: 30 },
        photos: { count: 12, totalBytes: 5 * 1024 * 1024, maxEdge: 1600 },
        demo: true,
      });
    }
    if (path.startsWith('/api/admin/')) fail('demo_read_only', 403);
    if (path.startsWith('/api/customer/') || path.startsWith('/api/invoices/') || path === '/api/chat') {
      fail('demo_read_only', 403);
    }
    return null;
  }

  return async (ctx) => {
    const request = ctx.request;
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';

    if (path === '/api/health' && request.method === 'GET') {
      return Response.json({ ok: true, backend, ...(health ? health() : {}) });
    }

    const demoSession = await studio.validateSession(request);
    if (demoSession.state === 'valid' && demoSession.session.demo) {
      const demoResult = demoResponse(path, request.method, fail);
      if (demoResult) return demoResult;
    }

    // ---- request protection: rate limits, blocks, suspicious-activity log --
    const blocked = await security.inspect(ctx, path);
    if (blocked) return blocked;

    // ---- invoices: admin desk, public verification, provider webhook ------
    const invoiceResponse = await invoices(ctx, path);
    if (invoiceResponse) return invoiceResponse;

    // ---- public: checkout -------------------------------------------------
    if (path === '/api/orders' && request.method === 'POST') {
      const body = await input(request);
      const key = typeof body?.key === 'string' ? body.key : '';
      if (!uuid(key)) fail('invalid_input', 400);
      const name = text(body?.name, 1, 120);
      const email = emailOf(body?.email);
      const phone = text(body?.phone, 5, 40);
      const address = text(body?.address, 5, 400);
      const notes = optionalText(body?.notes, 600);
      const newsletter = body?.newsletter === true;
      if (!name || !email || !phone || !address) fail('invalid_input', 400);
      if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 20) fail('invalid_input', 400);

      const items = [];
      for (const raw of body.items) {
        const work = CATALOG[raw?.slug];
        const size = SIZES[raw?.size];
        const frame = FRAMES[raw?.frame];
        const qty = raw?.qty;
        if (!work || !size || !frame || !Number.isInteger(qty) || qty < 1 || qty > 10) fail('invalid_input', 400);
        items.push({
          workSlug: raw.slug,
          title: work.title,
          image: work.image,
          sizeLabel: size.label,
          sizeDimensions: size.dimensions,
          frameLabel: frame.label,
          qty,
          unitPrice: size.price + frame.price,
        });
      }
      const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
      const shipping = subtotal >= 300 ? 0 : 18;
      const total = subtotal + shipping;

      const record = {
        idempotency_key: key,
        order_number: makeOrderNumber(),
        customer_name: name,
        email,
        phone,
        address,
        notes,
        items,
        subtotal,
        shipping,
        total,
        status: 'new',
        created_at: now(),
      };
      const inserted = rows(await db.from('orders')
        .insertIfAbsent(record, { onConflict: 'idempotency_key' })
        .select('id,order_number,created_at'));
      let settled = inserted?.[0];
      let stored = null;
      if (!settled) {
        const existing = rows(await db.from('orders')
          .select('id,order_number,created_at,customer_name,email,phone,address,items,subtotal,shipping,total')
          .eq('idempotency_key', key).limit(1));
        if (!existing?.length) fail('order_unavailable', 503);
        settled = existing[0];
        stored = existing[0];
      } else {
        stored = { ...record, ...settled };
        await upsertContact({ email, name, phone, source: 'checkout', optIn: newsletter });
        await addNotification({
          kind: 'order',
          reference: settled.order_number,
          subject: `New order ${settled.order_number} — $${total}`,
          body: `${name} placed order ${settled.order_number} for $${total}. Contact: ${email} / ${phone}. Ship to: ${address}.`,
        });
      }
      const invoice = await ensureInvoice(stored);
      const notice = await ensureCustomerNotice(stored, invoice.invoice_number);
      return Response.json({
        number: settled.order_number,
        placedAt: settled.created_at,
        name, email, phone, address,
        items, subtotal, shipping, total,
        invoiceNumber: invoice.invoice_number,
        invoiceStatus: invoice.status,
        noticeStatus: notice?.status || 'ready',
      }, { status: inserted?.length ? 201 : 200 });
    }

    // ---- public: journal --------------------------------------------------
    if (path === '/api/posts' && request.method === 'GET') {
      const posts = rows(await db.from('posts')
        .select('id,slug,title,excerpt,image,category,published_at,created_at')
        .eq('published', true)
        .order('published_at', { ascending: false }).limit(60));
      return Response.json({ posts: posts || [] });
    }
    const postMatch = path.match(/^\/api\/posts\/([a-z0-9-]{1,120})$/);
    if (postMatch && request.method === 'GET') {
      const posts = rows(await db.from('posts')
        .select('id,slug,title,excerpt,body,image,category,published_at,created_at')
        .eq('slug', postMatch[1]).eq('published', true).limit(1));
      if (!posts?.length) fail('not_found', 404);
      return Response.json({ post: posts[0] });
    }

    // ---- public: safari groups ------------------------------------------
    if (path === '/api/safari-groups' && request.method === 'GET') {
      const groups = rows(await db.from('safari_groups')
        .select('id,slug,title,destination,start_date,end_date,price,deposit,seats,description,image,status,itinerary,created_at')
        .order('start_date', { ascending: true }).limit(40));
      const visible = (groups || []).filter((group) => group.status !== 'closed');
      const enriched = [];
      for (const group of visible) {
        enriched.push({ ...group, seatsTaken: await seatsTaken(group.id) });
      }
      return Response.json({ groups: enriched });
    }
    const groupMatch = path.match(/^\/api\/safari-groups\/([a-z0-9-]{1,120})$/);
    if (groupMatch && request.method === 'GET') {
      const groups = rows(await db.from('safari_groups')
        .select('id,slug,title,destination,start_date,end_date,price,deposit,seats,description,itinerary,image,status,created_at')
        .eq('slug', groupMatch[1]).limit(1));
      if (!groups?.length || groups[0].status === 'closed') fail('not_found', 404);
      const group = groups[0];
      return Response.json({ group: { ...group, seatsTaken: await seatsTaken(group.id) } });
    }
    const joinMatch = path.match(/^\/api\/safari-groups\/([a-z0-9-]{1,120})\/join$/);
    if (joinMatch && request.method === 'POST') {
      const body = await input(request);
      const name = text(body?.name, 1, 120);
      const email = emailOf(body?.email);
      const phone = phoneOf(body?.phone);
      const message = optionalText(body?.message, 1200);
      const partySize = integerOf(body?.partySize, 1, 8);
      if (!name || !email || !phone || !partySize) fail('invalid_input', 400);
      const groups = rows(await db.from('safari_groups')
        .select('id,slug,title,start_date,end_date,seats,status').eq('slug', joinMatch[1]).limit(1));
      if (!groups?.length) fail('not_found', 404);
      const group = groups[0];
      if (group.status !== 'open') fail('group_unavailable', 409);
      const taken = await seatsTaken(group.id);
      if (taken + partySize > group.seats) fail('group_full', 409);
      const inserted = rows(await db.from('safari_requests').insert({
        group_id: group.id,
        name, email, phone,
        party_size: partySize,
        message,
        status: 'new',
        created_at: now(),
      }).select('id'));
      await upsertContact({ email, name, phone, source: 'safari', optIn: false });
      await addNotification({
        kind: 'safari',
        reference: group.slug,
        subject: `Safari group request — ${group.title}`,
        body: `${name} asked to join ${group.title} (${group.start_date} to ${group.end_date}) for ${partySize} ${partySize === 1 ? 'guest' : 'guests'}. Contact: ${email} / ${phone}.${message ? `\n\nNote: ${message}` : ''}`,
      });
      return Response.json({ ok: true, requestId: inserted?.[0]?.id || null, group: group.title }, { status: 201 });
    }

    // ---- public: contact form --------------------------------------------
    if (path === '/api/contact' && request.method === 'POST') {
      const body = await input(request);
      const name = text(body?.name, 1, 120);
      const email = emailOf(body?.email);
      const phone = optionalText(body?.phone, 40);
      const topic = text(body?.topic, 1, 120);
      const message = text(body?.message, 1, 4000);
      const newsletter = body?.newsletter === true;
      if (!name || !email || !topic || !message) fail('invalid_input', 400);
      if (phone && !phoneOf(phone)) fail('invalid_input', 400);
      await upsertContact({ email, name, phone: phone || null, source: 'contact', optIn: newsletter });
      const updated = rows(await db.from('contacts')
        .update({ topic, message, updated_at: now(), source: 'contact' })
        .eq('email', email).select('id'));
      if (!updated?.length) fail('contact_unavailable', 503);
      await addNotification({
        kind: 'inquiry',
        reference: email,
        subject: `Website inquiry — ${topic}`,
        body: `${name} (${email}${phone ? `, ${phone}` : ''}) wrote about ${topic}:\n\n${message}`,
      });
      return Response.json({ ok: true }, { status: 201 });
    }

    // ---- public: live chat ------------------------------------------------
    if (path === '/api/chat' && request.method === 'POST') {
      const body = await input(request);
      const visitorKey = typeof body?.visitorKey === 'string' ? body.visitorKey : '';
      if (!uuid(visitorKey)) fail('invalid_input', 400);
      const name = optionalText(body?.name, 120);
      const email = body?.email ? emailOf(body.email) : null;
      const phoneRaw = optionalText(body?.phone, 40);
      if (body?.email && !email) fail('invalid_input', 400);
      if (phoneRaw && !phoneOf(phoneRaw)) fail('invalid_input', 400);
      const phone = phoneRaw || null;
      const messageBody = text(body?.body, 1, 2000);
      if (!messageBody) fail('invalid_input', 400);

      const created = rows(await db.from('conversations')
        .insertIfAbsent({ visitor_key: visitorKey, name, email, phone }, { onConflict: 'visitor_key' })
        .select('id,unread_for_owner'));
      let conversation = created?.[0];
      if (!conversation) {
        const existing = rows(await db.from('conversations')
          .select('id,unread_for_owner').eq('visitor_key', visitorKey).limit(1));
        if (!existing?.length) fail('chat_unavailable', 503);
        conversation = existing[0];
      }
      const stamp = now();
      const message = rows(await db.from('messages').insert({
        conversation_id: conversation.id, sender: 'customer', body: messageBody, created_at: stamp,
      }).select('id,created_at'));
      const patch = { last_message_at: stamp, unread_for_owner: (conversation.unread_for_owner || 0) + 1 };
      if (name) patch.name = name;
      if (email) patch.email = email;
      if (phone) patch.phone = phone;
      rows(await db.from('conversations').update(patch).eq('id', conversation.id).select('id'));
      if (email) await upsertContact({ email, name, phone, source: 'chat', optIn: false });
      await addNotification({
        kind: 'message',
        reference: conversation.id,
        subject: `New chat message from ${name || 'a website visitor'}`,
        body: `${name || 'A visitor'}${email ? ` (${email})` : ''}${phone ? ` / ${phone}` : ''}:\n\n${messageBody}`,
      });
      return Response.json({
        id: message?.[0]?.id,
        createdAt: message?.[0]?.created_at || stamp,
        conversationId: conversation.id,
      }, { status: 201 });
    }
    if (path === '/api/chat' && request.method === 'GET') {
      const visitorKey = new URL(request.url).searchParams.get('visitorKey') || '';
      if (!uuid(visitorKey)) fail('invalid_input', 400);
      const found = rows(await db.from('conversations').select('id').eq('visitor_key', visitorKey).limit(1));
      if (!found?.length) return Response.json({ messages: [] });
      const messages = rows(await db.from('messages')
        .select('id,sender,body,created_at').eq('conversation_id', found[0].id)
        .order('created_at', { ascending: true }).limit(300));
      return Response.json({
        messages: (messages || []).map((item) => ({
          id: item.id, sender: item.sender, body: item.body, createdAt: item.created_at,
        })),
      });
    }

    // ---- studio account ----------------------------------------------------
    const studioResponse = await studio(ctx, path);
    if (studioResponse) return studioResponse;

    // ---- customer account --------------------------------------------------
    const customerResponse = await customer(ctx, path);
    if (customerResponse) return customerResponse;

    // ---- security settings, dashboard and blocks --------------------------
    const securityResponse = await security.routes(ctx, path);
    if (securityResponse) return securityResponse;

    // ---- owner: overview and orders ---------------------------------------
    if (path === '/api/admin/overview' && request.method === 'GET') {
      await requireAdmin(ctx);
      const [orders, contacts, conversations, campaigns, posts, groups, requests, invoices, manualInvoices] = await Promise.all([
        countRows('orders'), countRows('contacts'), countRows('conversations'), countRows('campaigns'),
        countRows('posts'), countRows('safari_groups'), countRows('safari_requests'), countRows('invoices'),
        countRows(MANUAL_INVOICE_TABLE),
      ]);
      const recentOrders = rows(await db.from('orders')
        .select('id,order_number,customer_name,total,status,created_at')
        .order('created_at', { ascending: false }).limit(8));
      const recentChats = rows(await db.from('conversations')
        .select('id,name,email,phone,unread_for_owner,last_message_at')
        .order('last_message_at', { ascending: false }).limit(8));
      const newOrders = rows(await db.from('orders').select('id').eq('status', 'new').limit(500));
      const newRequests = rows(await db.from('safari_requests').select('id').eq('status', 'new').limit(500));
      const alerts = rows(await db.from('notifications')
        .select('id,kind,subject,body,created_at')
        .order('created_at', { ascending: false }).limit(10));
      return Response.json({
        counts: {
          orders, contacts, conversations, campaigns, posts, groups, invoices: invoices + manualInvoices,
          newOrders: newOrders?.length || 0,
          newRequests: newRequests?.length || 0,
          requests,
        },
        recentOrders: recentOrders || [],
        recentChats: recentChats || [],
        alerts: alerts || [],
      });
    }
    if (path === '/api/admin/orders' && request.method === 'GET') {
      await requireAdmin(ctx);
      const [orders, invoices, notices] = await Promise.all([
        db.from('orders')
          .select('id,order_number,customer_name,email,phone,address,notes,items,subtotal,shipping,total,status,created_at')
          .order('created_at', { ascending: false }).limit(200),
        db.from('invoices')
          .select('id,order_id,invoice_number,status,total,issued_at')
          .order('issued_at', { ascending: false }).limit(300),
        db.from('customer_notices')
          .select('id,order_id,order_number,email,phone,subject,body,status,created_at')
          .order('created_at', { ascending: false }).limit(300),
      ]);
      const invoiceByOrder = new Map((rows(invoices) || []).map((row) => [row.order_id, row]));
      const noticeByOrder = new Map((rows(notices) || []).map((row) => [row.order_id, row]));
      const enriched = (rows(orders) || []).map((order) => ({
        ...order,
        invoice: invoiceByOrder.get(order.id) || null,
        notice: noticeByOrder.get(order.id) || null,
      }));
      return Response.json({ orders: enriched });
    }
    const order = path.match(/^\/api\/admin\/orders\/([0-9a-f-]{36})$/);
    if (order && uuid(order[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      if (!ORDER_STATUSES.includes(body?.status)) fail('invalid_input', 400);
      const updated = rows(await db.from('orders')
        .update({ status: body.status }).eq('id', order[1]).select('id,status'));
      if (!updated?.length) fail('not_found', 404);
      return Response.json(updated[0]);
    }

    // ---- owner: conversations --------------------------------------------
    if (path === '/api/admin/chats' && request.method === 'GET') {
      await requireAdmin(ctx);
      const chats = rows(await db.from('conversations')
        .select('id,name,email,phone,unread_for_owner,last_message_at,created_at')
        .order('last_message_at', { ascending: false }).limit(100));
      return Response.json({ chats: chats || [] });
    }
    const chat = path.match(/^\/api\/admin\/chats\/([0-9a-f-]{36})$/);
    if (chat && uuid(chat[1]) && request.method === 'GET') {
      await requireAdmin(ctx);
      const found = rows(await db.from('conversations')
        .select('id,name,email,phone,unread_for_owner,last_message_at')
        .eq('id', chat[1]).limit(1));
      if (!found?.length) fail('not_found', 404);
      const messages = rows(await db.from('messages')
        .select('id,sender,body,created_at').eq('conversation_id', chat[1])
        .order('created_at', { ascending: true }).limit(300));
      return Response.json({ chat: found[0], messages: messages || [] });
    }
    const reply = path.match(/^\/api\/admin\/chats\/([0-9a-f-]{36})\/reply$/);
    if (reply && uuid(reply[1]) && request.method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request);
      const messageBody = text(body?.body, 1, 2000);
      if (!messageBody) fail('invalid_input', 400);
      const found = rows(await db.from('conversations').select('id').eq('id', reply[1]).limit(1));
      if (!found?.length) fail('not_found', 404);
      const stamp = now();
      rows(await db.from('messages').insert({
        conversation_id: reply[1], sender: 'owner', body: messageBody, created_at: stamp,
      }).select('id'));
      rows(await db.from('conversations')
        .update({ last_message_at: stamp, unread_for_owner: 0 })
        .eq('id', reply[1]).select('id'));
      return Response.json({ ok: true }, { status: 201 });
    }

    // ---- owner: contacts and broadcasts ----------------------------------
    if (path === '/api/admin/contacts' && request.method === 'GET') {
      await requireAdmin(ctx);
      const contacts = rows(await db.from('contacts')
        .select('id,email,name,phone,source,topic,message,marketing_opt_in,created_at,updated_at')
        .order('created_at', { ascending: false }).limit(500));
      return Response.json({ contacts: contacts || [] });
    }
    if (path === '/api/admin/campaigns' && request.method === 'GET') {
      const { admin } = await requireAdmin(ctx);
      const campaigns = rows(await db.from('campaigns')
        .select('id,subject,body,recipient_count,sent_count,status,created_at')
        .order('created_at', { ascending: false }).limit(50));
      return Response.json({ campaigns: campaigns || [], ownerEmail: ownerEmail(admin) });
    }
    if (path === '/api/admin/campaigns' && request.method === 'POST') {
      const { admin } = await requireAdmin(ctx);
      const body = await input(request);
      const subject = text(body?.subject, 1, 200);
      const message = text(body?.body, 1, 5000);
      if (!subject || !message) fail('invalid_input', 400);
      const audience = rows(await db.from('contacts')
        .select('email').eq('marketing_opt_in', true)
        .order('created_at', { ascending: false }).limit(500));
      const recipients = (audience || []).map((row) => row.email);
      const inserted = rows(await db.from('campaigns').insert({
        subject, body: message,
        recipient_count: recipients.length,
        sent_count: 0,
        channel: 'email',
        status: recipients.length ? 'ready_to_send' : 'no_recipients',
        created_at: now(),
      }).select('id,status,recipient_count'));
      return Response.json({
        campaign: inserted?.[0] || null,
        recipients: recipients.slice(0, 20),
        ownerEmail: ownerEmail(admin),
      }, { status: 201 });
    }

    // ---- owner: alerts ----------------------------------------------------
    if (path === '/api/admin/alerts' && request.method === 'GET') {
      const { admin } = await requireAdmin(ctx);
      const alerts = rows(await db.from('notifications')
        .select('id,kind,reference,subject,body,created_at')
        .order('created_at', { ascending: false }).limit(100));
      return Response.json({ alerts: alerts || [], ownerEmail: ownerEmail(admin), whatsapp: OWNER_WHATSAPP });
    }

    // ---- owner: journal posts --------------------------------------------
    if (path === '/api/admin/posts' && request.method === 'GET') {
      await requireAdmin(ctx);
      const posts = rows(await db.from('posts')
        .select('id,slug,title,excerpt,body,image,category,published,published_at,created_at,updated_at')
        .order('created_at', { ascending: false }).limit(100));
      return Response.json({ posts: posts || [] });
    }
    if (path === '/api/admin/posts' && request.method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const title = text(body?.title, 2, 160);
      const postBody = text(body?.body, 20, 20000);
      if (!title || !postBody) fail('invalid_input', 400);
      const published = body?.published === true;
      const slug = await uniqueSlug('posts', optionalText(body?.slug, 120) || title);
      const inserted = rows(await db.from('posts').insert({
        slug,
        title,
        excerpt: optionalText(body?.excerpt, 400),
        body: postBody,
        image: imageOf(body?.image),
        category: optionalText(body?.category, 60) || 'Field notes',
        published,
        published_at: published ? now() : null,
        created_at: now(),
        updated_at: now(),
      }).select('id,slug,title,published,created_at'));
      return Response.json({ post: inserted?.[0] || null }, { status: 201 });
    }
    const adminPost = path.match(/^\/api\/admin\/posts\/([0-9a-f-]{36})$/);
    if (adminPost && uuid(adminPost[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const found = rows(await db.from('posts').select('id,slug,published').eq('id', adminPost[1]).limit(1));
      if (!found?.length) fail('not_found', 404);
      const patch = { updated_at: now() };
      if (body.title !== undefined) patch.title = text(body.title, 2, 160) || fail('invalid_input', 400);
      if (body.body !== undefined) patch.body = text(body.body, 20, 20000) || fail('invalid_input', 400);
      if (body.excerpt !== undefined) patch.excerpt = optionalText(body.excerpt, 400);
      if (body.category !== undefined) patch.category = optionalText(body.category, 60) || 'Field notes';
      if (body.image !== undefined) patch.image = imageOf(body.image);
      if (body.slug !== undefined) patch.slug = await uniqueSlug('posts', body.slug, adminPost[1]);
      if (body.published !== undefined) {
        patch.published = body.published === true;
        if (patch.published && !found[0].published) patch.published_at = now();
      }
      const updated = rows(await db.from('posts').update(patch).eq('id', adminPost[1]).select('id,slug,title,published,updated_at'));
      return Response.json({ post: updated?.[0] || null });
    }

    // ---- owner: safari groups and requests --------------------------------
    if (path === '/api/admin/safari-groups' && request.method === 'GET') {
      await requireAdmin(ctx);
      const groups = rows(await db.from('safari_groups')
        .select('id,slug,title,destination,start_date,end_date,price,deposit,seats,description,itinerary,image,status,created_at,updated_at')
        .order('start_date', { ascending: true }).limit(100));
      const enriched = [];
      for (const group of groups || []) {
        enriched.push({ ...group, seatsTaken: await seatsTaken(group.id) });
      }
      return Response.json({ groups: enriched });
    }
    if (path === '/api/admin/safari-groups' && request.method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const title = text(body?.title, 2, 160);
      const destination = text(body?.destination, 1, 120);
      const start = dateOf(body?.start_date);
      const end = dateOf(body?.end_date);
      const description = text(body?.description, 5, 4000);
      const price = integerOf(body?.price, 0, 1000000);
      const deposit = body?.deposit === undefined || body?.deposit === '' ? null : integerOf(body?.deposit, 0, 1000000);
      const seats = integerOf(body?.seats, 1, 40);
      const status = GROUP_STATUSES.includes(body?.status) ? body.status : 'open';
      if (!title || !destination || !start || !end || !description || price === null || seats === null) fail('invalid_input', 400);
      if (end < start) fail('invalid_input', 400);
      const slug = await uniqueSlug('safari_groups', optionalText(body?.slug, 120) || title);
      const inserted = rows(await db.from('safari_groups').insert({
        slug, title, destination,
        start_date: start, end_date: end,
        price, deposit, seats, description,
        itinerary: optionalText(body?.itinerary, 8000),
        image: imageOf(body?.image),
        status,
        created_at: now(), updated_at: now(),
      }).select('id,slug,title,status'));
      return Response.json({ group: inserted?.[0] || null }, { status: 201 });
    }
    const adminGroup = path.match(/^\/api\/admin\/safari-groups\/([0-9a-f-]{36})$/);
    if (adminGroup && uuid(adminGroup[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request, 65536);
      const found = rows(await db.from('safari_groups').select('id,seats').eq('id', adminGroup[1]).limit(1));
      if (!found?.length) fail('not_found', 404);
      const patch = { updated_at: now() };
      if (body.title !== undefined) patch.title = text(body.title, 2, 160) || fail('invalid_input', 400);
      if (body.destination !== undefined) patch.destination = text(body.destination, 1, 120) || fail('invalid_input', 400);
      if (body.start_date !== undefined) patch.start_date = dateOf(body.start_date) || fail('invalid_input', 400);
      if (body.end_date !== undefined) patch.end_date = dateOf(body.end_date) || fail('invalid_input', 400);
      if (body.description !== undefined) patch.description = text(body.description, 5, 4000) || fail('invalid_input', 400);
      if (body.price !== undefined) {
        const price = integerOf(body.price, 0, 1000000);
        if (price === null) fail('invalid_input', 400);
        patch.price = price;
      }
      if (body.deposit !== undefined) patch.deposit = body.deposit === '' || body.deposit === null ? null : integerOf(body.deposit, 0, 1000000);
      if (body.seats !== undefined) {
        const seats = integerOf(body.seats, 1, 40);
        if (seats === null) fail('invalid_input', 400);
        patch.seats = seats;
      }
      if (body.itinerary !== undefined) patch.itinerary = optionalText(body.itinerary, 8000);
      if (body.image !== undefined) patch.image = imageOf(body.image);
      if (body.status !== undefined) {
        if (!GROUP_STATUSES.includes(body.status)) fail('invalid_input', 400);
        patch.status = body.status;
      }
      if (body.slug !== undefined) patch.slug = await uniqueSlug('safari_groups', body.slug, adminGroup[1]);
      const updated = rows(await db.from('safari_groups').update(patch).eq('id', adminGroup[1]).select('id,slug,title,status,seats'));
      return Response.json({ group: updated?.[0] || null });
    }
    if (path === '/api/admin/safari-requests' && request.method === 'GET') {
      await requireAdmin(ctx);
      const requests = rows(await db.from('safari_requests')
        .select('id,group_id,name,email,phone,party_size,message,status,created_at')
        .order('created_at', { ascending: false }).limit(300));
      return Response.json({ requests: requests || [] });
    }
    const adminRequest = path.match(/^\/api\/admin\/safari-requests\/([0-9a-f-]{36})$/);
    if (adminRequest && uuid(adminRequest[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      if (!REQUEST_STATUSES.includes(body?.status)) fail('invalid_input', 400);
      const found = rows(await db.from('safari_requests')
        .select('id,group_id,party_size,status').eq('id', adminRequest[1]).limit(1));
      if (!found?.length) fail('not_found', 404);
      if (body.status === 'confirmed') {
        const group = rows(await db.from('safari_groups').select('seats').eq('id', found[0].group_id).limit(1));
        const requests = rows(await db.from('safari_requests')
          .select('id,party_size,status').eq('group_id', found[0].group_id).limit(500));
        const occupied = (requests || [])
          .filter((row) => row.status === 'confirmed' && row.id !== found[0].id)
          .reduce((sum, row) => sum + row.party_size, 0);
        if (!group?.length || occupied + found[0].party_size > group[0].seats) fail('group_full', 409);
      }
      const updated = rows(await db.from('safari_requests')
        .update({ status: body.status }).eq('id', adminRequest[1]).select('id,status'));
      if (!updated?.length) fail('not_found', 404);
      return Response.json(updated[0]);
    }

    // ---- owner: customer notices ----------------------------------------
    const adminNotice = path.match(/^\/api\/admin\/notices\/([0-9a-f-]{36})$/);
    if (adminNotice && uuid(adminNotice[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      if (body?.status !== 'ready' && body?.status !== 'sent') fail('invalid_input', 400);
      const updated = rows(await db.from('customer_notices')
        .update({ status: body.status }).eq('id', adminNotice[1]).select('id,status'));
      if (!updated?.length) fail('not_found', 404);
      return Response.json(updated[0]);
    }

    const storeResponse = await store(ctx, path);
    if (storeResponse) return storeResponse;

    fail('not_found', 404);
  };
}
