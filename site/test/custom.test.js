import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetSen, checkCustom, customLink, customMessage } from '../public/js/shared/custom.js';

const now = new Date('2026-12-28T04:00:00Z'), wish = { budget: '150', other: '', occasion: 'birthday', style: 'bouquet', date: '2026-12-30', ideas: 'Pink roses & lily 🌸\nfor mum' };
test('a budget can be written in different ways', () => {
  assert.equal(budgetSen('RM 1,200'), 120000); assert.equal(budgetSen('99.50'), 9950);
  for (const bad of ['', '0', 'abc', '-5', '1e9', '999999']) assert.equal(budgetSen(bad), 0, bad);
});
test('only the budget is needed', () => {
  const empty = { budget: '', other: '', occasion: '', style: '', date: '', ideas: '' };
  assert.deepEqual(checkCustom(empty, [], now).map((p) => p.field), ['budget']);
  assert.deepEqual(checkCustom({ ...empty, budget: 'unsure' }, [], now), []);
  assert.deepEqual(checkCustom({ ...empty, budget: 'other', other: 'x' }, [], now).map((p) => p.field), ['other']);
  assert.deepEqual(checkCustom({ ...wish, date: '2026-12-27' }, [], now).map((p) => p.field), ['date']);
  assert.deepEqual(checkCustom(wish, ['2026-12-30'], now).map((p) => p.field), ['date']);
});
test('the message has everything the florist needs, and leaves out what is empty', () => {
  const text = customMessage(wish);
  for (const part of ['*Budget:* RM150', 'Birthday & Wishes', '*Gift style:* Bouquet', '30 Dec 2026', wish.ideas]) assert.ok(text.includes(part), part);
  assert.equal(customMessage({ budget: 'other', other: '85', occasion: '', style: '', date: '', ideas: ' ' }).split('\n').at(-1), '*Budget:* RM85');
  assert.equal(new URL(customLink('60123456789', wish)).searchParams.get('text'), text);
});
