// Answers requests for the catalogue, photos and the admin. Returns null when the address is none of these,
// and the caller then shows its normal "Not found" page: that is all a stranger ever sees of the admin.
import { START, checkCatalogue } from '../public/js/shared/catalogue.js';
import { MAX_PASSWORD, MIN_PASSWORD, createAuth } from './auth.js';
import { createMembers } from './members.js';
import { createOrders, isEmail } from './orders.js';

const MAX_PHOTO = 2 * 1024 * 1024, MAX_JSON = 512 * 1024, MAX_ORDER = 16 * 1024;
const PRIVATE = {
  'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive', 'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' };
const reply = (status, body = null, headers = {}) => new Response(body, { status, headers: { ...PRIVATE, ...headers } });
const json = (status, value, headers) => reply(status, JSON.stringify(value), { 'content-type': 'application/json', ...headers });
const wrong = (status, ...problems) => json(status, { problems });

async function readBody(request, limit) { // stops reading as soon as it is too big
  const parts = []; let size = 0;
  for await (const part of request.body ?? []) { size += part.length; if (size > limit) return null; parts.push(part); }
  const all = new Uint8Array(size); let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}
async function readJson(request, limit = MAX_JSON) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const body = await readBody(request, limit);
  try { const value = JSON.parse(new TextDecoder().decode(body)); return typeof value === 'object' ? value : null; } catch { return null; }
}
// { status, problem } or { status, value, cookie } from members.js, as a web answer.
const answer = ({ status, problem, value, cookie }) => (problem ? wrong(status, problem) : status === 204 ? reply(204, null, cookie && { 'set-cookie': cookie }) : json(status, value, cookie && { 'set-cookie': cookie }));
const goodPassword = (p) => typeof p === 'string' && p.length >= MIN_PASSWORD && p.length <= MAX_PASSWORD;

