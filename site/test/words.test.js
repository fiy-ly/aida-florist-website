import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords } from '../public/js/shared/order.js';

test('words are counted fairly, with or without spaces', () => {
  const cases = { '': 0, '  \n ': 0, 'Happy birthday': 2, 'Happy   birthday\nmum': 3, 'bghgggghgjjggjggg': 2, 'love,mum': 2, 'Wait...what?!': 2, "I'm so happy": 3, 'well-known': 1, 'Happy birthday 🎂🎉 !!': 2, '❤️': 0, 'See you 10.30 on 28/12': 5, 'Selamat ulang tahun, sayang': 4, 'congratulations': 1, 'anak2 café': 2, '生日快乐': 1 };
  for (const [text, words] of Object.entries(cases)) assert.equal(countWords(text), words, text);
  assert.ok(countWords('a'.repeat(2000)) > 50); assert.equal(countWords('love '.repeat(50)), 50);
});
