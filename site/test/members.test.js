import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';
import { checkRewards, isBirthday, REWARDS_START, usablePoints } from '../public/js/shared/members.js';

const adminPath = 'test-path-1234567890abcdef', site = 'https://shop.test', DAY = 86400_000, PHONE = '60123456789', PASS = 'flowers88';
const order = { id: 'AF261228-ABCD', productId: 'BB1', drink: null, cake: null, wish: 'Hi', sender: { name: 'Ali', phone: '0123456789' }, receiver: { name: 'Siti', phone: '0111234567' },
  address: 'No 1', postcode: '40000', mapLink: 'https://maps.app.goo.gl/abc', findNote: '', date: '2026-12-29', time: 'day', points: 0 };
async function make() {
  const clock = { time: Date.parse('2026-12-28T04:00:00Z') }, store = openStore(':memory:'), sent = [];
  const handle = createApp({ store, adminPath, secret: 's'.repeat(40), now: () => clock.time, page: async (n) => n, sendEmail: async (m) => { sent.push(m); } });
  const call = async (method, path, body, { cookie, origin = site, ip = '1.1.1.1' } = {}) => {
    const r = await handle(new Request(site + path, { method, headers: { ...(origin && { origin }), ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }) }, ...(body && { body: JSON.stringify(body) }) }), ip);
    const text = r && r.status !== 204 ? await r.text() : '';
    return { status: r?.status ?? null, body: text ? JSON.parse(text) : null, cookie: r?.headers.get('set-cookie')?.split(';')[0], header: r?.headers.get('set-cookie') };
  };
  const boss = (await call('POST', `/${adminPath}/api/setup`, { password: 'test01' })).cookie;
  await call('PUT', `/${adminPath}/api/email`, { email: 'shop@example.com' }, { cookie: boss });
  const admin = (method, path, body) => call(method, `/${adminPath}/${path}`, body, { cookie: boss });
  const join = async (phone = '012-345 6789') => (await call('POST', '/api/member/signup', { name: 'Ali', phone, password: PASS })).cookie;
  const me = async (cookie) => (await call('GET', '/api/member', null, { cookie })).body.member;
  const place = (change, cookie) => call('POST', '/api/orders', { ...order, ...change }, { cookie });
  const pay = (paid, id = order.id, phone = PHONE) => admin('POST', 'api/members/order', { phone, id, status: 'paid', paid });
  return { clock, store, sent, call, admin, join, me, place, pay };
}

