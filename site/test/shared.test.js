import test from 'node:test';
import assert from 'node:assert/strict';
import { START, checkCatalogue } from '../public/js/shared/catalogue.js';
import { checkOrder, findMapLink, makeOrderId, money, orderMessage, phoneNumber, priceLines, readOrder, whatsappLink } from '../public/js/shared/order.js';

const withProduct = (change) => ({ ...START, products: [{ ...START.products[0], ...change }] });
const shop = { ...START, whatsapp: '60123456789', areas: [{ name: 'Seksyen 2', postcodes: ['40000'], price: 800 }], closedDates: ['2026-12-31'] };
const order = { id: 'AF261228-ABCD', productId: 'BB1', drink: null, cake: null, wish: 'Hello', sender: { name: 'Ali', phone: '0123456789' },
  receiver: { name: 'Siti', phone: '011-1234 5678' }, address: 'No 1, Jalan 2', postcode: '40000', mapLink: 'https://maps.app.goo.gl/abc', findNote: '', date: '2026-12-29', time: 'day' };
const midnight = new Date('2026-12-28T16:30:00Z'); // 00:30 on 29 December in Malaysia
const fields = (change, now = midnight, c = shop) => checkOrder(c, { ...order, ...change }, now).map((p) => p.field);

test('the starting catalogue is valid', () => assert.deepEqual(checkCatalogue(START), []));
test('bad prices are refused', () => { for (const price of [-1, 1.5, '79', null]) assert.equal(checkCatalogue(withProduct({ price })).length, 1); });
test('unknown occasions and types are refused', () => {
  assert.equal(checkCatalogue(withProduct({ occasion: 'x' })).length, 1);
  assert.equal(checkCatalogue(withProduct({ occasion: 'wedding', type: 'cup' })).length, 1);
});
test('repeated codes and postcodes are refused', () => {
  assert.equal(checkCatalogue({ ...START, products: [START.products[0], START.products[0]] }).length, 1);
  assert.equal(checkCatalogue({ ...START, areas: [...shop.areas, { name: 'B', postcodes: ['40000'], price: 1 }] }).length, 1);
});
test('photo names cannot point anywhere else', () => assert.equal(checkCatalogue(withProduct({ photo: '../../x.jpg' })).length, 1));
test('whatsapp is empty or a full Malaysian number', () => {
  assert.deepEqual(checkCatalogue({ ...START, whatsapp: '60123456789' }), []);
  assert.equal(checkCatalogue({ ...START, whatsapp: '0123456789' }).length, 1);
});
test('junk is refused without crashing', () => { for (const junk of [null, [], 'x', {}, { ...START, products: [null] }, { ...START, areas: [null] }]) assert.ok(checkCatalogue(junk).length); });

