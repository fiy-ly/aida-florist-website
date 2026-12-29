// Customer accounts and points. Everything about one member is one document, so points can never be counted twice.
import { MIN_MEMBER_PASSWORD, REWARDS_START, balanceOf, checkRewards, isBirthday, levelOf, pointsFor, stateOf, usablePoints } from '../public/js/shared/members.js';
import { phoneNumber } from '../public/js/shared/order.js';
import { isEmail } from './orders.js';
import { hashPassword, same, scramble, sign } from './auth.js';

const DAY = 86400_000, SESSION_DAYS = 60, CODE_HOURS = 24, MAX_PASSWORD = 200, MAX_WAITING = 20, SHOWN_ORDERS = 50, MAX_PAID = 5_000_000;
const LIMITS = { phone: { max: 10, ms: 15 * 60_000 }, place: { max: 60, ms: 15 * 60_000 }, signup: { max: 30, ms: 60 * 60_000 } };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_LENGTH = 8;
const BUSY = 'Too many tries. Please wait 15 minutes.', NO_MATCH = 'That phone number, email or password is not right.', CLASH = 'Please try again.';
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => LETTERS[n % LETTERS.length]).join('');
const isPassword = (p) => typeof p === 'string' && p.length >= MIN_MEMBER_PASSWORD && p.length <= MAX_PASSWORD;
const tidyName = (name) => (typeof name === 'string' && name.length <= 80 ? name.replace(/\s+/g, ' ').trim() : '');
// 'a@b.com', '' when left empty, or null when it is not an email.
const tidyEmail = (email = '') => { const text = typeof email === 'string' ? email.trim().toLowerCase() : null; return text === '' || isEmail(text) ? text : null; };
const BAD_EMAIL = 'Please check your email.', EMAIL_TAKEN = 'This email is already used by another account.';
const no = (status, problem) => ({ status, problem }), yes = (value, cookie) => ({ status: 200, value, cookie }), done = (cookie) => ({ status: 204, cookie });
const HAS_ACCOUNT = 'This number already has an account. Please log in, or ask us on WhatsApp to reset your password.';
const SHORT = `Use at least ${MIN_MEMBER_PASSWORD} letters or numbers.`;

