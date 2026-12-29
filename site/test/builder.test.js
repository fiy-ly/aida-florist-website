import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_STALKS, STALKS, WRAP_PRICE, readBuild } from '../public/js/shared/builder.js';
import { START } from '../public/js/shared/catalogue.js';
import { checkOrder, orderMessage, priceLines, readOrder } from '../public/js/shared/order.js';

const file = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
const order = { id: 'AF261228-ABCD', productId: 'CUSTOM', build: { look: 'box', flowers: { 'rose-pink': 2, daisy: 3 } }, drink: null, cake: null, wish: '', sender: { name: 'Ali', phone: '0123456789' }, receiver: { name: 'Siti', phone: '0111234567' },
  address: 'No 1', postcode: '40000', mapLink: 'https://maps.app.goo.gl/abc', findNote: '', date: '2026-12-30', time: 'day' };
const now = new Date('2026-12-28T04:00:00Z');

test('prices, names and sold-out flowers match the 3D builder', () => {
  const rows = [...file('blooms.js').matchAll(/\{ id: '([\w-]+)', name: '([^']+)'.*?price: (\d+)(.*?)\}/g)];
  assert.deepEqual(Object.fromEntries(rows.map(([, id, name, price, rest]) => [id, { name, price: price * 100, ...(rest.includes('soldOut: true') && { soldOut: true }) }])), STALKS);
  assert.equal(Number(/BASE_PRICE = (\d+)/.exec(file('main.js'))[1]) * 100, WRAP_PRICE);
  assert.equal(Number(/PLACES = (\d+)/.exec(file('main.js'))[1]), MAX_STALKS);
});
test('a made-your-own order is priced and written flower by flower', () => {
  assert.deepEqual(checkOrder(START, order, now), []);
  assert.equal(priceLines(START, order).total, 2 * 800 + 3 * 400 + 1500);
  const text = orderMessage(START, order);
  for (const part of ['*Make your own: Cup holder*', '- Hot pink rose x 2', '- Daisy x 3', 'Cup holder box: RM15', '*Total: RM43 + delivery*']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('undefined'));
});
test('bad or sold-out builds are refused', () => {
  for (const build of [null, {}, { look: 'x', flowers: { daisy: 1 } }, { look: 'box', flowers: {} }, { look: 'box', flowers: { daisy: 0 } }, { look: 'box', flowers: { daisy: 1.5 } }, { look: 'box', flowers: { daisy: 19 } }, { look: 'box', flowers: { toString: 1 } }, { look: 'constructor', flowers: { daisy: 1 } }, { look: 'box', flowers: { daisy: '3' } }]) {
    assert.equal(readBuild(build), null, JSON.stringify(build));
    assert.deepEqual(checkOrder(START, { ...order, build }, now).map((p) => p.field), ['product']);
  }
  assert.deepEqual(checkOrder(START, { ...order, build: { look: 'box', flowers: { 'rose-peach': 1 } } }, now).map((p) => p.field), ['product']);
});
test('the server keeps only the known parts of a build', () => {
  assert.deepEqual(readOrder({ ...order, build: { ...order.build, price: 1 } }).build, order.build);
  assert.equal(readOrder({ ...order, productId: 'BB1' }).build, null);
});
