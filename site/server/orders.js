// Emails each order to the shop as a backup to WhatsApp. The order is passed on and never saved here.
import { checkOrder, findProduct, money, orderMessage, priceLines, readOrder } from '../public/js/shared/order.js';

const HOUR = 3600_000, PER_PERSON = { max: 10, time: HOUR }, EVERYONE = { max: 200, time: 24 * HOUR };
const NOTE = 'This is a backup copy from your website. Check WhatsApp too: the customer may not have pressed send there yet.';

export const isEmail = (text) => typeof text === 'string' && text.length <= 200 && /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"().]{2,}$/.test(text);

export function createOrders({ store, sendEmail, secret, now }) {
  const shopEmail = async () => (await store.get('email'))?.value ?? '';

  async function saveEmail(email) { const doc = await store.get('email'); return (await store.set('email', email, doc?.version ?? 0)) !== null; }

  async function allow(key, { max, time }) {
    const doc = await store.get(key), last = doc?.value, open = last && now() < last.until;
    if (open && last.count >= max) return false;
    return (await store.set(key, { count: open ? last.count + 1 : 1, until: open ? last.until : now() + time }, doc?.version ?? 0)) !== null;
  }
  async function hidden(address) { // so no customer's internet address is kept
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:${address}`));
    return Array.from(new Uint8Array(hash).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function deliver(message) {
    const to = await shopEmail();
    if (!sendEmail || !to) return false;
    try { await sendEmail({ to, ...message }); return true; } catch { console.error('An order email could not be sent.'); return false; }
  }

  // Gives { status, emailed } or { status, problems }. Prices always come from the shop's own list.
  // member: { name, rewards, record } when a member is signed in. record() saves the order in their account.
  async function take(body, catalogue, address, member = null) {
    const order = readOrder(body);
    if (!order) return { status: 400, problems: ['The order is not complete.'] };
    const problems = checkOrder(catalogue, order, new Date(now())).map((p) => p.message);
    if (problems.length) return { status: 400, problems };
    if (!(await allow(`orders:${await hidden(address)}`, PER_PERSON)) || !(await allow('orders:all', EVERYONE))) return { status: 429, problems: ['Too many orders. Please send yours on WhatsApp.'] };
    if (order.points && !member) return { status: 401, problems: ['Please log in again to use your points.'] };
    const { total, plus } = priceLines(catalogue, order, member?.rewards);
    const refused = member && (await member.record({ order, total, plus, item: findProduct(catalogue, order).name }));
    if (refused && order.points) return { status: 409, problems: [refused] };
    return { status: 200, emailed: await deliver({ subject: `New order ${order.id}, ${money(total)}${plus}`, text: `${NOTE}\n\n${orderMessage(catalogue, order, member)}` }), ...(member && { saved: !refused }) };
  }

  const test = () => deliver({ subject: 'Test email from your website', text: 'Order emails are working. This is only a test.' });
  return { shopEmail, saveEmail, take, test, ready: !!sendEmail };
}
