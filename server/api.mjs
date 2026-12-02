import { demoTables, venueSeed } from './demo.mjs';
import { qrSvg } from './qr.mjs';

const stages = ['received', 'preparing', 'ready', 'served'];
const identifier = /^[a-zA-Z0-9_-]{1,80}$/;
const opaque = /^[a-f0-9]{32}$/;
const requestKey = /^[a-f0-9-]{36}$/;
const photos = ['', 'paneer', 'pizza', 'latte', 'brownie'];
const encoder = new TextEncoder();
const demoPasswords = { owner: 'SaffronOwner24!', staff: 'EmberKitchen24!' };
const token = () => crypto.randomUUID().replaceAll('-', '');
const failure = (status, message) => Object.assign(new Error(message), { status });
const json = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const run = (db, query, ...args) => db.prepare(query).bind(...args).run();
const first = (db, query, ...args) => db.prepare(query).bind(...args).first();
const all = async (db, query, ...args) => (await db.prepare(query).bind(...args).all()).results;
const flag = (value) => Number(value === true || value === 1);
const publicMenu = 'id, name, category, description, price, image, vegetarian, popular, available, revision';
const orderFields = 'id, table_label, items, note, total, status, created_at, updated_at';

function text(value, maximum, minimum = 0) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (result.length < minimum || result.length > maximum) throw failure(400, 'Check the required fields and text lengths.');
  return result;
}

async function body(request) {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) throw failure(415, 'Expected a JSON request.');
  const reader = request.body?.getReader();
  let value = '';
  let bytes = 0;
  const decoder = new TextDecoder();
  if (!reader) throw failure(400, 'Missing request data.');
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 16384) {
      await reader.cancel();
      throw failure(413, 'Request is too large.');
    }
    value += decoder.decode(chunk.value, { stream: true });
  }
  try {
    const result = JSON.parse(value + decoder.decode());
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
    return result;
  } catch {
    throw failure(400, 'Invalid request data.');
  }
}

async function venue(db, demo) {
  const result = await first(db, 'SELECT * FROM venue WHERE id = 1');
  if (result) return result;
  await db.batch(venueSeed(db, demo));
  return first(db, 'SELECT * FROM venue WHERE id = 1');
}

