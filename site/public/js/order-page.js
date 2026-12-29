// The order form: order.html?product=BB1. It ends in a WhatsApp chat with the shop, with the order already written.
import { clearBuild, countFlowers, loadBuild, saveBuild } from './build.js';
import { BUILDER_ORDERS, BUILD_ID } from './shared/builder.js';
import { CAKE_SHOPS, CHOICES, FREE_WORDS, checkOrder, findProduct, countWords, makeOrderId, findMapLink, malaysiaDate, money, orderMessage, priceLines, whatsappLink } from './shared/order.js';
import { loadCatalogue, loadMember, loadSamples, make, photo } from './load.js';
import { offFor, pointsFor, usablePoints } from './shared/members.js';

const KEEP = 'aida-order', CHECK_WAIT = 1500, POINTS_WAIT = 8000;
const $ = (id) => document.getElementById(id), form = $('form'), productId = new URLSearchParams(location.search).get('product');
const kept = () => { try { return JSON.parse(sessionStorage.getItem(KEEP)); } catch { return null; } };
const own = BUILDER_ORDERS && productId === BUILD_ID ? loadBuild() : null, build = own && { look: own.look, flowers: countFlowers(own.blooms) };
let catalogue, id, sent = false, member = null, rewards = null; // member: null for a guest

const cakeShops = () => make('div', { className: 'shops', role: 'radiogroup', ariaLabel: 'Cake shop' }, ...Object.entries(CAKE_SHOPS).map(([id, name]) => make('label', {}, make('input', { type: 'radio', name: 'cakeShop', value: id }), make('span', { textContent: name }))));

function buildExtra(name, label) {
  const { price, available } = catalogue.extras[name], box = form.querySelector(`[data-extra=${name}]`);
  if (!available) { box.replaceChildren(); return; }
  const on = make('input', { type: 'checkbox', name: `${name}.on` }); on.setAttribute('role', 'switch');
  const choices = Array.from({ length: CHOICES }, (_, i) => make('label', {}, ['1st choice', '2nd choice', '3rd choice'][i], make('input', { name: `${name}.${i}`, maxLength: 120, autocomplete: 'off' })));
  box.replaceChildren(make('label', { className: 'switch' }, make('span', {}, `${label} `, make('small', { textContent: money(price) })), on), make('div', { className: 'choices', hidden: true }, ...(name === 'cake' ? [cakeShops()] : []), ...choices));
}

const field = (name) => form.elements[name], value = (name) => field(name)?.value ?? '';
const extra = (name) => (field(`${name}.on`)?.checked ? Array.from({ length: CHOICES }, (_, i) => value(`${name}.${i}`).trim()) : null);
const readPlain = () => ({
  id, productId, build, drink: extra('drink'), cake: extra('cake'), cakeShop: value('cakeShop') || null, wish: value('wish').trim(),
  sender: { name: value('sender.name').trim(), phone: value('sender.phone').trim() }, receiver: { name: value('receiver.name').trim(), phone: value('receiver.phone').trim() },
  address: value('address').trim(), postcode: value('postcode').trim(), mapLink: findMapLink(value('mapLink')), findNote: value('findNote').trim(), date: value('date'), time: value('time'), points: 0,
});
// Points already held for this same order can be used again when it is changed.
function canUse(order) { const mine = member.orders.find((o) => o.id === id && o.status === 'waiting'); return usablePoints(member.points + (mine?.used ?? 0), priceLines(catalogue, order).total, rewards); }
const read = () => { const order = readPlain(); return member && field('usePoints')?.checked ? { ...order, points: canUse(order) } : order; };
const buyer = () => member && { name: member.name, rewards };

function keep() {
  const fields = Object.fromEntries([...form.elements].filter((e) => e.name && (e.type !== 'radio' || e.checked)).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]));
  try { sessionStorage.setItem(KEEP, JSON.stringify({ id, productId, sent, fields })); } catch { /* the form works without it */ }
}
function restore(fields) { for (const [name, v] of Object.entries(fields)) { const e = field(name); if (e) { if (e.type === 'checkbox') e.checked = v; else e.value = v; } } }

