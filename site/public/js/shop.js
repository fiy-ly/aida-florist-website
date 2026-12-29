// Ready-made flowers for one occasion: shop.html?for=birthday
import { OCCASIONS, TYPES } from './shared/catalogue.js';
import { money } from './shared/order.js';
import { loadCatalogue, loadSamples, make, photo } from './load.js';

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search);
const occasion = OCCASIONS.find((o) => o.id === query.get('for')) ?? OCCASIONS[0];
document.title = `${occasion.name} - Aida Florist`; $('shop-title').textContent = occasion.name; $('shop-text').textContent = occasion.text;

let samples = {};
function card(product) {
  const buy = make('button', { className: 'buy', textContent: product.available ? 'Buy' : 'Sold out', disabled: !product.available, ariaLabel: `${product.available ? 'Buy' : 'Sold out:'} ${product.name}, ${money(product.price)}` });
  buy.onclick = () => { location.href = `order.html?product=${product.id}`; };
  const sample = !product.photo && samples.products?.[product.id];
  return make('li', {}, photo(product, 'photo', samples), make('div', { className: 'row' }, make('div', {}, make('h2', { textContent: product.name }), make('span', { textContent: money(product.price) })), buy),
    ...(sample ? [make('small', { className: 'sample', textContent: 'Sample photo' })] : []));
}

async function start() {
  $('trouble').hidden = true;
  let catalogue;
  try { [catalogue, samples] = await Promise.all([loadCatalogue(), loadSamples()]); } catch { $('trouble').hidden = false; return; }
  const mine = catalogue.products.filter((p) => p.occasion === occasion.id), types = occasion.types.filter((t) => mine.some((p) => p.type === t));
  const show = (type) => {
    $('products').replaceChildren(...mine.filter((p) => p.type === type).map(card));
    for (const b of $('types').children) b.setAttribute('aria-pressed', String(b.dataset.type === type));
    query.set('for', occasion.id); query.set('type', type); history.replaceState(null, '', `?${query}`);
  };
  $('types').replaceChildren(...types.map((type) => { const b = make('button', { textContent: TYPES[type] }); b.dataset.type = type; b.onclick = () => show(type); return b; }));
  $('types').hidden = types.length < 2;
  if (types.length) show(types.includes(query.get('type')) ? query.get('type') : types[0]);
  else $('products').replaceChildren(make('li', { textContent: 'New flowers are coming soon.' }));
}
$('retry').onclick = start;
start();