function constantEqual(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

async function signature(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
  return Array.from(signed, byte => byte.toString(16).padStart(2, '0')).join('');
}

function sessionCookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `yw_session=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

async function getRole(request, secret) {
  if (!secret || secret.length < 32) return null;
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)yw_session=([^;]*)/)?.[1] ?? '';
  const [role, expires, mac] = cookie.split('.');
  if (!Object.hasOwn(demoPasswords, role) || !/^\d{13}$/.test(expires ?? '') || Number(expires) < Date.now() || !/^[a-f0-9]{64}$/.test(mac ?? '')) return null;
  const expected = await signature(secret, `${role}.${expires}`);
  return constantEqual(encoder.encode(expected), encoder.encode(mac)) ? role : null;
}

async function login(request, db, env) {
  const { role, password } = await body(request);
  if (typeof role !== 'string' || !Object.hasOwn(demoPasswords, role) || typeof password !== 'string' || password.length > 256) throw failure(400, 'Choose a role and enter its password.');
  const expected = (role === 'owner' ? env.OWNER_PASSWORD : env.STAFF_PASSWORD);
  if (!expected || expected.length < 14 || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw failure(503, 'Team access is waiting for server configuration.');
  const address = env.CLIENT_ADDRESS ?? request.headers.get('cf-connecting-ip') ?? 'global';
  const scope = `${role}:${address}`;
  const now = Date.now();
  const window = 15 * 60 * 1000;
  const limit = await first(db, `INSERT INTO login_limits (scope,window_at,attempts) VALUES (?,?,1)
    ON CONFLICT(scope) DO UPDATE SET
    attempts = CASE WHEN login_limits.window_at <= ? THEN 1 ELSE MIN(login_limits.attempts + 1, 9) END,
    window_at = CASE WHEN login_limits.window_at <= ? THEN excluded.window_at ELSE login_limits.window_at END
    RETURNING attempts`, scope, now, now - window, now - window);
  if (limit.attempts > 8) throw failure(429, 'Too many sign-in attempts. Try again in 15 minutes.');
  if (!constantEqual(await digest(password), await digest(expected))) throw failure(401, 'That password does not match the selected role.');
  await run(db, 'DELETE FROM login_limits WHERE scope = ? AND attempts = ?', scope, limit.attempts);
  const maxAge = 12 * 60 * 60;
  const value = `${role}.${now + maxAge * 1000}`;
  const signed = `${value}.${await signature(env.SESSION_SECRET, value)}`;
  return json({ role }, 200, { 'set-cookie': sessionCookie(request, signed, maxAge) });
}

const unpack = (order) => ({ ...order, items: JSON.parse(order.items) });

async function placeOrder(request, db) {
  const input = await body(request);
  if (!opaque.test(input.table ?? '') || !requestKey.test(input.request_key ?? '') || !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 24) throw failure(400, 'Choose a table and at least one menu item.');
  const note = text(input.note, 250);
  const existing = () => first(db, `SELECT ${orderFields}, token FROM orders WHERE request_key = ? AND table_id = ?`, input.request_key, input.table);
  const original = await existing();
  if (original) return json(unpack(original));
  const quantities = new Map();
  for (const item of input.items) {
    if (!item || typeof item.id !== 'string' || !identifier.test(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20 || !Number.isInteger(item.revision) || quantities.has(item.id)) throw failure(400, 'Check the quantities and menu items in your order.');
    quantities.set(item.id, item);
  }
  const menu = await all(db, `SELECT id,name,price,available,revision FROM menu WHERE id IN (${[...quantities].map(() => '?').join(',')})`, ...quantities.keys());
  if (menu.length !== quantities.size || menu.some(item => !item.available || item.revision !== quantities.get(item.id).revision)) throw failure(409, 'The menu changed while you were ordering. Review your updated cart and try again.');
  const items = menu.map(({ id, name, price }) => ({ id, name, price, quantity: quantities.get(id).quantity }));
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const now = Date.now();
  const id = token();
  const trackingToken = token();
  const unchanged = menu.map(() => 'EXISTS (SELECT 1 FROM menu WHERE id = ? AND revision = ? AND available = 1)').join(' AND ');
  const inserted = await run(db, `INSERT INTO orders (id,token,request_key,table_id,table_label,items,note,total,created_at,updated_at)
    SELECT ?,?,?,id,label,?,?,?,?,? FROM dining_tables WHERE id = ? AND active = 1
      AND EXISTS (SELECT 1 FROM venue WHERE id = 1 AND accepting = 1) AND ${unchanged}
    ON CONFLICT (request_key) DO NOTHING`, id, trackingToken, input.request_key, JSON.stringify(items), note, total, now, now, input.table, ...menu.flatMap(item => [item.id, item.revision]));
  const order = await existing();
  if (!order) throw failure(409, 'Ordering is paused, the table is inactive, or the menu changed. Refresh the menu and check with staff.');
  return json(unpack(order), inserted.meta.changes ? 201 : 200);
}

async function changeStatus(db, id, input) {
  const from = input.from;
  const next = input.status;
  const currentIndex = stages.indexOf(from);
  if (currentIndex < 0 || from === 'served' || (next !== stages[currentIndex + 1] && next !== 'cancelled')) throw failure(400, 'That order status change is unavailable.');
  const result = await run(db, 'UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?', next, Date.now(), id, from);
  if (!result.meta.changes) throw failure(409, 'This ticket has already changed. The queue will refresh.');
  return json({ ok: true });
}

function istDayStart(now) {
  const offset = 330 * 60 * 1000;
  return Math.floor((now + offset) / 86400000) * 86400000 - offset;
}

async function saveMenu(db, id, input) {
  const name = text(input.name, 65, 1);
  const category = text(input.category, 32, 1);
  const description = text(input.description, 180);
  const image = text(input.image, 400);
  if (!photos.includes(image)) {
    let url;
    try { url = new URL(image); } catch { /* Checked below. */ }
    if (!url || url.protocol !== 'https:' || url.username || url.password || !image.startsWith('https://')) throw failure(400, 'Enter a public HTTPS link for the menu photo.');
  }
  if (!Number.isInteger(input.price) || input.price < 1 || input.price > 1000000) throw failure(400, 'Enter a price between ₹0.01 and ₹10,000.');
  const fields = [name, category, description, input.price, image, flag(input.vegetarian), flag(input.popular), flag(input.available)];
  if (!id) {
    const created = token();
    await run(db, 'INSERT INTO menu (id,name,category,description,price,image,vegetarian,popular,available) VALUES (?,?,?,?,?,?,?,?,?)', created, ...fields);
    return json({ id: created }, 201);
  }
  const result = await run(db, 'UPDATE menu SET name=?,category=?,description=?,price=?,image=?,vegetarian=?,popular=?,available=?,revision=revision+1 WHERE id=? AND revision=?', ...fields, id, input.revision ?? null);
  if (!result.meta.changes) throw failure(409, 'This menu item changed. Reopen it to edit the latest version.');
  return json({ ok: true });
}

async function saveTable(db, id, input) {
  const label = text(input.label, 24, 1);
  if (!id) {
    const created = token();
    const result = await run(db, 'INSERT OR IGNORE INTO dining_tables (id,label,active) VALUES (?,?,?)', created, label, flag(input.active));
    if (!result.meta.changes) throw failure(409, 'A table with that name already exists.');
    return json({ id: created }, 201);
  }
  const result = await run(db, 'UPDATE OR IGNORE dining_tables SET label = ?, active = ? WHERE id = ?', label, flag(input.active), id);
  if (!result.meta.changes) throw failure(409, 'Check whether that table still exists or the name is in use.');
  return json({ ok: true });
}

export async function api(request, env) {
  const db = env.DB;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const demo = env.DEMO_MODE === '1';

  try {
    if (method !== 'GET' && request.headers.get('origin') && request.headers.get('origin') !== url.origin) throw failure(403, 'Open this page directly to continue.');
    if (path === '/api/session' && method === 'GET') return json({ role: await getRole(request, env.SESSION_SECRET), demo });
    if (path === '/api/login' && method === 'POST') return await login(request, db, env);
    if (path === '/api/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) });

    const config = await venue(db, demo);
    if (path === '/api/menu' && method === 'GET') {
      const requested = url.searchParams.get('table') || (demo ? demoTables[0][0] : '');
      const table = opaque.test(requested) ? await first(db, 'SELECT id,label,active FROM dining_tables WHERE id = ?', requested) : null;
      const items = await all(db, `SELECT ${publicMenu} FROM menu ORDER BY rowid`);
      return json({ venue: config, table, items, demo });
    }
    if (path === '/api/orders' && method === 'POST') return await placeOrder(request, db);
    const tracking = path.match(/^\/api\/track\/([a-f0-9]{32})$/);
    if (tracking && method === 'GET') {
      const order = await first(db, `SELECT ${orderFields} FROM orders WHERE token = ?`, tracking[1]);
      if (!order) throw failure(404, 'This order link could not be found.');
      return json(unpack(order));
    }

    const role = await getRole(request, env.SESSION_SECRET);
    if (!role) throw failure(401, 'Sign in to access the restaurant workspace.');
    if (path === '/api/kitchen' && method === 'GET') {
      const tickets = await all(db, `SELECT ${orderFields} FROM orders WHERE status IN ('received','preparing','ready') ORDER BY created_at LIMIT 200`);
      const closed = await all(db, `SELECT ${orderFields} FROM orders WHERE status IN ('served','cancelled') ORDER BY updated_at DESC LIMIT 40`);
      return json({ tickets: tickets.map(unpack), closed: closed.map(unpack) });
    }
    const update = path.match(/^\/api\/orders\/([a-f0-9]{32})$/);
    if (update && method === 'PATCH') return await changeStatus(db, update[1], await body(request));

    if (role !== 'owner') throw failure(403, 'Owner access is required for that action.');
    if (path === '/api/admin' && method === 'GET') {
      const [items, tables, stats, active, recent] = await Promise.all([
        all(db, `SELECT ${publicMenu} FROM menu ORDER BY rowid`),
        all(db, 'SELECT id,label,active FROM dining_tables ORDER BY label COLLATE NOCASE'),
        first(db, `SELECT COUNT(*) AS today, COALESCE(SUM(CASE WHEN status = 'served' THEN total ELSE 0 END),0) AS served_total FROM orders WHERE created_at >= ?`, istDayStart(Date.now())),
        first(db, "SELECT COUNT(*) AS count FROM orders WHERE status IN ('received','preparing','ready')"),
        all(db, `SELECT ${orderFields} FROM orders ORDER BY created_at DESC LIMIT 30`),
      ]);
      return json({ venue: config, items, tables, stats: { ...stats, active: active.count }, recent: recent.map(unpack) });
    }
    if (path === '/api/admin/venue' && method === 'PATCH') {
      const input = await body(request);
      if (typeof input.accepting === 'boolean' && input.name === undefined) {
        await run(db, 'UPDATE venue SET accepting = ? WHERE id = 1', flag(input.accepting));
      } else {
        await run(db, 'UPDATE venue SET name=?,location=?,hero_title=?,intro=? WHERE id=1', text(input.name, 50, 1), text(input.location, 50), text(input.hero_title, 70, 1), text(input.intro, 180));
      }
      return json({ ok: true });
    }
    const item = path.match(/^\/api\/admin\/menu(?:\/([a-zA-Z0-9_-]{1,80}))?$/);
    if (item && ((!item[1] && method === 'POST') || (item[1] && method === 'PATCH'))) return await saveMenu(db, item[1], await body(request));
    if (item?.[1] && method === 'DELETE') {
      const { revision } = await body(request);
      if (!Number.isInteger(revision)) throw failure(400, 'Reopen the latest item before removing it.');
      const result = await run(db, 'DELETE FROM menu WHERE id = ? AND revision = ?', item[1], revision);
      if (!result.meta.changes) throw failure(409, 'This menu item has already changed.');
      return json({ ok: true });
    }
    const table = path.match(/^\/api\/admin\/tables(?:\/([a-f0-9]{32}))?$/);
    if (table && ((!table[1] && method === 'POST') || (table[1] && method === 'PATCH'))) return await saveTable(db, table[1], await body(request));
    const qr = path.match(/^\/api\/admin\/qr\/([a-f0-9]{32})$/);
    if (qr && method === 'GET') {
      if (!(await first(db, 'SELECT id FROM dining_tables WHERE id = ?', qr[1]))) throw failure(404, 'Table not found.');
      const entry = new URL('/', url.origin);
      entry.searchParams.set('table', qr[1]);
      return new Response(qrSvg(entry.href), { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
    }
    throw failure(404, 'That page does not exist.');
  } catch (error) {
    if (!error.status) console.error('Restaurant API:', error.message);
    return json({ error: error.status ? error.message : 'The restaurant system is temporarily unavailable.' }, error.status ?? 500);
  }
}