test('money', () => { assert.equal(money(7900), 'RM79'); assert.equal(money(7950), 'RM79.50'); });
test('phone numbers', () => {
  for (const good of ['0123456789', '012-345 6789', '+60123456789', '60 12-345 6789']) assert.equal(phoneNumber(good), '60123456789');
  for (const bad of ['12345', '', 'abc', '+6581234567']) assert.equal(phoneNumber(bad), '');
});
test('50 words are free, 51 are not', () => {
  assert.equal(priceLines(shop, { ...order, wish: 'a '.repeat(50) }).total, 8700);
  assert.equal(priceLines(shop, { ...order, wish: 'a '.repeat(51) }).total, 9200);
});
test('a drink is charged once', () => assert.equal(priceLines(shop, { ...order, drink: ['a', 'b', 'c'] }).total, 10100));
test('unknown areas are confirmed later', () => {
  const p = priceLines(shop, { ...order, postcode: '50000' });
  assert.equal(p.total, 7900); assert.equal(p.plus, ' + delivery');
  assert.match(orderMessage(shop, { ...order, postcode: '50000' }), /Delivery: we will confirm on WhatsApp/);
});
test('order ids use the Malaysia date', () => assert.match(makeOrderId(midnight), /^AF261229-[A-HJKMNP-Z2-9]{4}$/));
test('a complete order passes', () => assert.deepEqual(fields({}), []));
test('just after midnight, today passes and yesterday fails', () => assert.deepEqual(fields({ date: '2026-12-28' }), ['date']));
test('closed days, sold out and switched-off extras are refused', () => {
  assert.deepEqual(fields({ date: '2026-12-31' }), ['date']);
  assert.deepEqual(fields({}, midnight, { ...shop, products: [{ ...shop.products[0], available: false }] }), ['product']);
  assert.deepEqual(fields({ drink: ['a', 'b', 'c'] }, midnight, { ...shop, extras: { ...shop.extras, drink: { price: 1, available: false } } }), ['drink']);
});
test('a time that has passed today is refused', () => {
  const noon = new Date('2026-12-29T04:00:00Z');
  assert.deepEqual(fields({ time: 'day' }, noon), []);
  const late = new Date(noon.getTime() + 4 * 3600_000), night = new Date(noon.getTime() + 9 * 3600_000);
  assert.deepEqual(fields({ time: 'day' }, late), ['time']); assert.deepEqual(fields({ time: 'peak' }, late), []); assert.deepEqual(fields({ time: 'peak' }, night), ['time']);
  assert.deepEqual(fields({ time: '14:00' }), ['time']); assert.deepEqual(fields({ time: 'toString' }), ['time']);
  assert.deepEqual(fields({ time: 'soon' }), ['time']);
});
test('impossible dates are refused', () => assert.deepEqual(fields({ date: '2026-99-99' }), ['date']));
test('3 choices are needed', () => assert.deepEqual(fields({ cake: ['a', ' ', 'c'], cakeShop: 'zus' }), ['cake']));
test('a map link is found inside the sentence a phone copies', () => {
  assert.equal(findMapLink('Use Waze to drive to Kolej Mawar: https://waze.com/ul/hw283abc'), 'https://waze.com/ul/hw283abc');
  assert.equal(findMapLink('Aida Florist\n+60 19 https://maps.app.goo.gl/aBc12 '), 'https://maps.app.goo.gl/aBc12');
  assert.equal(findMapLink('maps.app.goo.gl/aBc12'), 'https://maps.app.goo.gl/aBc12');
  assert.equal(findMapLink(' near the school '), 'near the school');
  assert.deepEqual(fields({ mapLink: findMapLink('see https://evil.com/maps') }), ['mapLink']);
});
test('a cake needs a shop, and the message names it', () => {
  const cake = ['a', 'b', 'c'];
  for (const cakeShop of [undefined, null, '', 'other', 'toString']) assert.deepEqual(fields({ cake, cakeShop }), ['cakeShop']);
  assert.deepEqual(fields({ cake, cakeShop: 'secret-recipe' }), []);
  assert.match(orderMessage(START, { ...order, cake, cakeShop: 'secret-recipe' }), /Cake from Secret Recipe \(1, in this order of choice\)/);
  assert.equal(readOrder({ ...order, cake, cakeShop: 'zus' }).cakeShop, 'zus');
  assert.equal(readOrder({ ...order, cakeShop: 'zus' }).cakeShop, null);
});
test('map links', () => {
  for (const good of ['https://www.google.com/maps/place/x', 'https://waze.com/ul/abc']) assert.deepEqual(fields({ mapLink: good }), []);
  for (const bad of ['', 'x', 'https://google.com.evil.com/maps', 'javascript:alert(1)']) assert.deepEqual(fields({ mapLink: bad }), ['mapLink']);
});
test('missing details are all listed', () => {
  const none = { name: '', phone: '' };
  assert.deepEqual(fields({ sender: none, receiver: none, address: '', postcode: '1', mapLink: '', date: '', time: '' }),
    ['sender.name', 'sender.phone', 'receiver.name', 'receiver.phone', 'address', 'postcode', 'mapLink', 'date', 'time']);
});
test('the wish and every detail arrive exactly', () => {
  const full = { ...order, wish: 'Happy birthday 🎂\nMama & Ayah #1 100%', drink: ['Latte', 'Mocha', 'Tea'], findNote: 'guardhouse' };
  const link = new URL(whatsappLink(shop, full)), text = link.searchParams.get('text');
  assert.equal(link.origin + link.pathname, 'https://wa.me/60123456789');
  for (const part of [full.id, full.wish, '1. Latte', '3. Tea', 'Ali', '0123456789', 'Siti', full.receiver.phone, full.address, '40000', full.mapLink, 'guardhouse', 'Tue, 29 Dec 2026, Before 4 PM', 'RM8', 'RM101']) assert.ok(text.includes(part), part);
});
test('peak hour says there is an extra charge', () => {
  const peak = { ...order, time: 'peak' };
  assert.equal(priceLines(shop, peak).plus, ' + peak hour charge');
  assert.equal(priceLines(shop, { ...peak, postcode: '99999' }).plus, ' + delivery + peak hour charge');
  assert.match(orderMessage(shop, peak), /4 PM to 9 PM \(peak hour, extra charge\)/);
  assert.match(orderMessage(shop, order), /, Before 4 PM\n/);
});
