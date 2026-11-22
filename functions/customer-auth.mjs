// Customer accounts backed by Firebase Authentication. The browser signs in
// with the Firebase SDK and sends its ID token; the Function verifies the token
// and only then reads the customer's own orders. Guest checkout still works.

const BODY_LIMIT = 4096;
const NO_STORE = { 'cache-control': 'private, no-store' };
const STORE_ORDER_COLS =
  'id,order_number,items,subtotal,shipping,discount_total,total,currency,status,payment_status,city,country,created_at';
const PRINT_ORDER_COLS =
  'id,order_number,customer_name,items,subtotal,shipping,total,status,created_at';

const json = (body, init = {}) =>
  Response.json(body, { ...init, headers: { ...NO_STORE, ...(init.headers || {}) } });

export function customerApplication({ db, verifyIdToken, fail, rows, now, input }) {
  const textOf = (value, min, max) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length < min || trimmed.length > max) return null;
    return trimmed;
  };

  const phoneOf = (value) => {
    const phone = textOf(value, 5, 40);
    if (!phone || !/^[+0-9][0-9 ()-]{4,38}$/.test(phone)) return null;
    return phone;
  };

  function bearerToken(request) {
    const header = request.headers.get('authorization') || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    if (token.length < 100 || token.length > 4096) return null;
    return token;
  }

  async function identityOf(request) {
    const token = bearerToken(request);
    if (!token) fail('invalid_token', 401);
    let identity;
    try {
      identity = await verifyIdToken(token);
    } catch (error) {
      if (error?.code === 'auth_configuration') fail('auth_configuration', 503);
      fail('auth_unavailable', 503);
    }
    if (!identity?.uid || typeof identity.email !== 'string' || !identity.email) {
      fail('invalid_token', 401);
    }
    return identity;
  }

  const publicCustomer = (row) => ({
    email: row.email,
    name: row.name || null,
    phone: row.phone || null,
    emailVerified: row.email_verified === true,
    createdAt: row.created_at,
  });

  async function upsertCustomer(identity, body = null) {
    const email = identity.email.trim().toLowerCase();
    const stamp = now();
    const name = body?.name === undefined
      ? undefined
      : body.name === null || body.name === ''
        ? null
        : textOf(body.name, 1, 120);
    const phone = body?.phone === undefined
      ? undefined
      : body.phone === null || body.phone === ''
        ? null
        : phoneOf(body.phone);
    if (body?.name !== undefined && name === null && body.name !== null && body.name !== '') fail('invalid_input', 400);
    if (body?.phone !== undefined && phone === null && body.phone !== null && body.phone !== '') fail('invalid_input', 400);
    if (body?.marketingOptIn !== undefined && typeof body.marketingOptIn !== 'boolean') fail('invalid_input', 400);

    const found = rows(await db.from('customers')
      .select('id,email,name,phone,marketing_opt_in,email_verified,created_at')
      .eq('id', identity.uid).limit(1)) || [];

    const patch = {
      email,
      email_verified: identity.emailVerified === true,
      last_sign_in_at: stamp,
      updated_at: stamp,
    };
    if (name !== undefined) patch.name = name;
    if (phone !== undefined) patch.phone = phone;
    if (body?.marketingOptIn !== undefined) patch.marketing_opt_in = body.marketingOptIn;

    if (!found.length) {
      const record = {
        id: identity.uid,
        email,
        name: name === undefined ? identity.name || null : name,
        phone: phone === undefined ? null : phone,
        marketing_opt_in: body?.marketingOptIn === true,
        email_verified: identity.emailVerified === true,
        created_at: stamp,
        updated_at: stamp,
        last_sign_in_at: stamp,
      };
      let inserted = [];
      try {
        inserted = rows(await db.from('customers')
          .insertIfAbsent(record, { onConflict: 'id' }).select('id,email,name,phone,marketing_opt_in,email_verified,created_at'));
      } catch (error) {
        if (error?.code !== 'firestore_precondition') throw error;
      }
      if (inserted.length) return inserted[0];
    }

    const updated = rows(await db.from('customers')
      .update(patch).eq('id', identity.uid)
      .select('id,email,name,phone,marketing_opt_in,email_verified,created_at')) || [];
    if (!updated.length) fail('customer_unavailable', 503);
    return updated[0];
  }

  const publicOrder = (order) => ({
    id: order.id,
    kind: 'store',
    number: order.order_number,
    createdAt: order.created_at,
    status: order.status,
    paymentStatus: order.payment_status,
    subtotal: order.subtotal,
    shipping: order.shipping,
    discountTotal: order.discount_total || 0,
    total: order.total,
    currency: order.currency || 'TZS',
    city: order.city,
    country: order.country,
    testMode: true,
    items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
      name: item.name,
      variant: item.variantLabel || null,
      qty: Number(item.qty) || 0,
      price: Number(item.price) || 0,
      image: item.image || null,
      demo: item.demo === true,
    })),
  });

  const publicPrintOrder = (order) => ({
    id: order.id,
    kind: 'print',
    number: order.order_number,
    createdAt: order.created_at,
    status: order.status,
    paymentStatus: null,
    subtotal: order.subtotal,
    shipping: order.shipping,
    discountTotal: 0,
    total: order.total,
    currency: 'USD',
    city: null,
    country: null,
    testMode: false,
    items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
      name: item.title || 'Print',
      variant: [item.sizeDimensions, item.frameLabel].filter(Boolean).join(' · ') || null,
      qty: Number(item.qty) || 0,
      price: Number(item.unitPrice) || 0,
      image: null,
      demo: false,
    })),
  });

  return async function customer(ctx, path) {
    const request = ctx.request;
    if (!path.startsWith('/api/customer/')) return null;

    if (path === '/api/customer/session' && request.method === 'POST') {
      const identity = await identityOf(request);
      const body = await input(request, BODY_LIMIT);
      const customer = await upsertCustomer(identity, body);
      return json({ ok: true, customer: publicCustomer(customer) });
    }

    if (path === '/api/customer/account' && request.method === 'GET') {
      const identity = await identityOf(request);
      const customer = await upsertCustomer(identity);
      return json({ ok: true, customer: publicCustomer(customer) });
    }

    if (path === '/api/customer/profile' && request.method === 'PATCH') {
      const identity = await identityOf(request);
      const body = await input(request, BODY_LIMIT);
      const customer = await upsertCustomer(identity, body);
      return json({ ok: true, customer: publicCustomer(customer) });
    }

    if (path === '/api/customer/orders' && request.method === 'GET') {
      const identity = await identityOf(request);
      if (!identity.emailVerified) fail('email_unverified', 403);
      const email = identity.email.trim().toLowerCase();
      const [storeRows, printRows] = await Promise.all([
        db.from('store_orders').select(STORE_ORDER_COLS).eq('email', email)
          .order('created_at', { ascending: false }).limit(50),
        db.from('orders').select(PRINT_ORDER_COLS).eq('email', email)
          .order('created_at', { ascending: false }).limit(50),
      ]);
      const orders = [
        ...(rows(storeRows) || []).map(publicOrder),
        ...(rows(printRows) || []).map(publicPrintOrder),
      ].sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt))).slice(0, 50);
      return json({
        ok: true,
        orders,
        testMode: true,
        paymentNote:
          'Safari Store test mode: no payment provider is connected. The studio confirms payment and delivery directly.',
      });
    }

    fail('not_found', 404);
  };
}
