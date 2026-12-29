// The ready-made flowers page: shop.html?for=birthday
import { OCCASIONS, TYPES } from './products.js';

const WHATSAPP = ''; // the shop's number with country code and no plus sign, e.g. 60123456789

const $ = (id) => document.getElementById(id);
const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const query = new URLSearchParams(location.search);
const occasion = OCCASIONS.find((o) => o.id === query.get('for')) ?? OCCASIONS[0];
const types = Object.keys(TYPES).filter((t) => occasion.products.some((p) => p.type === t));

function orderId() {
  const now = new Date(), two = (n) => String(n).padStart(2, '0');
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes such as O and 0
  const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => letters[n % letters.length]).join('');
  return `AF${two(now.getFullYear() % 100)}${two(now.getMonth() + 1)}${two(now.getDate())}-${code}`;
}

function buy(product) {
  const message = `Hi Aida Florist, I'd like to order:\n\nOrder ID: ${orderId()}\n${product.name} (${product.id})\nOccasion: ${occasion.name}\nPrice: RM${product.price} + delivery`;
  $('buy-title').textContent = `${product.name}, RM${product.price}`;
  $('buy-message').textContent = message;
  $('buy-test').hidden = !!WHATSAPP; $('buy-send').hidden = !WHATSAPP;
  $('buy-send').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;
  $('buy').showModal();
}

function card(product) {
  const li = make('li', ''), row = make('div', 'row'), words = make('div', ''), button = make('button', 'buy', 'Buy');
  const picture = product.photo
    ? Object.assign(make('img', 'photo'), { src: `photos/${product.photo}`, alt: product.alt ?? product.name, loading: 'lazy' })
    : make('div', 'photo missing', 'Photo coming soon');
  button.setAttribute('aria-label', `Buy ${product.name}, RM${product.price}`);
  button.onclick = () => buy(product);
  words.append(make('h2', '', product.name), make('span', '', `RM${product.price}`));
  row.append(words, button); li.append(picture, row);
  if (product.photo?.startsWith('mock-')) li.append(make('small', 'sample', 'Sample photo'));
  return li;
}

function show(type) {
  $('products').replaceChildren(...occasion.products.filter((p) => p.type === type).map(card));
  for (const b of $('types').children) b.setAttribute('aria-pressed', String(b.dataset.type === type));
  query.set('for', occasion.id); query.set('type', type);
  history.replaceState(null, '', `?${query}`); // reloading or sharing the page keeps the same choice
}

document.title = `${occasion.name} - Aida Florist`;
$('shop-title').textContent = occasion.name; $('shop-text').textContent = occasion.text;
for (const type of types) {
  const b = make('button', '', TYPES[type]); b.dataset.type = type; b.onclick = () => show(type); $('types').append(b);
}
$('types').hidden = types.length < 2;
$('buy-close').onclick = () => $('buy').close();
$('buy').addEventListener('click', (e) => { if (e.target === $('buy')) $('buy').close(); });
show(types.includes(query.get('type')) ? query.get('type') : types[0]);
