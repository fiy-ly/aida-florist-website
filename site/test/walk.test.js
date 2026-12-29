import test from 'node:test';
import assert from 'node:assert/strict';
import { layPath } from '../public/js/walk-path.js';

const end = { right: 300, top: 600 }, home = { x: 200, y: 800 };
test('on a phone the line bends right, then left, one step in each row', () => {
  const { road } = layPath([{ left: 20, right: 300, top: 0 }, { left: 20, right: 300, top: 300 }], end, 20, home);
  assert.equal(road, 'M20 0L300 0Q320 0 320 20L320 280Q320 300 300 300L20 300Q0 300 0 320L0 580Q0 600 20 600L300 600');
});
test('on a computer the steps in one row share a line, and he ends at his place', () => {
  const row = (top) => [0, 1, 2].map((i) => ({ left: 60 + i * 100, right: 140 + i * 100, top }));
  const { road, whole } = layPath([...row(0), ...row(300)], end, 60, home);
  assert.equal(road.match(/Q/g).length, 4); assert.ok(whole.endsWith('Q300 800 200 800'));
});
