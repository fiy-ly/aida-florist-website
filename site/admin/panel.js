// The shop's private page. `saved` is what the shop shows now; `draft` holds changes not saved yet.
import { OCCASIONS, TYPES, checkCatalogue } from '/js/shared/catalogue.js';
import { FREE_WORDS, makeOrderId, malaysiaDate, phoneNumber, whatsappLink } from '/js/shared/order.js';

const $ = (id) => document.getElementById(id), copy = (value) => structuredClone(value), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LONGEST = 1600, MAX_PHOTO = 2 * 1024 * 1024;
let saved, draft, version, savedEmail = '', busy = false;

function make(tag, props = {}, ...children) { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; }
function say(text, bad = false) { $('message').textContent = text; $('bar').classList.toggle('bad', bad); }
function refresh() { $('save').hidden = same(saved, draft); $('save').disabled = busy; $('test-wa').disabled = !saved.whatsapp || saved.whatsapp !== draft.whatsapp; $('wa-hint').textContent = $('test-wa').disabled ? 'Save your number first, then you can send a test order.' : 'This opens WhatsApp with a sample order. You press send.'; }
function changed() { refresh(); if (!$('save').hidden) say('You have changes to save.'); else say('Everything is saved.'); }

// "79" and "79.50" become 7900 and 7950. Anything else becomes NaN, which the check refuses.
const toSen = (text) => (/^\d{1,5}(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : NaN);
const fromSen = (sen) => (sen % 100 ? (sen / 100).toFixed(2) : String(sen / 100));

function field(label, value, onInput, props = {}) {
  const input = make('input', { value, ...props });
  input.addEventListener('input', () => { onInput(input.value); changed(); });
  return make('label', {}, label, input);
}
const priceField = (label, item, key) => field(label, fromSen(item[key]), (text) => { item[key] = toSen(text); }, { inputMode: 'decimal' });

async function send(method, path, body, type = 'application/json') {
  let answer;
  try { answer = await fetch(path, { method, headers: { 'content-type': type }, body }); } catch { throw new Error('No connection. Nothing was saved. Please try again.'); }
  if (answer.status === 401) throw new Error('You are signed out. Open this page in a new tab, sign in, then come back and save.');
  if (!answer.ok) throw Object.assign(new Error((await answer.json()).problems.join('\n')), { status: answer.status });
  return answer.status === 204 ? null : answer.json();
}

async function store(next) { // true when the shop now shows `next`
  const problems = checkCatalogue(next);
  if (problems.length) { say(problems.join('\n'), true); return false; }
  busy = true; refresh(); say('Saving...');
  try { ({ version } = await send('PUT', 'api/catalogue', JSON.stringify({ catalogue: next, version }))); saved = copy(next); return true; }
  catch (error) { say(error.message, true); $('reload').hidden = error.status !== 409; return false; }
  finally { busy = false; refresh(); }
}

// Saves only this switch, so half-typed changes elsewhere stay unsaved.
function availableSwitch(name, find) {
  const input = make('input', { type: 'checkbox', checked: find(draft).available, ariaLabel: `${name} available` });
  input.addEventListener('change', async () => {
    const on = input.checked, next = copy(saved), item = find(next);
    if (!item) { find(draft).available = on; changed(); return; }
    if (busy) { input.checked = !on; return; }
    item.available = on;
    if (await store(next)) { find(draft).available = on; changed(); if (same(saved, draft)) say(on ? 'Saved. Customers can buy it.' : 'Saved. It shows as sold out.'); }
    else input.checked = !on;
  });
  return make('label', { className: 'switch' }, input, 'Available');
}

async function shrink(file) {
  let picture;
  try { picture = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error("This photo can't be opened. Please choose a JPG or PNG."); }
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
  const canvas = make('canvas', { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) }), pen = canvas.getContext('2d');
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.5]) { const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality)); if (blob && blob.size <= MAX_PHOTO) return blob; }
  throw new Error('This photo is too big.');
}

function photoButton(item) {
  const input = make('input', { type: 'file', accept: 'image/*' });
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    say('Adding the photo...');
    try { ({ name: item.photo } = await send('POST', 'api/photos', await shrink(input.files[0]), 'image/jpeg')); drawProducts(); changed(); } catch (error) { say(error.message, true); }
  });
  return make('label', { className: 'file' }, item.photo ? 'Change photo' : 'Add photo', input);
}

function newId() {
  const used = new Set([...saved.products, ...draft.products].map((p) => p.id));
  let n = 1; while (used.has(`N${n}`)) n++;
  return `N${n}`;
}

function productCard(item) {
  const remove = make('button', { type: 'button', className: 'quiet', textContent: 'Delete' });
  remove.addEventListener('click', () => { if (confirm(`Delete ${item.name || 'this item'}?`)) { draft.products = draft.products.filter((p) => p !== item); drawProducts(); changed(); } });
  return make('div', { className: 'item' },
    make('div', { className: 'row' }, field('Name', item.name, (text) => { item.name = text; }, { maxLength: 60 }), priceField('Price (RM)', item, 'price')),
    make('div', { className: 'foot' }, ...(item.photo ? [make('img', { src: `/photos/${item.photo}`, alt: item.alt || item.name })] : []),
      photoButton(item), availableSwitch(item.name, (c) => c.products.find((p) => p.id === item.id)), remove));
}

