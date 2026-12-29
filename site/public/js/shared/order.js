// Order rules: what it costs, what is missing, and the WhatsApp message.
import { BUILD_ID, buildProduct, readBuild } from './builder.js';
import { OCCASIONS, isDate } from './catalogue.js';
import { offFor } from './members.js';

export const FREE_WORDS = 50, CHOICES = 3;
export const CAKE_SHOPS = { zus: 'ZUS Coffee', 'secret-recipe': 'Secret Recipe' };
const isCakeShop = (id) => typeof id === 'string' && Object.hasOwn(CAKE_SHOPS, id);
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes such as O and 0
const CONFIRM = 'we will confirm on WhatsApp';
const MAP_HOSTS = ['maps.app.goo.gl', 'maps.google.com', 'waze.com', 'www.waze.com', 'ul.waze.com'];
const GOOGLE = /^(www\.)?google\.(com|com\.my)$/;

export const money = (sen) => `${sen < 0 ? '-' : ''}RM${sen % 100 ? (Math.abs(sen) / 100).toFixed(2) : Math.abs(sen) / 100}`;
export const malaysiaDate = (now = new Date()) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
export const malaysiaTime = (now = new Date()) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(11, 16);
export const niceDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
// Customers choose a part of the day, not an exact time. Peak hour costs extra; the shop says how much on WhatsApp.
export const TIMES = { day: { name: 'Before 4 PM', ends: '16:00' }, peak: { name: '4 PM to 9 PM', ends: '21:00', extra: true } };
const timeOf = (id) => (typeof id === 'string' && Object.hasOwn(TIMES, id) ? TIMES[id] : null);
// Counts real words: emoji and marks are free, "love,mum" is 2, and typing without spaces counts 1 word for every 15 letters.
const LONG_WORD = 15, WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['\u2019-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*|(?<=\p{N})[.:/](?=\p{N})[\p{N}]+)*/gu;
export const countWords = (text) => (text.match(WORD) ?? []).reduce((sum, word) => sum + Math.ceil([...word].length / LONG_WORD), 0);

export function makeOrderId(now = new Date()) {
  const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
  return `AF${malaysiaDate(now).slice(2).replaceAll('-', '')}-${code}`;
}

// 012-345 6789, 60123456789 and +60 12... all become 60123456789. Anything else gives ''.
export function phoneNumber(text) {
  const digits = String(text).replace(/[\s()+-]/g, '').replace(/^0/, '60');
  return /^60\d{8,10}$/.test(digits) ? digits : '';
}

function isMapLink(text) {
  try {
    const { protocol, hostname, pathname } = new URL(text.trim());
    if (protocol !== 'https:' && protocol !== 'http:') return false;
    return MAP_HOSTS.includes(hostname) || (GOOGLE.test(hostname) && pathname.startsWith('/maps')) || (hostname === 'goo.gl' && pathname.startsWith('/maps'));
  } catch { return false; }
}

// Phones often copy a whole sentence with the link inside. This keeps only the map link.
export function findMapLink(text) {
  const links = (String(text).match(/(https?:\/\/)?[\w-]+(\.[\w-]+)+\/\S*/gi) ?? []).map((l) => (/^https?:/i.test(l) ? l : `https://${l}`));
  return links.find(isMapLink) ?? String(text).trim();
}

// A ready-made product, or the customer's own flowers from the 3D builder.
export function findProduct(catalogue, order) {
  if (order.productId !== BUILD_ID) return catalogue.products.find((p) => p.id === order.productId);
  const build = readBuild(order.build);
  return build ? buildProduct(build) : undefined;
}

// rewards: the points rules, when a member is ordering.
export function priceLines(catalogue, order, rewards = null) {
  const product = findProduct(catalogue, order), area = catalogue.areas.find((a) => a.postcodes.includes(order.postcode));
  const lines = [...(product.lines ?? [{ label: product.name, price: product.price }])];
  if (order.drink) lines.push({ label: 'Drink', price: catalogue.extras.drink.price });
  if (order.cake) lines.push({ label: 'Cake', price: catalogue.extras.cake.price });
  if (countWords(order.wish) > FREE_WORDS) lines.push({ label: `Wish card over ${FREE_WORDS} words`, price: catalogue.longCardPrice });
  lines.push({ label: 'Delivery', price: area ? area.price : null });
  if (timeOf(order.time)?.extra) lines.push({ label: 'Peak hour delivery, 4 PM to 9 PM', price: null });
  if (rewards && order.points) lines.push({ label: `${order.points} points used`, price: -offFor(order.points, rewards) });
  const unknown = [...(area ? [] : ['delivery']), ...(timeOf(order.time)?.extra ? ['peak hour charge'] : [])];
  return { lines, total: lines.reduce((sum, l) => sum + (l.price ?? 0), 0), plus: unknown.map((u) => ` + ${u}`).join('') };
}

export function checkOrder(catalogue, order, now = new Date()) {
  const problems = [], add = (field, message) => problems.push({ field, message });
  const product = findProduct(catalogue, order);
  if (!product?.available) add('product', product?.lines ? 'Sorry, one of your flowers has just sold out. Please change it.' : 'Sorry, this one has just sold out.');
  for (const name of ['drink', 'cake']) {
    const choices = order[name];
    if (!choices) continue;
    if (!catalogue.extras[name].available) add(name, `Sorry, ${name}s are not available now.`);
    else if (choices.length !== CHOICES || !choices.every((c) => c.trim())) add(name, `Please write all ${CHOICES} choices.`);
  }
  if (order.cake && catalogue.extras.cake.available && !isCakeShop(order.cakeShop)) add('cakeShop', 'Please choose ZUS or Secret Recipe.');
  for (const who of ['sender', 'receiver']) {
    if (!order[who].name.trim()) add(`${who}.name`, `Please write the ${who}'s name.`);
    if (!phoneNumber(order[who].phone)) add(`${who}.phone`, `Please check the ${who}'s phone number.`);
  }
  if (!order.address.trim()) add('address', 'Please write the full address.');
  if (!/^\d{5}$/.test(order.postcode)) add('postcode', 'Please write the 5-digit postcode.');
  if (!isMapLink(order.mapLink)) add('mapLink', 'Please paste a Google Maps or Waze link.');
  if (!isDate(order.date) || order.date < malaysiaDate(now)) add('date', 'Please choose today or a later date.');
  else if (catalogue.closedDates.includes(order.date)) add('date', 'Sorry, the shop is closed that day.');
  if (!timeOf(order.time)) add('time', 'Please choose a delivery time.');
  else if (order.date === malaysiaDate(now) && timeOf(order.time).ends <= malaysiaTime(now)) add('time', 'That time has already passed today.');
  return problems;
}

// member: { name, rewards } when a member is ordering.
export function orderMessage(catalogue, order, member = null) {
  const product = findProduct(catalogue, order), occasion = OCCASIONS.find((o) => o.id === product.occasion);
  const { lines, total, plus } = priceLines(catalogue, order, member?.rewards), time = timeOf(order.time);
  const extra = (label, choices) => (choices ? [`${label} (1, in this order of choice):`, ...choices.map((c, i) => `${i + 1}. ${c}`), ''] : []);
  return [
    `Hi Aida Florist, I'd like to order.`, '', `*Order ${order.id}*`, ...(occasion ? [`${product.name} (${product.id})`, `Occasion: ${occasion.name}`] : [`*${product.name}*`, ...product.lines.slice(0, -1).map((l) => `- ${l.label}`)]), '',
    '*Sender*', order.sender.name, order.sender.phone, ...(member ? [`Member: ${member.name}`] : []), '', '*Receiver*', order.receiver.name, order.receiver.phone, '',
    '*Location*', order.address, order.postcode, order.mapLink, ...(order.findNote ? [`How to find it: ${order.findNote}`] : []), '',
    `*Deliver on:* ${niceDate(order.date)}, ${time.name}${time.extra ? ' (peak hour, extra charge)' : ''}`, '',
    ...extra('Drink from ZUS Coffee', order.drink), ...extra(`Cake from ${CAKE_SHOPS[order.cakeShop]}`, order.cake),
    ...(order.wish ? ['*Wish card*', order.wish, ''] : ['Wish card: none', '']),
    ...lines.map((l) => `${l.label}: ${l.price === null ? CONFIRM : money(l.price)}`),
    `*Total: ${money(total)}${plus}*`,
  ].join('\n');
}

export const whatsappLink = (catalogue, order, member = null) => `https://wa.me/${catalogue.whatsapp}?text=${encodeURIComponent(orderMessage(catalogue, order, member))}`;

const LIMITS = { productId: 12, wish: 2000, address: 400, postcode: 5, mapLink: 1500, findNote: 300, date: 10, time: 40 };
const MANY_LINES = ['wish', 'address'];

// Copies only the known parts of an order that came from outside. Gives null when it is not shaped like an order.
export function readOrder(value) {
  const text = (v, max, lines = false) => { if (typeof v !== 'string' || v.length > max) throw new Error('bad'); return lines ? v : v.replace(/\s+/g, ' ').trim(); };
  const person = (p) => ({ name: text(p.name, 80), phone: text(p.phone, 25) });
  const choices = (list) => { if (list === null) return null; if (!Array.isArray(list) || list.length !== CHOICES) throw new Error('bad'); return list.map((c) => text(c, 120)); };
  try {
    if (!/^AF\d{6}-[A-HJKMNP-Z2-9]{4}$/.test(value.id)) return null;
    const plain = Object.fromEntries(Object.entries(LIMITS).map(([key, max]) => [key, text(value[key], max, MANY_LINES.includes(key))]));
    const points = Number.isInteger(value.points) && value.points > 0 && value.points < 1e7 ? value.points : 0;
    return { id: value.id, ...plain, points, drink: choices(value.drink), cake: choices(value.cake), cakeShop: value.cake && isCakeShop(value.cakeShop) ? value.cakeShop : null, build: value.productId === BUILD_ID ? readBuild(value.build) : null, sender: person(value.sender), receiver: person(value.receiver) };
  } catch { return null; }
}
