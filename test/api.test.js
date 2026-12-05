import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { openStore } from '../src/db.js';
import { createApp } from '../src/create-app.js';
import { visitorKey } from '../src/auth.js';

const PASSWORD = 'kadak-chai-77';
let store, auth, server, base, cookie;

beforeEach(async () => {
  store = openStore(':memory:');
  const created = createApp(store);
  auth = created.auth;
  server = created.app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
  cookie = '';
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
  store.close();
});

async function call(method, path, body, headers = {}) {
  const raw = body instanceof Uint8Array;
  const res = await fetch(`${base}/api/admin${path}`, {
    method,
    headers: { ...(body && { 'Content-Type': raw ? 'image/png' : 'application/json' }), Cookie: cookie, ...headers },
    body: body && (raw ? body : JSON.stringify(body)),
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: res.status, body: await res.json().catch(() => null) };
}

const setup = async () => call('POST', '/setup', { code: await auth.setupCode(), password: PASSWORD });

async function publicMenu() {
  const html = await (await fetch(base)).text();
  return JSON.parse(html.match(/id="data">(.*?)<\/script>/s)[1]);
}

test('starts with the menu from the design', async () => {
  const { categories, settings } = await publicMenu();
  assert.equal(categories.length, 8);
  assert.equal(categories.reduce((n, c) => n + c.items.length, 0), 56);
  assert.deepEqual([categories[0].items[0].name, categories[0].items[0].price], ['Regular Tea', 12]);
  assert.equal('publicUrl' in settings, false);
});

test('setup needs the code from the server window and works once', async () => {
  assert.equal((await call('POST', '/setup', { code: 'guess', password: PASSWORD })).status, 403);
  assert.equal((await call('POST', '/setup', { code: await auth.setupCode(), password: 'short' })).status, 400);
  const code = await auth.setupCode();
  assert.equal((await setup()).status, 200);
  assert.equal((await call('POST', '/setup', { code, password: 'another-password' })).status, 409);
});

test('everything that reads or changes admin data needs a login', async () => {
  const routes = [
    ['GET', '/data'], ['PUT', '/settings'], ['PUT', '/password'], ['PUT', '/logo'], ['DELETE', '/logo'],
    ['POST', '/categories'], ['PUT', '/categories/1'], ['DELETE', '/categories/1'], ['PUT', '/categories/order'], ['PUT', '/categories/1/order'],
    ['POST', '/items'], ['PATCH', '/items/1'], ['DELETE', '/items/1'], ['GET', '/qr.svg'], ['GET', '/qr.png'],
  ];
  for (const [method, path] of routes) assert.equal((await call(method, path)).status, 401, `${method} ${path}`);
});

test('login, logout and password change', async () => {
  await setup();
  const firstDevice = cookie;
  cookie = '';
  assert.equal((await call('POST', '/login', { password: 'wrong-password' })).status, 401);
  assert.equal((await call('POST', '/login', { password: PASSWORD })).status, 200);
  assert.equal((await call('PUT', '/password', { current: 'nope', password: 'new-password' })).status, 400);
  assert.equal((await call('PUT', '/password', { current: PASSWORD, password: 'new-password' })).status, 200);
  assert.equal((await call('GET', '/data')).status, 200);
  assert.equal((await call('GET', '/data', null, { Cookie: firstDevice })).status, 401);
  const old = cookie;
  await call('POST', '/logout');
  assert.equal((await call('GET', '/data', null, { Cookie: old })).status, 401);
});

test('locks after 10 wrong passwords, even when tried at once', async () => {
  await setup();
  const tries = await Promise.all(Array.from({ length: 14 }, () => call('POST', '/login', { password: 'wrong-password' })));
  assert.equal(tries.filter((t) => t.status === 401).length, 10);
  assert.equal((await call('POST', '/login', { password: PASSWORD })).status, 429);
});

test('IPv6 addresses from one connection share a lock', () => {
  assert.equal(visitorKey('203.0.113.9'), '203.0.113.9');
  assert.equal(visitorKey('::ffff:203.0.113.9'), '203.0.113.9');
  assert.equal(visitorKey('2001:db8:1:2::5'), visitorKey('2001:0db8:1:2:aaaa:bbbb:cccc:dddd'));
  assert.notEqual(visitorKey('2001:db8:1:2::5'), visitorKey('2001:db8:1:3::5'));
});

test('a flood of other visitors does not free a locked one', async () => {
  await setup();
  const tryFrom = (ip, password) => call('POST', '/login', { password }, { 'X-Forwarded-For': ip });
  for (let i = 0; i < 10; i++) await tryFrom('203.0.113.9', 'wrong-password');
  for (let i = 0; i < 5200; i += 100) {
    await Promise.all(Array.from({ length: 100 }, (_, n) => tryFrom(`198.18.${(i + n) >> 8}.${(i + n) & 255}`, null)));
  }
  assert.equal((await tryFrom('203.0.113.9', PASSWORD)).status, 429);
});

test('pages only load files from this server', async () => {
  for (const path of ['/', '/admin']) {
    const res = await fetch(base + path);
    assert.equal(res.headers.get('content-security-policy').includes('http'), false);
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(res.headers.get('strict-transport-security'), null);
    assert.equal(/(src|href)="https?:/.test(await res.text()), false, path);
  }
  const secure = await fetch(base, { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.match(secure.headers.get('strict-transport-security'), /max-age/);
});

test('blocks changes sent from another website', async () => {
  await setup();
  assert.equal((await call('DELETE', '/items/1', null, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('DELETE', '/items/1', null, { Origin: base })).status, 200);
});

test('item changes reach the customer menu', async () => {
  await setup();
  await call('PATCH', '/items/1', { price: 14, soldOut: true });
  await call('PATCH', '/items/2', { visible: false });
  const added = await call('POST', '/items', { categoryId: 1, name: 'Elaichi Tea', price: 18, veg: true, highlight: false, soldOut: false, visible: true });
  assert.equal(added.status, 201);
  const tea = (await publicMenu()).categories[0];
  assert.deepEqual([tea.items[0].price, tea.items[0].soldOut], [14, true]);
  assert.equal(tea.items.some((i) => i.id === 2), false);
  assert.equal(tea.items.at(-1).name, 'Elaichi Tea');
  await call('PATCH', `/items/${added.body.id}`, { categoryId: 2 });
  assert.equal((await publicMenu()).categories[1].items.at(-1).name, 'Elaichi Tea');
  await call('DELETE', `/items/${added.body.id}`);
  assert.equal((await publicMenu()).categories[1].items.length, 10);
});

test('rejects bad input without changing anything', async () => {
  await setup();
  for (const change of [{ price: -1 }, { price: 1.5 }, { price: '20' }, { name: '  ' }, { categoryId: 999 }, { veg: 'yes' }]) {
    assert.equal((await call('PATCH', '/items/1', change)).status, 400, JSON.stringify(change));
  }
  assert.equal((await call('PATCH', '/items/9999', { price: 5 })).status, 404);
  assert.equal((await call('PUT', '/settings', { openTime: '09:00', closeTime: '09:00' })).status, 400);
  assert.equal((await call('PUT', '/settings', { phone: 'call me' })).status, 400);
  assert.equal((await call('PUT', '/settings', { publicUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('PUT', '/settings', { password: 'x' })).status, 400);
  assert.equal((await publicMenu()).categories[0].items[0].price, 12);
});

test('categories can be added, hidden, reordered and deleted', async () => {
  await setup();
  const body = { name: 'Tea', icon: 'tea', title: 'MORE TEA', featureTitle: 'More tea', featureDesc: '', visible: true };
  const { body: added } = await call('POST', '/categories', body);
  assert.equal(added.slug, 'tea-2');
  assert.equal((await call('POST', '/categories', { ...body, icon: 'constructor' })).status, 400);

  const ids = (await call('GET', '/data')).body.categories.map((c) => c.id).reverse();
  assert.equal((await call('PUT', '/categories/order', { ids })).status, 200);
  assert.equal((await call('PUT', '/categories/order', { ids: ids.slice(1) })).status, 400);
  assert.equal((await publicMenu()).categories[0].id, added.id);

  await call('PUT', `/categories/${added.id}`, { ...body, visible: false });
  assert.equal((await publicMenu()).categories.length, 8);
  await call('DELETE', '/categories/1');
  assert.equal((await store.itemIds(1)).length, 0);
});

test('items can be reordered inside their category only', async () => {
  await setup();
  const ids = (await store.itemIds(1)).reverse();
  assert.equal((await call('PUT', '/categories/1/order', { ids })).status, 200);
  assert.equal((await publicMenu()).categories[0].items[0].name, 'Honey Tea');
  assert.equal((await call('PUT', '/categories/2/order', { ids })).status, 400);
});

test('typed text cannot break out of the page data', async () => {
  await setup();
  await call('PATCH', '/items/1', { name: '</script><script>alert(1)</script> $& chai' });
  const html = await (await fetch(base)).text();
  assert.equal(html.includes('<script>alert(1)'), false);
  assert.equal((await publicMenu()).categories[0].items[0].name, '</script><script>alert(1)</script> $& chai');
});

test('logo accepts real pictures only and can be reset', async () => {
  await setup();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  assert.equal((await call('PUT', '/logo', new TextEncoder().encode('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await call('PUT', '/logo', png)).status, 200);
  const res = await fetch(`${base}/logo`);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), png);
  await call('DELETE', '/logo');
  assert.equal((await fetch(`${base}/logo`)).headers.get('content-type'), 'image/jpeg');
});

test('several offers can be saved and bad ones are refused', async () => {
  await setup();
  const offers = [{ text: 'Tea + Samosa', price: 25, extra: '' }, { text: 'Free cheese', price: 0, extra: 'After 6 PM' }];
  assert.equal((await call('PUT', '/settings', { offers })).status, 200);
  assert.deepEqual((await publicMenu()).settings.offers, offers);
  for (const bad of [[], 'x', [null], [{ text: '', price: 5, extra: '' }], [{ text: 'x', price: -1, extra: '' }], Array(11).fill(offers[0])]) {
    assert.equal((await call('PUT', '/settings', { offers: bad })).status, 400, JSON.stringify(bad));
  }
  assert.deepEqual((await publicMenu()).settings.offers, offers);
});

test('an offer saved by the earlier version is kept', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'menu-')), 'menu.db');
  let old = openStore(pathToFileURL(file).href);
  await old.saveSettings({ offerText: 'Bun Butter Jam', offerPrice: 30, offerExtra: '' });
  old.close();
  for (let i = 0; i < 2; i++) {
    old = openStore(pathToFileURL(file).href);
    const settings = await old.getSettings();
    assert.deepEqual(settings.offers, [{ text: 'Bun Butter Jam', price: 30, extra: '' }]);
    assert.equal('offerText' in settings, false);
    old.close();
  }
  // Windows can hold the closed file for a moment. The temp folder is cleared by the system anyway.
  fs.rm(path.dirname(file), { recursive: true, force: true }, () => {});
});

test('QR code uses the saved web address', async () => {
  await setup();
  await call('PUT', '/settings', { publicUrl: 'https://menu.example.com' });
  assert.deepEqual((await call('GET', '/data')).body.menuUrl, { url: 'https://menu.example.com/', kind: 'saved' });
  const res = await fetch(`${base}/api/admin/qr.png`, { headers: { Cookie: cookie } });
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.ok((await res.arrayBuffer()).byteLength > 1000);
});

test('starting photos are served, can be replaced and stay removed', async () => {
  const [tea] = (await publicMenu()).categories;
  assert.ok(tea.photoVersion > 0);
  assert.equal((await fetch(`${base}/photo/${tea.id}`)).headers.get('content-type'), 'image/jpeg');
  assert.equal((await call('PUT', `/categories/${tea.id}/photo`)).status, 401);
  await setup();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  assert.equal((await call('PUT', `/categories/${tea.id}/photo`, new TextEncoder().encode('<svg>'))).status, 400);
  assert.equal((await call('PUT', '/categories/999/photo', png)).status, 404);
  assert.equal((await call('PUT', `/categories/${tea.id}/photo`, png)).status, 200);
  assert.equal((await fetch(`${base}/photo/${tea.id}`)).headers.get('content-type'), 'image/png');
  await call('DELETE', `/categories/${tea.id}/photo`);
  assert.equal((await fetch(`${base}/photo/${tea.id}`)).status, 404);
  assert.equal((await publicMenu()).categories[0].photoVersion, 0);
});
