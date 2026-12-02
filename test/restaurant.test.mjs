import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

async function app(t, demo) {
  const dir = await mkdtemp(join(tmpdir(), 'yw-restaurant-'));
  const env = { ...process.env, OWNER_PASSWORD: 'Test owner password 24', STAFF_PASSWORD: 'Test staff password 24',
    SESSION_SECRET: randomUUID() + randomUUID(), DATABASE_PATH: join(dir, 'production.sqlite'),
    DEMO_DATABASE_PATH: join(dir, 'demo.sqlite') };
  let server;
  let origin;
  const start = async () => {
    server = spawn(process.execPath, ['server/node.mjs', '--port', '0', ...(demo ? ['--demo'] : [])], { env, stdio: ['ignore','pipe','pipe'] });
    try {
      const output = await Promise.race([
        once(server.stdout, 'data').then(([chunk]) => chunk.toString()),
        once(server, 'exit').then(([code]) => { throw new Error(`Test server exited with code ${code}`); }),
      ]);
      origin = output.match(/http:\/\/localhost:\d+/)?.[0];
      assert.ok(origin, output);
    } catch (error) {
      server.kill();
      throw error;
    }
  };
  const stop = async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
  };
  t.after(async () => { await stop(); await rm(dir, { recursive: true, force: true }); });
  await start();
  const call = async (path, { method = 'GET', data, cookie, ...headers } = {}, expected = 200) => {
    const response = await fetch(origin + '/api' + path, {
      method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    const value = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.ok([expected].flat().includes(response.status), `${method} ${path} returned ${response.status}: ${JSON.stringify(value)}`);
    return { value, response };
  };
  const login = async role => {
    const password = demo ? { owner: 'SaffronOwner24!', staff: 'EmberKitchen24!' }[role] : env[role === 'owner' ? 'OWNER_PASSWORD' : 'STAFF_PASSWORD'];
    const { response } = await call('/login', { method: 'POST', data: { role, password } });
    return response.headers.get('set-cookie').split(';')[0];
  };
  return { call, login, restart: async () => { await stop(); await start(); } };
}

test('a table ticket is priced by the menu, retried safely, visible to staff, and persisted', async t => {
  const { call, login, restart } = await app(t, true);
  const { value: menu } = await call('/menu');
  const starting = menu.items[0];
  assert.equal(menu.table.label, '07');
  const data = { table: menu.table.id, request_key: randomUUID(),
    items: [{ id: starting.id, quantity: 2, revision: starting.revision }], note: 'No onions', total: 1 };
  const submit = () => call('/orders', { method: 'POST', data }, [200, 201]);
  const submissions = await Promise.all([submit(), submit()]);
  assert.deepEqual(submissions.map(entry => entry.response.status).sort(), [200, 201]);
  const order = submissions[0].value;
  assert.equal(submissions[1].value.token, order.token);
  const retry = await call('/orders', { method: 'POST', data });
  assert.equal(retry.value.token, order.token);
  assert.equal(order.total, starting.price * 2);
  await call('/kitchen', {}, 401);
  const staff = await login('staff');
  const owner = await login('owner');
  await call('/admin', { cookie: staff }, 403);
  const kitchen = await call('/kitchen', { cookie: staff });
  assert.equal(kitchen.value.tickets.length, 1);
  assert.equal(kitchen.value.tickets[0].note, 'No onions');
  const transition = (from, status, expected) => call('/orders/' + order.id, { method: 'PATCH', cookie: staff, data: { from, status } }, expected);
  await transition('received','ready',400);
  await transition('received','preparing',200);
  await transition('received','preparing',409);
  await transition('preparing','ready',200);
  await transition('ready','served',200);
  const status = await call('/track/' + order.token);
  assert.equal(status.value.status, 'served');
  assert.equal(status.value.token, undefined);
  const dashboard = await call('/admin', { cookie: owner });
  assert.equal(dashboard.value.stats.served_total, order.total);
  await restart();
  assert.equal((await call('/track/' + order.token)).value.status, 'served');
});

test('a clean client setup manages its own tables and availability', async t => {
  const { call, login } = await app(t, false);
  const { value: initial } = await call('/menu');
  assert.equal(initial.venue.accepting, 0);
  assert.equal(initial.table, null);
  assert.deepEqual(initial.items, []);
  const owner = await login('owner');
  const write = (path, method, data, expected) => call(path, { method, cookie: owner, data }, expected);
  const table = (await write('/admin/tables', 'POST', { label: 'Patio 1', active: true }, 201)).value.id;
  await write('/admin/tables', 'POST', { label: 'patio 1', active: true }, 409);
  const item = { name: 'Masala Chai', category: 'Drinks', description: 'House blend', price: 9500,
    image: 'https://example.com/chai.webp', available: true, vegetarian: true };
  const id = (await write('/admin/menu', 'POST', item, 201)).value.id;
  const svg = await call('/admin/qr/' + table, { cookie: owner });
  assert.match(svg.response.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(svg.value, /^<svg.+<path/);
  await call('/admin/qr/' + table, {}, 401);
  await write('/admin/venue', 'PATCH', { accepting: true });
  const menu = (await call('/menu?table=' + table)).value;
  assert.equal(menu.table.label, 'Patio 1');
  assert.equal(menu.items[0].image, item.image);
  const data = { table, request_key: randomUUID(), items: [{ id, quantity: 1, revision: menu.items[0].revision }] };
  await write('/admin/menu/' + id, 'PATCH', { ...item, price: 10500, revision: menu.items[0].revision });
  await call('/orders', { method: 'POST', data }, 409);
  data.items[0].revision++;
  await write('/admin/tables/' + table, 'PATCH', { label: 'Patio 1', active: false });
  await call('/orders', { method: 'POST', data }, 409);
  await write('/admin/tables/' + table, 'PATCH', { label: 'Patio 1', active: true });
  const placed = await call('/orders', { method: 'POST', data }, 201);
  assert.equal(placed.value.total, 10500);
});