export function createMembers({ store, secret, now, secure }) {
  const keyOf = (phone) => `member:${phone}`, find = (phone) => store.get(keyOf(phone));
  const rewards = async () => { const doc = await store.get('rewards'); return { rewards: doc?.value ?? REWARDS_START, version: doc?.version ?? 0 }; };
  const decoy = hashPassword(random(8)); // so a wrong phone number takes as long as a wrong password

  // ---- email: a small note says which phone number an email belongs to. The member's own document has the last word. ----
  const mailKey = (email) => `mail:${email}`;
  async function byEmail(email) { const note = await store.get(mailKey(email)), member = note && (await find(note.value.phone))?.value; return member?.email === email ? member : null; }
  async function claimEmail(email, phone) { // false when someone else has it
    if (!email) return true;
    const owner = await byEmail(email);
    if (owner) return owner.phone === phone;
    return (await store.set(mailKey(email), { phone }, (await store.get(mailKey(email)))?.version ?? 0)) !== null;
  }
  async function freeEmail(email, phone) { const note = email && (await store.get(mailKey(email))); if (note && note.value.phone === phone) await store.remove(mailKey(email), note.version); }

  // Changes one member. change(member) gives the new member, or { problem }. Tries again if something else saved first.
  async function update(phone, change) {
    for (let i = 0; i < 5; i++) {
      const doc = await find(phone);
      if (!doc) return { problem: 'This account was not found.' };
      const next = await change(doc.value);
      if (next.problem) return next;
      if ((await store.set(keyOf(phone), next, doc.version)) !== null) return { member: next };
    }
    return { problem: CLASH };
  }

  // Counts a try before it is checked. Internet addresses are scrambled, never kept as they are.
  async function allow(kind, who) {
    const key = `tries:${kind}:${(await sign(secret, `tries|${who}`)).slice(0, 24)}`, doc = await store.get(key), open = doc && now() < doc.value.until;
    if (open && doc.value.count >= LIMITS[kind].max) return false;
    return (await store.set(key, { count: open ? doc.value.count + 1 : 1, until: open ? doc.value.until : now() + LIMITS[kind].ms }, doc?.version ?? 0)) !== null;
  }
  const forget = async (kind, who) => { const key = `tries:${kind}:${(await sign(secret, `tries|${who}`)).slice(0, 24)}`, doc = await store.get(key); if (doc) await store.remove(key, doc.version); };

  // ---- staying signed in ----
  const cookie = (value, days) => `aida_member=${value}; Path=/; Max-Age=${days * 86400}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
  const mark = (phone, until, epoch) => sign(secret, `member|${phone}|${until}|${epoch}`);
  async function enter(member) { const until = now() + SESSION_DAYS * DAY; return cookie(`${member.phone}.${until}.${await mark(member.phone, until, member.epoch)}`, SESSION_DAYS); }
  async function who(request) { // the epoch changes with the password, so a new password signs every phone out
    const [phone, until, given] = (/(?:^|;\s*)aida_member=([\w.]+)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? '').split('.');
    if (!given || !/^\d{10,13}$/.test(phone) || !(Number(until) > now())) return null;
    const member = (await find(phone))?.value;
    return member && same(given, await mark(phone, until, member.epoch)) ? member : null;
  }

  const showOrder = (o) => ({ id: o.id, at: o.at, item: o.item, date: o.date, total: o.total, plus: o.plus, used: o.used, paid: o.paid, earned: o.status === 'paid' ? o.earned : 0, status: stateOf(o, now()) });
  function show(member, rules) { // what a member, or the admin, may see: never the password
    const { spent, level, next } = levelOf(member, rules, now());
    return { name: member.name, phone: member.phone, email: member.email ?? '', birthday: member.birthday, joined: member.joined, points: balanceOf(member, now()), spent, level, next, orders: member.orders.slice(-SHOWN_ORDERS).reverse().map(showOrder), changes: member.changes.slice(-SHOWN_ORDERS).reverse() };
  }
  const account = async (member) => { const { rewards: rules } = await rewards(); return { member: member && show(member, rules), rewards: rules }; };

  async function signUp(body, _request, address) {
    const phone = phoneNumber(body?.phone ?? ''), name = tidyName(body?.name), birthday = body?.birthday ?? '', email = tidyEmail(body?.email);
    if (!name) return no(400, 'Please write your name.');
    if (!phone) return no(400, 'Please check your phone number.');
    if (email === null) return no(400, BAD_EMAIL);
    if (!isPassword(body.password)) return no(400, SHORT);
    if (typeof birthday !== 'string' || !isBirthday(birthday)) return no(400, 'Please check your birthday.');
    if (!(await allow('signup', address))) return no(429, 'Too many new accounts from here. Please try again in an hour.');
    if (await find(phone)) return no(409, HAS_ACCOUNT);
    if (!(await claimEmail(email, phone))) return no(409, EMAIL_TAKEN);
    const member = { phone, name, email, birthday, pass: await hashPassword(body.password), epoch: random(8), joined: now(), code: null, orders: [], changes: [] };
    if ((await store.set(keyOf(phone), member, 0)) === null) return no(409, HAS_ACCOUNT);
    return yes(await account(member), await enter(member));
  }

  async function logIn(body, _request, address) {
    const typed = body?.who ?? body?.phone ?? '', email = tidyEmail(typed), found = email ? await byEmail(email) : null;
    const phone = email ? found?.phone : phoneNumber(typed), key = phone || email, password = typeof body?.password === 'string' ? body.password.slice(0, MAX_PASSWORD + 1) : '';
    if (!(await allow('place', address)) || (key && !(await allow('phone', key)))) return no(429, BUSY);
    const member = phone ? (await find(phone))?.value : null, pass = member?.pass ?? (await decoy), right = same(await scramble(password, pass.salt), pass.hash);
    if (!member || !right) return no(401, NO_MATCH);
    await forget('phone', phone);
    return yes(await account(member), await enter(member));
  }

  // A signed-in member proves the password again before a big change.
  async function prove(request, password) {
    const member = await who(request);
    if (!member) return no(401, 'Please log in again.');
    if (!(await allow('phone', member.phone))) return no(429, BUSY);
    if (typeof password !== 'string' || password.length > MAX_PASSWORD || !same(await scramble(password, member.pass.salt), member.pass.hash)) return no(400, 'Your password is not right.');
    await forget('phone', member.phone);
    return { member };
  }
  async function newPassword(phone, password, allowed) {
    const pass = await hashPassword(password), epoch = random(8), { problem, member } = await update(phone, (m) => (allowed(m) ? { ...m, pass, epoch, code: null } : { problem: CLASH }));
    return problem ? no(409, problem) : yes(await account(member), await enter(member));
  }
  async function changePassword(body, request) {
    if (!isPassword(body?.next)) return no(400, SHORT);
    const { member, ...bad } = await prove(request, body.current);
    return member ? newPassword(member.phone, body.next, (m) => m.epoch === member.epoch) : bad;
  }
  async function resetPassword(body, _request, address) { // with the code the shop sent to the customer's own WhatsApp
    const phone = phoneNumber(body?.phone ?? ''), given = String(body?.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20), wrong = no(400, 'That code is not right, or it is too old. Please ask us for a new one.');
    if (!isPassword(body?.next)) return no(400, SHORT);
    if (!phone) return no(400, 'Please check your phone number.');
    if (!(await allow('place', address)) || !(await allow('phone', phone))) return no(429, BUSY);
    const saved = (await find(phone))?.value.code, fresh = saved && saved.until > now(), { salt, hash } = fresh ? saved : await decoy;
    if (!same(await scramble(given, salt), hash) || !fresh) return wrong;
    const result = await newPassword(phone, body.next, (m) => m.code?.hash === hash);
    if (!result.problem) await forget('phone', phone);
    return result;
  }
  async function saveDetails(body, request) {
    const member = await who(request), name = tidyName(body?.name), birthday = body?.birthday ?? '', email = tidyEmail(body?.email ?? member?.email);
    if (!member) return no(401, 'Please log in again.');
    if (!name) return no(400, 'Please write your name.');
    if (typeof birthday !== 'string' || !isBirthday(birthday)) return no(400, 'Please check your birthday.');
    if (email === null) return no(400, BAD_EMAIL);
    if (!(await claimEmail(email, member.phone))) return no(409, EMAIL_TAKEN);
    const { problem, member: next } = await update(member.phone, (m) => ({ ...m, name, birthday, email }));
    if (!problem && member.email !== email) await freeEmail(member.email, member.phone);
    return problem ? no(409, problem) : yes(await account(next));
  }
  async function removeMember(phone) {
    const doc = await find(phone);
    if (!doc || !(await store.remove(keyOf(phone), doc.version))) return false;
    await freeEmail(doc.value.email, phone);
    return true;
  }
  async function closeAccount(body, request) {
    const { member, ...bad } = await prove(request, body?.password);
    if (!member) return bad;
    return (await removeMember(member.phone)) ? done(cookie('', 0)) : no(409, CLASH);
  }

  // ---- orders ----
  // For orders.js: null for a guest. record() gives a sentence when the order cannot be saved.
  async function ordering(request) {
    const member = await who(request);
    if (!member) return null;
    const { rewards: rules } = await rewards();
    async function record({ order, total, plus, item }) {
      const { problem } = await update(member.phone, (m) => {
        const before = m.orders.find((o) => o.id === order.id), others = m.orders.filter((o) => o.id !== order.id);
        if (before && before.status !== 'waiting') return { problem: 'This order is already finished. Please start a new order.' };
        if (others.filter((o) => stateOf(o, now()) === 'waiting').length >= MAX_WAITING) return { problem: 'You have many orders waiting. Please ask us on WhatsApp.' };
        const full = total + (order.points / rules.needed) * rules.worth;
        if (order.points % rules.needed || order.points > usablePoints(balanceOf({ ...m, orders: others }, now()), full, rules)) return { problem: 'Your points have changed. Please check them and try again.' };
        return { ...m, orders: [...others, { id: order.id, at: now(), item, date: order.date, total, plus, used: order.points, status: 'waiting', paid: 0, earned: 0 }] };
      });
      return problem ?? null;
    }
    return { name: member.name, rewards: rules, record };
  }

  // ---- for the admin page ----
  async function everyone() {
    const { rewards: rules, version } = await rewards(), list = (await store.list('member:')).map((doc) => show(doc.value, rules));
    return yes({ members: list, rewards: rules, version });
  }
  const changed = async ({ problem, member }) => (problem ? no(409, problem) : yes({ member: show(member, (await rewards()).rewards) }));
  async function setOrder(body) { // paid gives the points; cancelled gives used points back; waiting undoes a mistake
    const { phone, id, status, paid } = body ?? {};
    if (!['paid', 'cancelled', 'waiting'].includes(status)) return no(400, 'Please try again.');
    if (status === 'paid' && !(Number.isInteger(paid) && paid >= 0 && paid <= MAX_PAID)) return no(400, 'Please check the amount paid.');
    return changed(await update(String(phone), (m) => {
      const old = m.orders.find((o) => o.id === id);
      if (!old) return { problem: 'This order was not found.' };
      const order = { ...old, status, at: status === 'waiting' ? now() : old.at, paid: status === 'paid' ? paid : 0, earned: status === 'paid' ? pointsFor(paid) : 0 }, next = { ...m, orders: m.orders.map((o) => (o === old ? order : o)) };
      return balanceOf(next, now()) < 0 ? { problem: 'Not enough points left for this. The customer has already used them.' } : next;
    }));
  }
  async function addPoints(body) {
    const { phone, points } = body ?? {}, why = tidyName(body?.why);
    if (!Number.isInteger(points) || !points || Math.abs(points) > 100000) return no(400, 'Please write how many points, like 50 or -50.');
    if (!why) return no(400, 'Please write a reason. The customer can see it.');
    return changed(await update(String(phone), (m) => { const next = { ...m, changes: [...m.changes, { at: now(), points, why }] }; return balanceOf(next, now()) < 0 ? { problem: 'The customer does not have that many points.' } : next; }));
  }
  async function makeCode(body) {
    const plain = code(), saved = { ...(await hashPassword(plain)), until: now() + CODE_HOURS * 3600_000 }, { problem } = await update(String(body?.phone), (m) => ({ ...m, code: saved }));
    if (problem) return no(409, problem);
    await forget('phone', String(body.phone));
    return yes({ code: plain });
  }
  async function saveRewards(body) {
    const problems = checkRewards(body?.rewards);
    if (problems.length) return no(400, problems[0]);
    if (!Number.isInteger(body.version)) return no(400, CLASH);
    const { needed, worth, levels } = body.rewards, version = await store.set('rewards', { needed, worth, levels: levels.map(({ name, from, gift }) => ({ name: name.trim(), from, gift: gift.trim() })) }, body.version);
    return version === null ? no(409, 'Someone else changed this first. Please refresh the page.') : yes({ version });
  }

  return {
    ordering,
    actions: {
      'GET /api/member': async (_body, request) => yes(await account(await who(request))),
      'POST /api/member/signup': signUp, 'POST /api/member/login': logIn, 'POST /api/member/logout': async () => done(cookie('', 0)),
      'PUT /api/member': saveDetails, 'POST /api/member/password': changePassword, 'POST /api/member/reset': resetPassword, 'POST /api/member/close': closeAccount,
    },
    adminActions: {
      'GET api/members': everyone, 'POST api/members/order': setOrder, 'POST api/members/points': addPoints, 'POST api/members/code': makeCode,
      'POST api/members/remove': async (body) => ((await removeMember(String(body?.phone))) ? done() : no(409, CLASH)), 'PUT api/rewards': saveRewards,
    },
  };
}
