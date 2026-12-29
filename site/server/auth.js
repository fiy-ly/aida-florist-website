// The admin's password and sign-in cookie. Only a scrambled (PBKDF2) password is ever stored.
const ROUNDS = 100_000, DAYS = 7, MAX_FAILS = 10, LOCK_MS = 15 * 60_000;
export const MIN_PASSWORD = 6, MAX_PASSWORD = 200;
const bytes = new TextEncoder();
const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => Uint8Array.from(text.match(/../g), (h) => parseInt(h, 16));

export function same(a, b) { // takes the same time whether or not they match
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

export async function scramble(password, salt) {
  const key = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: ROUNDS }, key, 256));
}

export async function sign(secret, text) {
  const key = await crypto.subtle.importKey('raw', bytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, bytes.encode(text)));
}

export async function hashPassword(password) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); return { salt, hash: await scramble(password, salt) }; }

export function createAuth({ store, secret, now }) {
  const saved = () => store.get('password');

  // Saves a password. `version` is 0 for the first one, so a second set-up can never replace it.
  async function setPassword(password, version) {
    return store.set('password', await hashPassword(password), version);
  }

  async function checkPassword(password) {
    const doc = await saved();
    return !!doc && same(await scramble(password, doc.value.salt), doc.value.hash);
  }

  // Counts the try before checking it, so many tries at the same moment cannot slip through.
  async function startTry(address) {
    const key = `fails:${address}`, doc = await store.get(key), last = doc?.value;
    const count = last && now() < last.until ? last.count : 0;
    if (count >= MAX_FAILS) return false;
    return (await store.set(key, { count: count + 1, until: now() + LOCK_MS }, doc?.version ?? 0)) !== null;
  }
  const clearTries = async (address) => { const key = `fails:${address}`, doc = await store.get(key); if (doc) await store.set(key, { count: 0, until: 0 }, doc.version); };

  // The cookie carries the password's version, so changing the password signs every device out.
  async function newSession() {
    const text = `${now() + DAYS * 86400_000}.${(await saved()).version}`;
    return { value: `${text}.${await sign(secret, text)}`, maxAge: DAYS * 86400 };
  }
  async function signedIn(cookie = '') {
    const [until, version, mark] = cookie.split('.');
    if (!mark || !same(mark, await sign(secret, `${until}.${version}`)) || Number(until) < now()) return false;
    return String((await saved())?.version) === version;
  }
  return { hasPassword: async () => !!(await saved()), setPassword, checkPassword, startTry, clearTries, newSession, signedIn, version: async () => (await saved())?.version ?? 0 };
}