function refresh() {
  for (const name of ['drink', 'cake']) { const on = field(`${name}.on`); if (on) form.querySelector(`[data-extra=${name}] .choices`).hidden = !on.checked; }
  const count = countWords(value('wish')), box = field('wish');
  box.style.height = 'auto'; box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`; // the box grows, so the whole wish shows
  $('words').textContent = count > FREE_WORDS ? `${count} words. Over ${FREE_WORDS} words adds ${money(catalogue.longCardPrice)}.` : `${count} of ${FREE_WORDS} free words.`;
  if (rewards) drawPoints();
  const { lines, total, plus } = priceLines(catalogue, read(), rewards);
  $('prices').replaceChildren(...lines.map((l) => make('div', {}, make('dt', { textContent: l.label }), make('dd', { textContent: l.price === null ? 'We will confirm on WhatsApp' : money(l.price) }))),
    make('div', { className: 'total' }, make('dt', { textContent: 'Total' }), make('dd', { textContent: money(total) + plus })));
}

function buildPoints() {
  const box = $('points'), legend = make('legend', { textContent: 'Points' });
  box.hidden = false;
  if (!member) {
    const link = make('a', { href: `index.html?next=${encodeURIComponent(`order.html?product=${productId}`)}#account`, textContent: 'Log in or sign up' });
    box.replaceChildren(legend, make('p', { textContent: `Members get 1 point for every RM1. ${rewards.needed} points give ${money(rewards.worth)} off. What you typed here stays.` }), link);
    return;
  }
  const on = make('input', { type: 'checkbox', name: 'usePoints' }); on.setAttribute('role', 'switch');
  box.replaceChildren(legend, make('p', { id: 'points-have' }), make('div', { id: 'points-use' }, make('label', { className: 'switch' }, make('span', { id: 'points-off' }), on)), make('p', { id: 'points-get' }));
}
function drawPoints() {
  if (!member) return;
  const order = readPlain(), can = canUse(order), { total } = priceLines(catalogue, read(), rewards);
  $('points-have').textContent = `${member.name}, you have ${member.points} points.${can ? '' : ` You need ${rewards.needed} for ${money(rewards.worth)} off.`}`;
  $('points-use').hidden = !can; $('points-off').textContent = `Use ${can} points for ${money(offFor(can, rewards))} off`;
  $('points-get').textContent = `This order gives about ${pointsFor(total)} points, after we confirm your payment.`;
}

function clearProblems() { form.querySelectorAll('.wrong').forEach((e) => e.remove()); form.querySelectorAll('[aria-invalid]').forEach((e) => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); }); $('problem').textContent = ''; }
function showProblems(problems) {
  clearProblems();
  problems.forEach(({ field: name, message }, i) => {
    const choices = ['drink', 'cake'].includes(name) ? Array.from({ length: CHOICES }, (_, n) => field(`${name}.${n}`)).filter((e) => e && !e.value.trim()) : [], found = choices[0] ?? field(name), input = found instanceof RadioNodeList ? found[0] : found;
    if (!input) { $('problem').textContent = message; return; }
    const note = make('span', { className: 'wrong', id: `wrong-${i}`, textContent: message });
    input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', note.id); input.closest('label').append(note);
  });
  const first = form.querySelector('[aria-invalid]');
  if (first) { $('problem').textContent = problems.length > 1 ? `Please check ${problems.length} things above.` : 'Please check 1 thing above.'; first.focus({ preventScroll: true }); first.closest('label').scrollIntoView({ block: 'center' }); }
}

function trouble(text) { $('trouble-text').textContent = text; $('trouble').hidden = false; $('trouble').scrollIntoView({ block: 'center' }); }
function showSent() { sent = true; $('sent').hidden = false; form.hidden = true; $('sent-id').textContent = id; $('again').href = whatsappLink(catalogue, read(), buyer()); $('sent-points').hidden = !member; $('sent-points').textContent = 'Your points come after we confirm your payment. See them in My account.'; scrollTo(0, 0); }

// The shop's email copy is a backup, so a slow or failed email never holds up WhatsApp.
function emailCopy(order) { // goes on in the background, so WhatsApp opens at once
  fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(order), keepalive: true }).catch(() => { /* WhatsApp still has the order */ });
}

// Points must be held by the shop first, so the discount in the message is always real. Gives a sentence when it did not work.
async function holdPoints(order) {
  try {
    const answer = await fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(order), signal: AbortSignal.timeout(POINTS_WAIT) });
    if (answer.ok) return '';
    const { problems } = await answer.json();
    ({ member } = await loadMember()); if (member) refresh(); else buildPoints();
    return problems[0];
  } catch { return 'We could not use your points. Please try again, or turn the points off.'; }
}

