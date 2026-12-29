// Points and levels: pure rules used by the website, the admin page and the server. Money is in sen.
export const MIN_MEMBER_PASSWORD = 8, MAX_LEVELS = 5;
export const REWARDS_START = {
  needed: 100, worth: 200, // 100 points give RM2 off; RM1 paid gives 1 point
  levels: [{ name: 'Bud', from: 0, gift: '' }, { name: 'Bloom', from: 30000, gift: '' }, { name: 'Bouquet', from: 80000, gift: 'A birthday treat' }],
};
const DAY = 86400_000, HOLD_DAYS = 14, YEAR_DAYS = 365;
const whole = (n, least, most) => Number.isInteger(n) && n >= least && n <= most;
const isText = (t, most, least = 0) => typeof t === 'string' && t.trim().length >= least && t.length <= most;

export function checkRewards(r) {
  const problems = [];
  if (!whole(r?.needed, 1, 100000)) problems.push('Points needed must be a whole number, 1 or more.');
  if (!whole(r?.worth, 1, 100000)) problems.push('Please check the RM off.');
  if (!Array.isArray(r?.levels) || !whole(r.levels.length, 1, MAX_LEVELS)) return [...problems, 'Please check the levels.'];
  if (!r.levels.every((l) => isText(l?.name, 30, 1) && isText(l?.gift, 100) && whole(l?.from, 0, 100000000))) problems.push('Every level needs a name and an amount.');
  else if (r.levels[0].from !== 0 || r.levels.some((l, i) => i && l.from <= r.levels[i - 1].from)) problems.push('The first level starts at RM0, and each level needs more than the one before.');
  return problems;
}

// 'MM-DD', or '' when the customer keeps it private.
export const isBirthday = (text) => text === '' || (/^\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(`2024-${text}T00:00:00Z`)) && new Date(`2024-${text}T00:00:00Z`).toISOString().slice(5, 10) === text);

// An order nobody confirmed in 14 days gives its points back.
export const stateOf = (order, now) => (order.status === 'waiting' && now - order.at > HOLD_DAYS * DAY ? 'expired' : order.status);
const holds = (order, now) => ['waiting', 'paid'].includes(stateOf(order, now));

export const balanceOf = (member, now) =>
  member.changes.reduce((sum, c) => sum + c.points, 0) + member.orders.reduce((sum, o) => sum + (o.status === 'paid' ? o.earned : 0) - (holds(o, now) ? o.used : 0), 0);
export const pointsFor = (sen) => Math.floor(sen / 100);
export const offFor = (points, rewards) => Math.floor(points / rewards.needed) * rewards.worth;
// The most points this order can use: whole rewards only, and never more off than the price.
export const usablePoints = (balance, total, rewards) => Math.max(0, Math.min(Math.floor(balance / rewards.needed), Math.floor(total / rewards.worth))) * rewards.needed;

export function levelOf(member, rewards, now) {
  const spent = member.orders.reduce((sum, o) => sum + (o.status === 'paid' && now - o.at < YEAR_DAYS * DAY ? o.paid : 0), 0);
  const at = rewards.levels.findLastIndex((l) => spent >= l.from), next = rewards.levels[at + 1] ?? null;
  return { spent, level: rewards.levels[at], next: next && { name: next.name, left: next.from - spent } };
}
