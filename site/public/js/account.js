// Sign up, log in, and the member's own part of the home page: points, level, orders and details.
import { loadCatalogue, loadMember, make } from './load.js';
import { MIN_MEMBER_PASSWORD } from './shared/members.js';
import { money, niceDate, phoneNumber } from './shared/order.js';

const $ = (id) => document.getElementById(id), STAMPS = 10;
const STATUS = { waiting: 'Waiting for payment', paid: 'Paid', cancelled: 'Cancelled', expired: 'Not confirmed' };
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2024, i)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }));
const next = /^(order|shop)\.html(\?[\w=&-]*)?$/.exec(new URLSearchParams(location.search).get('next') ?? '')?.[0]; // only our own pages
const two = (n) => String(n).padStart(2, '0'), pts = (n) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;
let account;

async function send(method, path, body) { // gives { data } or { problem }
  try {
    const answer = await fetch(`/api/member${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    const data = answer.status === 204 ? null : await answer.json();
    return answer.ok ? { data } : { problem: data.problems[0], status: answer.status };
  } catch { return { problem: 'No connection. Please try again.' }; }
}
const read = (form) => Object.fromEntries(new FormData(form));
function tell(form, text, good = false) { const p = form.querySelector('.problem'); p.textContent = text; p.classList.toggle('good', good); }

function missing(form) { // the first thing to fix, and its box
  for (const input of form.elements) {
    if (!input.name || input.tagName !== 'INPUT') continue;
    const text = input.value.trim(), fresh = input.name === 'next' || (form.id === 'signup' && input.name === 'password');
    if (input.name === 'name' && !text) return [input, 'Please write your name.'];
    if (input.name === 'phone' && !phoneNumber(text)) return [input, 'Please check your phone number.'];
    if (input.name === 'who' && !input.value.includes('@') && !phoneNumber(text)) return [input, 'Please check your phone number or email.'];
    if ((input.type === 'email' || (input.name === 'who' && text.includes('@'))) && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return [input, 'Please check your email.'];
    if (input.name === 'code' && !text) return [input, 'Please write the code from WhatsApp.'];
    if (input.type === 'password' && !input.value) return [input, 'Please write your password.'];
    if (fresh && input.value.length < MIN_MEMBER_PASSWORD) return [input, `Use at least ${MIN_MEMBER_PASSWORD} letters or numbers.`];
  }
  return null;
}
function onSend(form, action) {
  form.addEventListener('input', (e) => { e.target.removeAttribute('aria-invalid'); tell(form, ''); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const wrong = missing(form), button = form.querySelector('button:not([type=button])');
    if (wrong) { wrong[0].setAttribute('aria-invalid', 'true'); tell(form, wrong[1]); wrong[0].focus(); return; }
    tell(form, ''); button.disabled = true;
    await action(read(form));
    button.disabled = false;
  });
}

function showDoor(name) {
  for (const form of ['login', 'signup', 'reset']) $(form).hidden = form !== name;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === name)));
}

function stamp(on) { // one small flower for every tenth of a reward
  const box = document.createElement('div');
  box.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 9.500C8 1 16 1 12 9.500C19 3 23 10 14.200 11.500C23 14 18 21 13 14C14 23 8 22 11 14C5 21 0 14 9.800 11.500C1 9 6 2 12 9.500Z"/><circle cx="12" cy="12" r="2.200"/></svg>'; // fixed drawing, nothing from customers
  box.classList.toggle('on', on); return box;
}
const day = (time) => niceDate(new Date(time + 8 * 3600_000).toISOString().slice(0, 10));

function orderLine(o) {
  const points = [o.used && ['waiting', 'paid'].includes(o.status) && `-${pts(o.used)}`, o.earned && `+${pts(o.earned)}`].filter(Boolean).join(', ');
  return make('li', {}, make('b', { textContent: o.item }), make('span', { textContent: o.status === 'paid' ? money(o.paid) : money(o.total) + o.plus }), make('small', { textContent: `${o.id}, ${STATUS[o.status]}` }), make('small', { textContent: points }));
}

function drawHome() {
  const { member: m, rewards: r } = account, left = r.needed - (Math.max(0, m.points) % r.needed), ready = Math.floor(m.points / r.needed);
  $('wait').hidden = $('door').hidden = true; $('mine').hidden = false;
  $('hello').textContent = `Hi, ${m.name}`; $('level').textContent = `${m.level.name} member`;
  $('number').replaceChildren(make('b', { textContent: m.points }), ' points');
  const part = Math.floor(((Math.max(0, m.points) % r.needed) / r.needed) * STAMPS), full = ready > 0 && m.points % r.needed === 0;
  $('stamps').replaceChildren(...Array.from({ length: STAMPS }, (_, i) => stamp(full || i < part)));
  $('reward').textContent = ready ? `You have ${money(ready * r.worth)} off ready to use. Turn it on in the order form.` : `${pts(left)} more for ${money(r.worth)} off. RM1 gives 1 point.`;
  const gift = m.level.gift ? `Your ${m.level.name} gift: ${m.level.gift}.` : '';
  $('climb').textContent = [gift, m.next && `Spend ${money(m.next.left)} more to become a ${m.next.name} member. We count the last 12 months.`].filter(Boolean).join(' ');
  $('orders').replaceChildren(...(m.orders.length ? m.orders.map(orderLine) : [make('li', { textContent: 'No orders yet.' })]));
  $('changes-box').hidden = !m.changes.length;
  $('changes').replaceChildren(...m.changes.map((c) => make('li', {}, make('span', { textContent: c.why }), make('span', { textContent: `${c.points > 0 ? '+' : ''}${c.points}` }), make('small', { textContent: day(c.at) }))));
  const [month = '', date = ''] = m.birthday.split('-'), form = $('details');
  form.elements.name.value = m.name; form.elements.email.value = m.email; form.elements.month.value = month; form.elements.day.value = date;
}
function drawDoor() {
  const r = account.rewards;
  $('wait').hidden = $('mine').hidden = true; $('door').hidden = false;
  $('offer').textContent = `Get 1 point for every RM1. ${r.needed} points give ${money(r.worth)} off your flowers.`;
}
const toTop = () => $('account').scrollIntoView({ behavior: 'instant' });
function leave() { // logged out or deleted: nothing of the member stays on the page
  account = { ...account, member: null };
  document.querySelectorAll('#account form').forEach((form) => { form.reset(); tell(form, ''); }); document.querySelectorAll('#account details').forEach((d) => { d.open = false; });
  for (const id of ['hello', 'number', 'level', 'reward', 'climb', 'orders', 'changes']) $(id).replaceChildren();
  $('details').elements.name.defaultValue = ''; showDoor('login'); draw(); toTop();
}
const draw = () => (account.member ? drawHome() : drawDoor());

for (const button of document.querySelectorAll('[data-show]')) button.addEventListener('click', () => showDoor(button.dataset.show));
for (const name of ['login', 'signup', 'reset']) onSend($(name), async (body) => {
  const { data, problem } = await send('POST', `/${name}`, body);
  if (problem) { tell($(name), problem); return; }
  if (next) { location.replace(next); return; }
  account = data; $(name).reset(); draw(); toTop();
});
onSend($('details'), async ({ name, email, month, day: date }) => {
  if (!month !== !date) { tell($('details'), 'Please choose both the month and the day.'); return; }
  const { data, problem } = await send('PUT', '', { name, email, birthday: month ? `${month}-${date}` : '' });
  if (problem) { tell($('details'), problem); return; }
  account = data; draw(); tell($('details'), 'Saved.', true);
});
onSend($('password'), async (body) => {
  const { problem } = await send('POST', '/password', body);
  if (!problem) $('password').reset();
  tell($('password'), problem ?? 'Password changed. Other phones are logged out.', !problem);
});
onSend($('close'), async (body) => { const { problem } = await send('POST', '/close', body); if (problem) tell($('close'), problem); else leave(); });
$('logout').addEventListener('click', async () => { const { problem } = await send('POST', '/logout'); if (!problem) leave(); });

$('details').elements.month.replaceChildren(make('option', { value: '', textContent: 'Not set' }), ...MONTHS.map((name, i) => make('option', { value: two(i + 1), textContent: name })));
$('details').elements.day.replaceChildren(make('option', { value: '', textContent: 'Not set' }), ...Array.from({ length: 31 }, (_, i) => make('option', { value: two(i + 1), textContent: i + 1 })));
loadCatalogue().then((c) => { if (c.whatsapp) $('ask').href = `https://wa.me/${c.whatsapp}?text=${encodeURIComponent('Hi Aida Florist, I forgot my website password. Please send me a code.')}`; }).catch(() => { $('ask').hidden = true; });
loadMember().then((a) => { account = a; draw(); }).catch(() => { $('wait').textContent = "We can't load this page. Please check your connection and open it again."; });