test('sign up, log out and log in, however the phone number is written', async () => {
  const { call, join, me } = await make(), cookie = await join();
  assert.equal((await me(cookie)).phone, PHONE); assert.equal(await me(), null);
  assert.equal((await call('POST', '/api/member/login', { phone: '+60 12 345 6789', password: PASS })).status, 200);
  assert.equal((await call('POST', '/api/member/login', { phone: '0123456789', password: 'wrong pass' })).status, 401);
  assert.equal((await call('POST', '/api/member/signup', { name: 'X', phone: '0123456789', password: 'another88' })).status, 409);
});
test('the password is never kept or sent, and the cookie is protected', async () => {
  const { call, store, admin } = await make(), r = await call('POST', '/api/member/signup', { name: 'Ali', phone: '0123456789', password: PASS });
  assert.match(r.header, /HttpOnly; SameSite=Strict; Secure/);
  assert.ok(!JSON.stringify(await store.list('')).includes(PASS));
  for (const text of [JSON.stringify(r.body), JSON.stringify((await admin('GET', 'api/members')).body)]) assert.ok(!/hash|salt|epoch|"code"/.test(text));
});
test('a changed or borrowed cookie does not work', async () => {
  const { join, me, call } = await make(), mine = await join(), other = await join('0191112222');
  const [phone, until, mark] = mine.split('=')[1].split('.'), theirs = other.split('=')[1].split('.');
  for (const fake of [`${theirs[0]}.${until}.${mark}`, `${phone}.${Number(until) + 1}.${mark}`, `${phone}.${until}.`, `${phone}.${until}.${'0'.repeat(64)}`, 'x']) assert.equal(await me(`aida_member=${fake}`), null);
  assert.equal((await call('GET', `/${adminPath}/api/members`, null, { cookie: mine })).status, 401);
  assert.equal((await call('GET', `/${adminPath}/api/members`, null, { cookie: `aida=${mine.split('=')[1]}` })).status, 401);
});
test('other websites cannot act for a member', async () => {
  const { call, join } = await make(), cookie = await join();
  for (const [m, p] of [['PUT', '/api/member'], ['POST', '/api/member/close'], ['POST', '/api/member/login'], ['POST', '/api/member/logout']]) assert.equal((await call(m, p, { name: 'Z', password: PASS }, { cookie, origin: 'https://evil.test' })).status, 403);
});
test('guessing a password is stopped, even from many places', async () => {
  const { call, join, clock } = await make(); await join();
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/api/member/login', { phone: PHONE, password: `guess${i}xx` }, { ip: `2.2.2.${i}` })).status, 401);
  assert.equal((await call('POST', '/api/member/login', { phone: PHONE, password: PASS }, { ip: '3.3.3.3' })).status, 429);
  clock.time += 16 * 60_000; assert.equal((await call('POST', '/api/member/login', { phone: PHONE, password: PASS })).status, 200);
});
test('points come only after the shop confirms the payment', async () => {
  const { join, me, place, pay, admin } = await make(), cookie = await join();
  assert.deepEqual((await place({}, cookie)).body, { emailed: true, saved: true });
  assert.equal((await me(cookie)).points, 0); assert.equal((await me(cookie)).orders[0].status, 'waiting');
  await pay(7950); assert.equal((await me(cookie)).points, 79); await pay(7950); assert.equal((await me(cookie)).points, 79);
  assert.equal((await place({}, cookie)).body.saved, false); // a paid order cannot be sent again
  await admin('POST', 'api/members/order', { phone: PHONE, id: order.id, status: 'cancelled' }); assert.equal((await me(cookie)).points, 0);
});
test('100 points give RM2 off, shown in the message, and are held at once', async () => {
  const { join, me, place, admin, sent } = await make(), cookie = await join();
  await admin('POST', 'api/members/points', { phone: PHONE, points: 250, why: 'Test' });
  assert.equal((await place({ points: 200 }, cookie)).status, 200); assert.equal((await me(cookie)).points, 50);
  assert.match(sent[0].text, /Member: Ali/); assert.match(sent[0].text, /200 points used: -RM4\n\*Total: RM75 \+ delivery\*/);
  assert.equal((await place({ id: 'AF261228-EFGH', points: 100 }, cookie)).status, 409); // cannot spend them twice
  assert.equal((await place({ points: 100 }, cookie)).status, 200); assert.equal((await me(cookie)).points, 150); // the same order, changed
});
test('points cannot be cheated', async () => {
  const { join, place, admin, call, me } = await make(), cookie = await join();
  assert.equal((await place({ points: 100 }, cookie)).status, 409); assert.equal((await place({ points: 100 })).status, 401);
  await admin('POST', 'api/members/points', { phone: PHONE, points: 100000, why: 'Test' });
  for (const points of [150, 1, 99900]) assert.equal((await place({ points }, cookie)).status, 409, String(points)); // part rewards, or more off than the price
  for (const points of [-100, 0.5, '100', null]) { assert.equal((await place({ points }, cookie)).status, 200); assert.equal((await me(cookie)).points, 100000); }
  await call('PUT', '/api/member', { name: 'Ali', points: 999, orders: [], changes: [{ points: 5 }] }, { cookie }); assert.equal((await me(cookie)).points, 100000);
});
test('two orders at the same moment cannot use the same points', async () => {
  const { join, place, admin, me } = await make(), cookie = await join();
  await admin('POST', 'api/members/points', { phone: PHONE, points: 100, why: 'Test' });
  const all = await Promise.all(['AAAA', 'BBBB', 'CCCC'].map((x) => place({ id: `AF261228-${x}`, points: 100 }, cookie)));
  assert.equal(all.filter((r) => r.status === 200).length, 1); assert.equal((await me(cookie)).points, 0);
});
test('an order nobody confirms gives its points back after 14 days', async () => {
  const { call, join, place, admin, me, clock } = await make(), cookie = await join();
  await admin('POST', 'api/members/points', { phone: PHONE, points: 100, why: 'Test' }); await place({ points: 100 }, cookie);
  clock.time += 15 * DAY; const again = (await call('POST', `/${adminPath}/api/login`, { password: 'test01' })).cookie, admin2 = (path, body) => call('POST', `/${adminPath}/${path}`, body, { cookie: again });
  assert.equal((await me(cookie)).points, 100); assert.equal((await me(cookie)).orders[0].status, 'expired');
  await admin2('api/members/points', { phone: PHONE, points: -100, why: 'Used' });
  assert.equal((await admin2('api/members/order', { phone: PHONE, id: order.id, status: 'paid', paid: 0 })).status, 409); assert.equal((await admin2('api/members/points', { phone: PHONE, points: -1, why: 'x' })).status, 409);
});
test('a forgotten password needs the code from the shop, once, within a day', async () => {
  const { join, call, admin, me, clock } = await make(), cookie = await join(), reset = (code, next = 'newpass88') => call('POST', '/api/member/reset', { phone: PHONE, code, next });
  assert.equal((await reset('')).status, 400); assert.equal((await reset('AAAAAAAA')).status, 400);
  const { code } = (await admin('POST', 'api/members/code', { phone: PHONE })).body;
  assert.equal((await reset(code.toLowerCase())).status, 200); assert.equal(await me(cookie), null); // old phones are signed out
  assert.equal((await reset(code)).status, 400);
  const late = (await admin('POST', 'api/members/code', { phone: PHONE })).body.code; clock.time += 25 * 3600_000; assert.equal((await reset(late)).status, 400);
});
test('changing the password or closing the account needs the password', async () => {
  const { join, call, me, store } = await make(), cookie = await join();
  assert.equal((await call('POST', '/api/member/password', { current: 'wrong pass', next: 'newpass88' }, { cookie })).status, 400);
  const fresh = (await call('POST', '/api/member/password', { current: PASS, next: 'newpass88' }, { cookie })).cookie;
  assert.equal(await me(cookie), null); assert.ok(await me(fresh));
  assert.equal((await call('POST', '/api/member/close', { password: PASS }, { cookie: fresh })).status, 400);
  assert.equal((await call('POST', '/api/member/close', { password: 'newpass88' }, { cookie: fresh })).status, 204);
  assert.equal(await me(fresh), null); assert.deepEqual(await store.list('member:'), []);
  await join(); assert.equal(await me(fresh), null); // an old cookie never opens a new account
});
test('levels follow the money spent in the last year', async () => {
  const { join, me, place, pay, clock } = await make(), cookie = await join();
  await place({}, cookie); await pay(30000); assert.equal((await me(cookie)).level.name, 'Bloom'); assert.equal((await me(cookie)).next.left, 50000);
  clock.time += 50 * DAY; assert.equal((await me(cookie)).level.name, 'Bloom');
});
test('guest orders still save nothing about the customer, and members keep no address or receiver', async () => {
  const { place, store, join } = await make(); await place({ address: 'Secret Street' });
  assert.ok(!/Ali|Siti|Secret/.test(JSON.stringify(await store.list(''))));
  await place({ id: 'AF261228-EFGH', address: 'Secret Street' }, await join()); assert.ok(!/Siti|Secret|0111234567/.test(JSON.stringify(await store.list(''))));
});
test('the rules for points are checked', () => {
  assert.deepEqual(checkRewards(REWARDS_START), []);
  for (const bad of [null, {}, { ...REWARDS_START, needed: 0 }, { ...REWARDS_START, worth: 1.5 }, { ...REWARDS_START, levels: [] }, { ...REWARDS_START, levels: [{ name: 'A', from: 5, gift: '' }] }]) assert.ok(checkRewards(bad).length);
  assert.equal(usablePoints(1000, 500, REWARDS_START), 200); assert.equal(usablePoints(99, 5000, REWARDS_START), 0); assert.equal(usablePoints(-5, 5000, REWARDS_START), 0);
  assert.ok(isBirthday('02-29') && isBirthday('') && !isBirthday('02-30') && !isBirthday('13-01'));
});
test('a member can log in with an email, written in any case', async () => {
  const { call, join, me } = await make(), up = (phone, email) => call('POST', '/api/member/signup', { name: 'Ali', phone, email, password: PASS }), login = (who, password = PASS) => call('POST', '/api/member/login', { who, password });
  assert.equal((await up('0123456789', ' Ali@Mail.com ')).body.member.email, 'ali@mail.com');
  const r = await login('ALI@mail.com '); assert.equal(r.status, 200); assert.equal((await me(r.cookie)).phone, PHONE); assert.equal((await login('012-345 6789')).status, 200);
  assert.equal((await login('ali@mail.com', 'wrong pass')).status, 401); assert.equal((await login('nobody@mail.com')).status, 401);
  assert.equal((await up('0191112222', 'ali@mail.com')).status, 409); assert.equal((await up('0191112222', 'not an email')).status, 400);
  assert.equal((await up('0123456789', 'new@mail.com')).status, 409); assert.equal((await up('0191112222', 'new@mail.com')).status, 200); // a refused sign-up never holds an email
  assert.ok(await join('0193334444')); // email is optional
});
test('an email can be changed or removed, and is free again after that', async () => {
  const { call, join, me } = await make(), cookie = await join(), other = await join('0191112222'), save = (email, c = cookie) => call('PUT', '/api/member', { name: 'Ali', email }, { cookie: c }), login = (who) => call('POST', '/api/member/login', { who, password: PASS });
  assert.equal((await save('a@mail.com')).status, 200); assert.equal((await save('a@mail.com', other)).status, 409); assert.equal((await me(other)).email, '');
  await save('b@mail.com'); assert.equal((await login('a@mail.com')).status, 401); assert.equal((await login('b@mail.com')).status, 200); assert.equal((await save('a@mail.com', other)).status, 200);
  await call('POST', '/api/member/close', { password: PASS }, { cookie }); assert.equal((await login('b@mail.com')).status, 401); assert.equal((await save('b@mail.com', other)).status, 200);
  await save('', other); assert.equal((await login('b@mail.com')).status, 401);
});
test('switching between email and phone gives no extra password guesses', async () => {
  const { call, join } = await make(), cookie = await join(); await call('PUT', '/api/member', { name: 'Ali', email: 'a@mail.com' }, { cookie });
  const guess = (who, password, i) => call('POST', '/api/member/login', { who, password }, { ip: `4.4.4.${i}` });
  for (let i = 0; i < 10; i++) assert.equal((await guess(i % 2 ? 'a@mail.com' : PHONE, 'guess guess', i)).status, 401);
  assert.equal((await guess('a@mail.com', PASS, 99)).status, 429); assert.equal((await guess(PHONE, PASS, 98)).status, 429);
});