function drawProducts() {
  $('products').replaceChildren(...OCCASIONS.flatMap((occasion) => occasion.types.flatMap((type) => {
    const add = make('button', { type: 'button', className: 'quiet', textContent: `Add ${TYPES[type].toLowerCase()}` });
    add.addEventListener('click', () => { draft.products.push({ id: newId(), occasion: occasion.id, type, name: '', price: 0, photo: '', alt: '', available: false }); drawProducts(); changed(); });
    return [make('h3', { textContent: `${occasion.name}: ${TYPES[type]}` }), ...draft.products.filter((p) => p.occasion === occasion.id && p.type === type).map(productCard), add];
  })));
}

function drawAreas() {
  $('areas').replaceChildren(...draft.areas.map((area) => {
    const remove = make('button', { type: 'button', className: 'quiet', textContent: 'Delete' });
    remove.addEventListener('click', () => { draft.areas = draft.areas.filter((a) => a !== area); drawAreas(); changed(); });
    return make('div', { className: 'item' },
      make('div', { className: 'row' }, field('Area', area.name, (text) => { area.name = text; }, { maxLength: 60 }), priceField('Delivery price (RM)', area, 'price')),
      field('Postcodes, with a comma between them', area.postcodes.join(', '), (text) => { area.postcodes = text.split(/[\s,]+/).filter(Boolean); }, { placeholder: '40000, 40100' }), remove);
  }));
}

function drawClosed() {
  $('closed').replaceChildren(...draft.closedDates.map((day) => {
    const remove = make('button', { type: 'button', className: 'quiet', textContent: 'Remove', ariaLabel: `Remove ${day}` });
    remove.addEventListener('click', () => { draft.closedDates = draft.closedDates.filter((d) => d !== day); drawClosed(); changed(); });
    return make('li', {}, new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), remove);
  }));
}

function draw() {
  $('whatsapp').value = draft.whatsapp && `+${draft.whatsapp}`;
  $('wish-card').replaceChildren(priceField(`Extra for a card over ${FREE_WORDS} words (RM)`, draft, 'longCardPrice'));
  drawProducts(); drawAreas(); drawClosed(); refresh();
}

function emailChanged(hint = '') { $('test-email').disabled = !savedEmail || $('email').value.trim() !== savedEmail; $('email-hint').textContent = hint; }
async function loadEmail() { try { savedEmail = (await send('GET', 'api/email')).email; $('email').value = savedEmail; emailChanged(savedEmail ? '' : 'No email saved yet.'); } catch (error) { emailChanged(error.message); } }

async function load() {
  try { ({ catalogue: saved, version } = await send('GET', 'api/catalogue')); } catch (error) { say(error.message, true); $('reload').hidden = false; return; }
  draft = copy(saved); $('reload').hidden = true; $('panel').hidden = false; draw(); say('Everything is saved.');
}

$('whatsapp').addEventListener('input', () => { const text = $('whatsapp').value; draft.whatsapp = text.trim() ? phoneNumber(text) || 'not valid' : ''; changed(); });
$('test-wa').addEventListener('click', () => {
  const name = '(test only, please ignore)', product = saved.products[0] ?? { id: 'TEST', occasion: 'birthday', name: 'Test bouquet', price: 0 };
  const order = { id: makeOrderId(), productId: product.id, drink: ['Test drink 1', 'Test drink 2', 'Test drink 3'], cake: null, wish: 'This is a test order.', sender: { name, phone: '-' }, receiver: { name, phone: '-' }, address: 'Test address', postcode: '-', mapLink: '-', findNote: '', date: malaysiaDate(), time: 'day' };
  window.open(whatsappLink({ ...saved, products: [product] }, order), '_blank', 'noopener');
});
$('email').addEventListener('input', () => emailChanged());
$('email-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('email').value.trim();
  try { await send('PUT', 'api/email', JSON.stringify({ email })); savedEmail = email; $('email').value = email; emailChanged(email ? 'Email saved.' : 'Email removed. Orders go to WhatsApp only.'); } catch (error) { emailChanged(error.message); }
});
$('test-email').addEventListener('click', async () => { try { await send('POST', 'api/email/test'); emailChanged('Sent. Check your inbox and spam folder.'); } catch (error) { emailChanged(error.message); } });
$('add-area').addEventListener('click', () => { draft.areas.push({ name: '', postcodes: [], price: 0 }); drawAreas(); changed(); });
$('add-closed').addEventListener('click', () => { const day = $('closed-day').value; if (!day || draft.closedDates.includes(day)) return; draft.closedDates = [...draft.closedDates, day].sort(); drawClosed(); changed(); });
$('save').addEventListener('click', async () => { if (await store(copy(draft))) changed(); });
$('reload').addEventListener('click', load);
$('logout').addEventListener('click', async () => { try { await send('POST', 'api/logout'); saved = draft; location.reload(); } catch (error) { say(error.message, true); } });
$('password').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await send('POST', 'api/password', JSON.stringify(Object.fromEntries(new FormData(event.target)))); event.target.reset(); say('Password changed.'); } catch (error) { say(error.message, true); }
});
addEventListener('beforeunload', (event) => { if (draft && !same(saved, draft)) event.preventDefault(); });
load();
loadEmail();
