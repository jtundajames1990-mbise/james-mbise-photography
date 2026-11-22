// Business API for the James Mbise studio. Dependency injection is only for local tests.
// Public routes: checkout, contact capture, live chat. Owner routes require the
// studio account session (password + two-factor); the platform identity is only
// used to gate first-time studio setup and password reset.
import { storeApplication } from './store.mjs';
import { studioApplication } from './studio-auth.mjs';
import { customerApplication } from './customer-auth.mjs';
import { securityApplication } from './security.mjs';

export function application({ db, requireUser, verifyIdToken, BackendError, backend = 'sites', health = null }) {
  const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = (result) => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
  const now = () => new Date().toISOString();
  const OWNER_WHATSAPP = '255747534320';
  const OWNER_EMAIL = 'hello@jamesmbise.photo';
  const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'completed', 'cancelled'];
  const GROUP_STATUSES = ['open', 'full', 'closed'];
  const REQUEST_STATUSES = ['new', 'confirmed', 'declined'];
  const INVOICE_STATUSES = ['issued', 'sent', 'paid', 'void'];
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

  async function upsertContact({ email, name, phone, source, optIn }) {
    const inserted = rows(await db.from('contacts')
      .insertIfAbsent({ email, name, phone, source, marketing_opt_in: !!optIn }, { onConflict: 'email' })
      .select('id'));
    if (!inserted?.length) {
      const patch = { updated_at: now(), source };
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
      total: order.total,
      status: 'issued',
      notes: null,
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

  return async (ctx) => {
    const request = ctx.request;
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';

    if (path === '/api/health' && request.method === 'GET') {
      return Response.json({ ok: true, backend, ...(health ? health() : {}) });
    }

    // ---- request protection: rate limits, blocks, suspicious-activity log --
    const blocked = await security.inspect(ctx, path);
    if (blocked) return blocked;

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

    // ---- public: invoice lookup -----------------------------------------
    const invoiceMatch = path.match(/^\/api\/invoices\/(INV-[A-Z0-9]{6,12})$/);
    if (invoiceMatch && request.method === 'GET') {
      const invoices = rows(await db.from('invoices')
        .select('invoice_number,customer_name,email,phone,address,items,subtotal,shipping,total,status,notes,issued_at')
        .eq('invoice_number', invoiceMatch[1]).limit(1));
      if (!invoices?.length) fail('not_found', 404);
      return Response.json({ invoice: invoices[0] });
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
      const [orders, contacts, conversations, campaigns, posts, groups, requests, invoices] = await Promise.all([
        countRows('orders'), countRows('contacts'), countRows('conversations'), countRows('campaigns'),
        countRows('posts'), countRows('safari_groups'), countRows('safari_requests'), countRows('invoices'),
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
          orders, contacts, conversations, campaigns, posts, groups, invoices,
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

    // ---- owner: invoices and customer notices ----------------------------
    if (path === '/api/admin/invoices' && request.method === 'GET') {
      await requireAdmin(ctx);
      const invoices = rows(await db.from('invoices')
        .select('id,order_id,invoice_number,customer_name,email,phone,address,items,subtotal,shipping,total,status,notes,issued_at,updated_at')
        .order('issued_at', { ascending: false }).limit(200));
      return Response.json({ invoices: invoices || [] });
    }
    if (path === '/api/admin/invoices' && request.method === 'POST') {
      await requireAdmin(ctx);
      const body = await input(request);
      if (!uuid(body?.orderId)) fail('invalid_input', 400);
      const orders = rows(await db.from('orders')
        .select('id,order_number,customer_name,email,phone,address,items,subtotal,shipping,total')
        .eq('id', body.orderId).limit(1));
      if (!orders?.length) fail('not_found', 404);
      const invoice = await ensureInvoice(orders[0]);
      return Response.json({ invoice }, { status: 201 });
    }
    const adminInvoice = path.match(/^\/api\/admin\/invoices\/([0-9a-f-]{36})$/);
    if (adminInvoice && uuid(adminInvoice[1]) && request.method === 'PATCH') {
      await requireAdmin(ctx);
      const body = await input(request);
      if (!INVOICE_STATUSES.includes(body?.status)) fail('invalid_input', 400);
      const updated = rows(await db.from('invoices')
        .update({ status: body.status, updated_at: now() })
        .eq('id', adminInvoice[1]).select('id,status'));
      if (!updated?.length) fail('not_found', 404);
      return Response.json(updated[0]);
    }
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
