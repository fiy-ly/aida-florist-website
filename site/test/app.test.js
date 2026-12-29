import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';
import { START } from '../public/js/shared/catalogue.js';

const adminPath = 'test-path-1234567890abcdef', secret = 's'.repeat(40), site = 'https://shop.test', PASSWORD = 'long test password';
function make() {
  const clock = { time: 1_800_000_000_000 }, store = openStore(':memory:');
  const handle = createApp({ store, adminPath, secret, now: () => clock.time, page: async (name) => `page:${name}` });
  const call = (method, path, { body, cookie, origin = site, ip = '1.1.1.1', type = 'application/json' } = {}) => handle(new Request(site + path, {
    method, headers: { ...(body !== undefined && { 'content-type': type }), ...(cookie && { cookie }), ...(origin && { origin }) },
    ...(body !== undefined && { body: body instanceof Uint8Array ? body : JSON.stringify(body) }) }), ip);
  const admin = (method, path, options) => call(method, `/${adminPath}/${path}`, options);
  const cookieOf = (r) => r.headers.get('set-cookie').split(';')[0];
  const enter = async () => cookieOf(await admin('POST', 'api/setup', { body: { password: PASSWORD } }));
  return { clock, call, admin, enter, cookieOf };
}

test('strangers get nothing at likely admin addresses', async () => {
  const { call } = make();
  for (const path of ['/admin', '/admin/', '/login', '/admin.html', '/panel.js', '/api/admin/login', '/test-path', '/']) assert.equal(await call('GET', path), null, path);
  assert.equal(await call('POST', '/api/login', { body: {} }), null);
});
test('the app will not start with a weak secret or address', () => {
  assert.throws(() => createApp({ adminPath: 'admin', secret }));
  assert.throws(() => createApp({ adminPath, secret: 'short' }));
});
test('before sign-in only the door is shown', async () => {
  const { admin, enter } = make();
  assert.equal(await (await admin('GET', '')).text(), 'page:setup.html');
  const cookie = await enter();
  assert.equal(await (await admin('GET', '')).text(), 'page:login.html');
  assert.equal(await (await admin('GET', '', { cookie })).text(), 'page:panel.html');
  for (const [m, p] of [['GET', 'panel.js'], ['GET', 'panel.html'], ['GET', 'api/catalogue'], ['PUT', 'api/catalogue'], ['POST', 'api/photos'], ['POST', 'api/password'], ['POST', 'api/logout']])
    assert.equal((await admin(m, p, m === 'GET' ? {} : { body: {} })).status, 401, p);
});
test('admin pages are hidden from search engines, frames and caches', async () => {
  const h = (await make().admin('GET', '')).headers;
  assert.match(h.get('x-robots-tag'), /noindex/); assert.equal(h.get('x-frame-options'), 'DENY'); assert.equal(h.get('cache-control'), 'no-store'); assert.equal(h.get('referrer-policy'), 'no-referrer');
});
test('the cookie is locked down', async () => {
  const { admin } = make(), c = (await admin('POST', 'api/setup', { body: { password: PASSWORD } })).headers.get('set-cookie');
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', `Path=/${adminPath}/`]) assert.ok(c.includes(part), part);
});
test('the first password must be long, and cannot be replaced by set-up', async () => {
  const { admin, enter } = make();
  assert.equal((await admin('POST', 'api/setup', { body: { password: 'short' } })).status, 400);
  await enter();
  assert.equal((await admin('POST', 'api/setup', { body: { password: 'another long password' } })).status, 409);
});
test('changed, invented and expired cookies are refused', async () => {
  const { admin, enter, clock } = make(), cookie = await enter(), status = async (c) => (await admin('GET', 'api/catalogue', { cookie: c })).status;
  assert.equal(await status(cookie), 200);
  assert.equal(await status(cookie.replace(/.$/, (x) => (x === '0' ? '1' : '0'))), 401);
  assert.equal(await status(cookie.replace(/=\d/, '=9')), 401);
  assert.equal(await status('aida=1.1.'), 401);
  clock.time += 8 * 86400_000;
  assert.equal(await status(cookie), 401);
});
test('10 wrong passwords lock that address for 15 minutes', async () => {
  const { admin, enter, clock } = make(); await enter();
  const login = (password, ip) => admin('POST', 'api/login', { body: { password }, ip }).then((r) => r.status);
  for (let i = 0; i < 10; i++) assert.equal(await login('wrong password!'), 401);
  assert.equal(await login(PASSWORD), 429);
  assert.equal(await login(PASSWORD, '2.2.2.2'), 204);
  clock.time += 16 * 60_000;
  assert.equal(await login(PASSWORD), 204);
});
test('many guesses at the same moment do not get around the lock', async () => {
  const { admin, enter } = make(); await enter();
  const all = await Promise.all(Array.from({ length: 40 }, () => admin('POST', 'api/login', { body: { password: 'wrong password!' } })));
  assert.ok(all.filter((r) => r.status === 401).length <= 10);
});
test('changing the password needs the old one and signs other devices out', async () => {
  const { admin, enter, cookieOf } = make(), cookie = await enter(), next = 'brand new password';
  assert.equal((await admin('POST', 'api/password', { cookie, body: { current: 'nope nope nope', next } })).status, 400);
  const changed = await admin('POST', 'api/password', { cookie, body: { current: PASSWORD, next } });
  assert.equal(changed.status, 204);
  assert.equal((await admin('GET', 'api/catalogue', { cookie })).status, 401);
  assert.equal((await admin('GET', 'api/catalogue', { cookie: cookieOf(changed) })).status, 200);
});
test('other websites cannot act for a signed-in admin', async () => {
  const { admin, enter } = make(), cookie = await enter(), body = { catalogue: START, version: 0 };
  for (const origin of ['https://evil.test', null]) assert.equal((await admin('PUT', 'api/catalogue', { cookie, origin, body })).status, 403);
});
test('saving works, refuses bad data, and never overwrites newer changes', async () => {
  const { admin, enter, call } = make(), cookie = await enter(), save = (catalogue, version) => admin('PUT', 'api/catalogue', { cookie, body: { catalogue, version } });
  assert.deepEqual(await (await call('GET', '/api/catalogue')).json(), START);
  assert.equal((await save({ ...START, whatsapp: '60123456789' }, 0)).status, 200);
  assert.equal((await save({ ...START, longCardPrice: -5 }, 1)).status, 400);
  assert.equal((await save(START, 0)).status, 409);
  assert.equal((await (await call('GET', '/api/catalogue')).json()).whatsapp, '60123456789');
});
test('photos must be small JPGs', async () => {
  const { admin, enter, call } = make(), cookie = await enter(), send = (body) => admin('POST', 'api/photos', { cookie, body, type: 'image/jpeg' });
  assert.equal((await send(new Uint8Array([60, 104, 116, 109, 108]))).status, 400);
  assert.equal((await send(new Uint8Array(2 * 1024 * 1024 + 1).fill(255))).status, 413);
  const { name } = await (await send(new Uint8Array([0xff, 0xd8, 0xff, 1]))).json();
  assert.equal((await call('GET', `/photos/${name}`)).headers.get('content-type'), 'image/jpeg');
  assert.equal(await call('GET', '/photos/../keys.json'), null);
});
test('a simple 6-character password is allowed, 5 is not', async () => {
  const { admin } = make(), set = (password) => admin('POST', 'api/setup', { body: { password } }).then((r) => r.status);
  assert.equal(await set('abc12'), 400);
  assert.equal(await set('abc123'), 204);
});