async function send(event) {
  event.preventDefault();
  clearProblems(); $('trouble').hidden = true; $('send').disabled = true;
  try {
    const latest = loadCatalogue(), soon = new Promise((done) => { setTimeout(done, CHECK_WAIT, catalogue); }); // slow internet: use the list from when the page opened
    try { catalogue = await Promise.race([latest, soon]); } catch { $('problem').textContent = 'No connection. Please try again.'; return; }
    const order = read(), problems = checkOrder(catalogue, order), gone = problems.find((p) => p.field === 'product');
    if (gone) { trouble(gone.message); return; }
    refresh();
    if (problems.length) { showProblems(problems); return; }
    if (!catalogue.whatsapp) { $('problem').textContent = "The shop's WhatsApp is not connected yet. Please copy your order below."; $('preview').textContent = orderMessage(catalogue, order, buyer()); $('preview').hidden = false; return; }
    if (order.points) { const problem = await holdPoints(order); if (problem) { $('problem').textContent = problem; return; } } else emailCopy(order);
    const link = whatsappLink(catalogue, order, buyer());
    sent = true; keep(); showSent();
    location.href = link;
  } finally { $('send').disabled = false; }
}

function fillFromBuilder() { // the drink, cake and wish already chosen beside the 3D flowers
  for (const name of ['drink', 'cake']) {
    const on = field(`${name}.on`), { on: wanted, choices } = own.extras[name];
    if (on) { on.checked = wanted; choices.forEach((c, i) => { field(`${name}.${i}`).value = c; }); }
  }
  field('wish').value = own.wish;
}

async function start() {
  const signedIn = loadMember().catch(() => null); // points are a bonus: the form works without them
  try { catalogue = await loadCatalogue(); } catch { trouble("We can't load this page. Please check your connection and open it again."); return; }
  const product = findProduct(catalogue, { productId, build });
  if (!product) { trouble('Please choose your flowers first.'); return; }
  $('trouble-link').href = own ? 'index.html#create' : `shop.html?for=${product.occasion}&type=${product.type}`;
  if (!product.available) { trouble(own ? 'Sorry, one of your flowers has just sold out. Please change it.' : 'Sorry, this one has just sold out.'); return; }
  $('item').replaceChildren(...(own ? [] : [photo(product, 'thumb', await loadSamples())]), make('div', {}, make('h2', { textContent: product.name }), make('p', { textContent: money(product.price) }), ...(own ? [make('p', { className: 'stalks', textContent: product.lines.slice(0, -1).map((l) => l.label).join(', ') })] : []), make('a', { href: $('trouble-link').href, textContent: 'Change' })));
  buildExtra('drink', 'Drink'); buildExtra('cake', 'Cake');
  $('add-ons').hidden = !catalogue.extras.drink.available && !catalogue.extras.cake.available;
  field('date').min = malaysiaDate();
  const account = await signedIn;
  if (account) { ({ member, rewards } = account); buildPoints(); }
  const old = kept();
  if (old) restore(old.fields);
  const fresh = own?.fresh, same = old?.productId === productId && !(fresh && old.sent); // new flowers after a sent order make a new order
  id = same ? old.id : makeOrderId();
  if (fresh) { fillFromBuilder(); saveBuild({ ...own, fresh: false }); }
  if (member) { if (!value('sender.name')) field('sender.name').value = member.name; if (!value('sender.phone')) field('sender.phone').value = `+${member.phone}`; }
  form.hidden = false; refresh();
  if (same && old.sent) showSent(); else keep();
}

form.addEventListener('input', (event) => {
  const place = event.target.closest('.shops') ?? event.target.closest('label');
  place?.querySelector('.wrong')?.remove();
  for (const e of [event.target, ...(place?.querySelectorAll('[aria-invalid]') ?? [])]) { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); }
  refresh(); keep();
});
field('mapLink').addEventListener('change', (event) => { event.target.value = findMapLink(event.target.value); keep(); });
form.addEventListener('submit', send);
$('edit').addEventListener('click', () => { sent = false; keep(); $('sent').hidden = true; form.hidden = false; });
$('fresh').addEventListener('click', () => { try { sessionStorage.removeItem(KEEP); } catch { /* nothing kept */ } clearBuild(); location.href = 'index.html#occasions'; });
start();
