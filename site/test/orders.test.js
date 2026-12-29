import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';

const adminPath = 'test-path-1234567890abcdef', site = 'https://shop.test', now = () => Date.parse('2026-12-28T04:00:00Z');
const order = { id: 'AF261228-ABCD', productId: 'BB1', drink: ['Latte', 'Mocha', 'Tea'], cake: null, wish: 'Hi 🎂\nLove', sender: { name: 'Ali', phone: '0123456789' }, receiver: { name: 'Siti', phone: '0111234567' },
  address: 'No 1', postcode: '40000', mapLink: 'https://maps.app.goo.gl/abc', findNote: '', date: '2026-12-29', time: 'day' };
async function make({ sendEmail, email = 'shop@example.com' } = {}) {
  const sent = [], store = openStore(':memory:'), docs = [];
  const watched = { ...store, set: (k, v, n) => { docs.push(JSON.stringify([k, v])); return store.set(k, v, n); } };
  const handle = createApp({ store: watched, adminPath, secret: 's'.repeat(40), now, page: async (n) => n, sendEmail: sendEmail === undefined ? async (m) => { sent.push(m); } : sendEmail });
  const call = (method, path, body, { cookie, origin = site, ip = '1.1.1.1' } = {}) => handle(new Request(site + path, { method, headers: { origin, ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }) }, ...(body && { body: JSON.stringify(body) }) }), ip);
  const cookie = (await call('POST', `/${adminPath}/api/setup`, { password: 'test01' })).headers.get('set-cookie').split(';')[0];
  if (email) assert.equal((await call('PUT', `/${adminPath}/api/email`, { email }, { cookie })).status, 204);
  return { sent, docs, call, cookie, place: (change, options) => call('POST', '/api/orders', { ...order, ...change }, options) };
}

test('an order is emailed only to the shop, with every detail and the real price', async () => {
  const { sent, place } = await make();
  assert.deepEqual(await (await place({ to: 'evil@example.com', price: 1, total: 1 })).json(), { emailed: true });
  assert.equal(sent.length, 1); assert.equal(sent[0].to, 'shop@example.com');
  assert.equal(sent[0].subject, 'New order AF261228-ABCD, RM93 + delivery');
  for (const part of ['Ali', '0123456789', 'Siti', '0111234567', 'No 1', '1. Latte', order.wish, 'may not have pressed send']) assert.ok(sent[0].text.includes(part), part);
});
test('nothing about the customer is saved', async () => {
  const { docs, place } = await make(); await place({}, { ip: '9.8.7.6' });
  for (const secret of ['Ali', '0123456789', 'Siti', 'No 1', 'Love', '9.8.7.6']) assert.ok(!docs.some((d) => d.includes(secret)), secret);
});
test('the shop email never shows to the public', async () => {
  const { call } = await make();
  assert.ok(!(await (await call('GET', '/api/catalogue')).text()).includes('shop@example.com'));
  assert.equal((await call('GET', `/${adminPath}/api/email`)).status, 401);
  assert.equal((await call('PUT', `/${adminPath}/api/email`, { email: 'evil@example.com' })).status, 401);
});
test('bad, incomplete and foreign orders are refused', async () => {
  const { sent, place, call } = await make();
  for (const bad of [{ id: 'x' }, { productId: 'NOPE' }, { wish: 'a'.repeat(2001) }, { sender: null }, { drink: ['a'] }, { cake: 'x' }, { mapLink: 'x' }]) assert.equal((await place(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal((await call('POST', '/api/orders')).status, 400);
  assert.equal((await place({}, { origin: 'https://evil.test' })).status, 403);
  assert.equal(sent.length, 0);
});
test('one person can send 10 an hour, others are not blocked', async () => {
  const { place } = await make();
  for (let i = 0; i < 10; i++) assert.equal((await place({})).status, 200);
  assert.equal((await place({})).status, 429);
  assert.equal((await place({}, { ip: '2.2.2.2' })).status, 200);
});
test('a failed or missing email never breaks the order', async () => {
  for (const options of [{ sendEmail: async () => { throw new Error('down'); } }, { sendEmail: null }, { email: '' }]) assert.deepEqual(await (await (await make(options)).place({})).json(), { emailed: false });
});
test('only one plain email address is accepted, and it can be removed', async () => {
  const { call, cookie } = await make(), put = async (email) => (await call('PUT', `/${adminPath}/api/email`, { email }, { cookie })).status;
  for (const bad of ['x', 'a@b', 'a@b.com,c@d.com', 'a@b.com\nBcc: c@d.com', null, 5]) assert.equal(await put(bad), 400, String(bad));
  assert.equal(await put(''), 204);
});