export function createApp({ store, adminPath, secret, page, sendEmail = null, secure = true, now = Date.now }) {
  if (!/^[\w-]{20,}$/.test(adminPath ?? '') || (secret ?? '').length < 32) throw new Error('ADMIN_PATH or SESSION_SECRET is missing or too short.');
  const orders = createOrders({ store, sendEmail, secret, now }), auth = createAuth({ store, secret, now }), members = createMembers({ store, secret, now, secure }), root = `/${adminPath}/`;
  const cookie = ({ value, maxAge }) => ({ 'set-cookie': `aida=${value}; Path=${root}; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}` });
  const show = async (name) => reply(200, await page(name), { 'content-type': TYPES[name.split('.').pop()] });
  const catalogue = async () => { const doc = await store.get('catalogue'); return { catalogue: doc?.value ?? START, version: doc?.version ?? 0 }; };

  async function signIn(request, address) {
    const body = await readJson(request);
    if (!(await auth.startTry(address))) return wrong(429, 'Too many tries. Please wait 15 minutes.');
    if (typeof body?.password !== 'string' || body.password.length > MAX_PASSWORD || !(await auth.checkPassword(body.password))) return wrong(401, 'That password is not right.');
    await auth.clearTries(address);
    return reply(204, null, cookie(await auth.newSession()));
  }

  async function setUp(request) {
    const body = await readJson(request);
    if (await auth.hasPassword()) return wrong(409, 'A password is already set. Please sign in.');
    if (!goodPassword(body?.password)) return wrong(400, `Use at least ${MIN_PASSWORD} letters or numbers.`);
    if ((await auth.setPassword(body.password, 0)) === null) return wrong(409, 'A password is already set. Please sign in.');
    return reply(204, null, cookie(await auth.newSession()));
  }

  async function changePassword(request, address) {
    const body = await readJson(request), version = await auth.version();
    if (!(await auth.startTry(address))) return wrong(429, 'Too many tries. Please wait 15 minutes.');
    if (typeof body?.current !== 'string' || body.current.length > MAX_PASSWORD || !(await auth.checkPassword(body.current))) return wrong(400, 'Your current password is not right.');
    await auth.clearTries(address);
    if (!goodPassword(body.next)) return wrong(400, `Use at least ${MIN_PASSWORD} letters or numbers.`);
    if ((await auth.setPassword(body.next, version)) === null) return wrong(409, 'Please try again.');
    return reply(204, null, cookie(await auth.newSession()));
  }

  async function saveCatalogue(request) {
    const body = await readJson(request), problems = checkCatalogue(body?.catalogue);
    if (problems.length) return wrong(400, ...problems);
    if (!Number.isInteger(body.version)) return wrong(400, 'The version is missing.');
    const version = await store.set('catalogue', body.catalogue, body.version);
    return version === null ? wrong(409, 'Someone else changed this first.') : json(200, { version });
  }

  async function savePhoto(request) {
    const data = await readBody(request, MAX_PHOTO);
    if (!data) return wrong(413, 'The photo is too big.');
    if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return wrong(400, 'The photo is not a JPG.');
    const name = `${crypto.randomUUID()}.jpg`;
    await store.putPhoto(name, data);
    return json(200, { name });
  }

  async function saveEmail(request) {
    const email = (await readJson(request))?.email;
    if (email !== '' && !isEmail(email)) return wrong(400, 'Please check the email address.');
    return (await orders.saveEmail(email)) ? reply(204) : wrong(409, 'Please try again.');
  }

  async function testEmail() {
    if (!orders.ready) return wrong(503, 'Emails will start when the website is online.');
    return (await orders.test()) ? reply(204) : wrong(502, 'The email could not be sent. Please check the address.');
  }

  async function takeOrder(request, url, address) {
    if (request.headers.get('origin') !== url.origin) return wrong(403, 'Not allowed.');
    const { status, ...answer } = await orders.take(await readJson(request, MAX_ORDER), (await catalogue()).catalogue, address, await members.ordering(request));
    return json(status, answer);
  }

  async function admin(request, url, address) {
    const path = url.pathname.slice(root.length), action = `${request.method} ${path}`;
    const inside = await auth.signedIn(/(?:^|;\s*)aida=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1]);
    if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) return wrong(403, 'Not allowed.');
    if (action === 'GET ') return show(inside ? 'panel.html' : (await auth.hasPassword()) ? 'login.html' : 'setup.html');
    if (action === 'GET admin.css' || action === 'GET door.js') return show(path);
    if (action === 'POST api/login') return signIn(request, address);
    if (action === 'POST api/setup') return setUp(request);
    if (!inside) return wrong(401, 'Please sign in.');
    if (action === 'GET panel.js') return show(path);
    if (action === 'GET api/catalogue') return json(200, await catalogue());
    if (action === 'PUT api/catalogue') return saveCatalogue(request);
    if (action === 'GET api/email') return json(200, { email: await orders.shopEmail() });
    if (action === 'PUT api/email') return saveEmail(request);
    if (action === 'POST api/email/test') return testEmail();
    if (action === 'POST api/photos') return savePhoto(request);
    if (action === 'POST api/password') return changePassword(request, address);
    if (action === 'POST api/logout') return reply(204, null, cookie({ value: '', maxAge: 0 }));
    if (action === 'GET members.js') return show(path);
    const run = members.adminActions[action];
    if (run) return answer(await run(request.method === 'GET' ? null : await readJson(request)));
    return null;
  }

  return async function handle(request, address = 'unknown') {
    const url = new URL(request.url);
    if (url.pathname.startsWith(root)) return admin(request, url, address);
    if (request.method === 'POST' && url.pathname === '/api/orders') return takeOrder(request, url, address);
    const run = Object.hasOwn(members.actions, `${request.method} ${url.pathname}`) && members.actions[`${request.method} ${url.pathname}`];
    if (run) {
      if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) return wrong(403, 'Not allowed.');
      return answer(await run(request.method === 'GET' ? null : await readJson(request, MAX_ORDER), request, address));
    }
    if (request.method !== 'GET') return null;
    if (url.pathname === root.slice(0, -1)) return reply(302, null, { location: root });
    if (url.pathname === '/api/catalogue') return json(200, (await catalogue()).catalogue);
    const photo = /^\/photos\/([0-9a-f-]{36}\.jpg)$/.exec(url.pathname)?.[1], data = photo && (await store.getPhoto(photo));
    return data ? new Response(data, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : null;
  };
}
