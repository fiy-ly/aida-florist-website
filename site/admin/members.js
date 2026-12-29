// Members on the shop's private page: confirm payments, fix points, reset passwords, and the points rules.
import { MAX_LEVELS, checkRewards } from '/js/shared/members.js';
import { money, niceDate } from '/js/shared/order.js';

const $ = (id) => document.getElementById(id), SHOWN = 30;
const STATUS = { waiting: 'Waiting', paid: 'Paid', cancelled: 'Cancelled', expired: 'Not confirmed in 14 days' };
const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const toSen = (text) => (/^\d{1,6}(\.\d{1,2})?$/.test(text.trim()) ? Math.round(Number(text) * 100) : NaN), fromSen = (sen) => (sen % 100 ? (sen / 100).toFixed(2) : String(sen / 100));
const button = (textContent, onclick, quiet = true) => make('button', { type: 'button', textContent, onclick, className: quiet ? 'quiet' : '' });
let members = [], rewards, version, open = null;

async function send(method, path, body) {
  let answer;
  try { answer = await fetch(`api/${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) }); } catch { throw new Error('No connection. Nothing was saved. Please try again.'); }
  if (answer.status === 401) throw new Error('You are signed out. Please refresh the page and sign in.');
  if (answer.status === 204) return null;
  const data = await answer.json();
  if (!answer.ok) throw new Error(data.problems.join('\n'));
  return data;
}
// Runs one change, shows any problem beside it, then draws the member again.
async function change(note, path, body) {
  note.textContent = 'Saving...';
  try { const { member } = await send('POST', path, body); members = members.map((m) => (m.phone === member.phone ? member : m)); draw(); return true; }
  catch (error) { note.textContent = error.message; return false; }
}

function waitingCard({ member, order }) {
  const note = make('p', { className: 'problem' }), paid = make('input', { inputMode: 'decimal', value: fromSen(order.total) });
  note.setAttribute('role', 'alert');
  const confirmPaid = () => { const sen = toSen(paid.value); if (Number.isNaN(sen)) { note.textContent = 'Please check the amount paid.'; return; } change(note, 'members/order', { phone: member.phone, id: order.id, status: 'paid', paid: sen }); };
  return make('div', { className: 'item' },
    make('h3', { textContent: `${order.id}, ${member.name}` }),
    make('p', { textContent: `${order.item}, for ${niceDate(order.date)}. Total ${money(order.total)}${order.plus}.${order.used ? ` Used ${order.used} points, already taken off.` : ''} Phone +${member.phone}.` }),
    make('div', { className: 'row' }, make('label', {}, 'Amount paid (RM)', paid), button('Confirm', confirmPaid, false), button('Cancel order', () => { if (confirm(`Cancel ${order.id}? Any points used go back to ${member.name}.`)) change(note, 'members/order', { phone: member.phone, id: order.id, status: 'cancelled' }); })), note);
}

function orderRow(member, order, note) {
  const undo = ['paid', 'cancelled', 'expired'].includes(order.status) ? [button('Open again', () => change(note, 'members/order', { phone: member.phone, id: order.id, status: 'waiting' }))] : [];
  return make('li', {}, make('span', { textContent: `${order.id}, ${order.item}, ${STATUS[order.status]}${order.status === 'paid' ? ` ${money(order.paid)}, +${order.earned}` : ''}${order.used ? `, used ${order.used}` : ''}` }), ...undo);
}

function memberCard(m) {
  const note = make('p', { className: 'problem' }), points = make('input', { type: 'text', inputMode: 'text', placeholder: '50 or -50' }), why = make('input', { maxLength: 80, placeholder: 'Birthday gift' });
  note.setAttribute('role', 'alert');
  const birthday = m.birthday ? new Date(`2024-${m.birthday}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : 'not given';
  const reset = async () => {
    if (!confirm(`Make a password code for ${m.name}? Only do this if they asked from +${m.phone} on WhatsApp.`)) return;
    try { const { code } = await send('POST', 'members/code', { phone: m.phone }); note.replaceChildren(`Code: ${code}. It works once, for 24 hours. `, make('a', { href: `https://wa.me/${m.phone}?text=${encodeURIComponent(`Hi ${m.name}, your Aida Florist code is ${code}. Open My account, tap Forgot your password, and use it within 24 hours.`)}`, target: '_blank', rel: 'noopener', textContent: 'Send it on WhatsApp' })); } catch (error) { note.textContent = error.message; }
  };
  const remove = async () => { if (!confirm(`Delete ${m.name}'s account, points and orders? This can't be undone.`)) return; try { await send('POST', 'members/remove', { phone: m.phone }); members = members.filter((x) => x !== m); draw(); } catch (error) { note.textContent = error.message; } };
  const box = make('details', { className: 'item', open: open === m.phone }, make('summary', { textContent: `${m.name}, ${m.points} points, ${m.level.name}` }),
    make('p', { textContent: `Phone +${m.phone}. ${m.email ? `Email ${m.email}. ` : ''}Birthday ${birthday}. Paid ${money(m.spent)} in the last 12 months.${m.level.gift ? ` Gift: ${m.level.gift}.` : ''}` }),
    make('ul', { className: 'lines' }, ...m.orders.map((o) => orderRow(m, o, note)), ...m.changes.map((c) => make('li', { textContent: `${c.points > 0 ? '+' : ''}${c.points} points: ${c.why}` }))),
    make('div', { className: 'row' }, make('label', {}, 'Add or take points', points), make('label', {}, 'Reason (the customer sees it)', why), button('Save points', () => change(note, 'members/points', { phone: m.phone, points: /^[+-]?\d+$/.test(points.value.trim()) ? Number(points.value) : 0, why: why.value }))),
    note, make('div', { className: 'foot' }, button('Reset password', reset), button('Delete account', remove)));
  box.addEventListener('toggle', () => { if (box.open) open = m.phone; else if (open === m.phone) open = null; });
  return box;
}

function draw() {
  const waiting = members.flatMap((member) => member.orders.filter((o) => o.status === 'waiting').map((order) => ({ member, order }))).sort((a, b) => b.order.at - a.order.at);
  $('waiting').replaceChildren(...(waiting.length ? waiting.map(waitingCard) : [make('p', { textContent: 'Nothing to confirm now.' })]));
  const text = $('find-member').value.trim().toLowerCase(), digits = text.replace(/\D/g, '').replace(/^0/, ''), found = members.filter((m) => m.name.toLowerCase().includes(text) || m.email.includes(text) || (digits && m.phone.includes(digits)));
  $('member-count').textContent = `${members.length} member${members.length === 1 ? '' : 's'}${text ? `, ${found.length} found` : ''}${found.length > SHOWN ? `. Showing ${SHOWN}, type a name to find others` : ''}.`;
  $('members').replaceChildren(...found.slice(0, SHOWN).map(memberCard));
}

function drawRewards() {
  const next = structuredClone(rewards), note = make('p', { className: 'problem' }), form = $('rewards');
  note.setAttribute('role', 'alert');
  const box = (label, value, set, props = {}) => { const input = make('input', { value, ...props }); input.addEventListener('input', () => { set(input.value); note.textContent = 'Not saved yet.'; }); return make('label', {}, label, input); };
  const number = (text) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : NaN);
  form.replaceChildren(make('p', { textContent: 'RM1 paid always gives 1 point.' }),
    make('div', { className: 'row' }, box('Points needed', next.needed, (v) => { next.needed = number(v); }, { inputMode: 'numeric' }), box('Give this much off (RM)', fromSen(next.worth), (v) => { next.worth = toSen(v); }, { inputMode: 'decimal' })),
    ...next.levels.map((level, i) => make('div', { className: 'item' }, make('div', { className: 'row' }, box(`Level ${i + 1}`, level.name, (v) => { level.name = v; }, { maxLength: 30 }), ...(i ? [box('From RM paid in 12 months', fromSen(level.from), (v) => { level.from = toSen(v); }, { inputMode: 'decimal' })] : [])),
      box('Gift for this level, if any', level.gift, (v) => { level.gift = v; }, { maxLength: 100 }), ...(i ? [button('Delete level', () => { rewards = { ...next, levels: next.levels.filter((l) => l !== level) }; drawRewards(); })] : []))),
    ...(next.levels.length < MAX_LEVELS ? [button('Add a level', () => { rewards = { ...next, levels: [...next.levels, { name: '', from: next.levels.at(-1).from + 10000, gift: '' }] }; drawRewards(); })] : []), ' ', make('button', { textContent: 'Save points and levels' }), note);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const problems = checkRewards(next);
    if (problems.length) { note.textContent = problems.join('\n'); return; }
    try { ({ version } = await send('PUT', 'rewards', { rewards: next, version })); await load(); $('rewards').querySelector('.problem').textContent = 'Saved.'; } catch (error) { note.textContent = error.message; }
  };
}

async function load() {
  try { ({ members, rewards, version } = await send('GET', 'members')); } catch (error) { $('waiting').replaceChildren(make('p', { className: 'problem', textContent: error.message })); return; }
  draw(); drawRewards();
}
$('find-member').addEventListener('input', draw);
load();
