// "Tell us your budget": the WhatsApp message that starts a chat with the florist. Nothing here is saved.
import { OCCASIONS, isDate } from './catalogue.js';
import { malaysiaDate, money, niceDate } from './order.js';

export const BUDGETS = [50, 100, 150, 200], MOST_RM = 20000, IDEAS_MAX = 600;
export const STYLES = { bouquet: 'Bouquet', box: 'Cup holder', unsure: 'Not sure, please suggest' };

// "150", "RM 1,200" and "99.50" become sen. Anything else gives 0.
export function budgetSen(text) {
  const plain = String(text).replace(/rm|[\s,]/gi, ''), sen = /^\d{1,6}(\.\d{1,2})?$/.test(plain) ? Math.round(Number(plain) * 100) : 0;
  return sen <= MOST_RM * 100 ? sen : 0;
}

// wish: { budget: '150', 'other' or 'unsure', other, occasion, style, date, ideas }
export function checkCustom(wish, closedDates = [], now = new Date()) {
  const problems = [], add = (field, message) => problems.push({ field, message });
  if (!wish.budget) add('budget', 'Please choose your budget.');
  else if (wish.budget === 'other' && !budgetSen(wish.other)) add('other', 'Please write your budget in RM, like 120.');
  if (wish.date && (!isDate(wish.date) || wish.date < malaysiaDate(now))) add('date', 'Please choose today or a later date.');
  else if (closedDates.includes(wish.date)) add('date', 'Sorry, the shop is closed that day.');
  return problems;
}

export function customMessage(wish) {
  const budget = wish.budget === 'unsure' ? 'Not sure yet, please advise me' : money(budgetSen(wish.budget === 'other' ? wish.other : wish.budget));
  const occasion = OCCASIONS.find((o) => o.id === wish.occasion)?.name, ideas = wish.ideas.trim();
  return [
    "Hi Aida Florist, I'd like to customise my flowers. Can you help me?", '',
    `*Budget:* ${budget}`,
    ...(occasion ? [`*Occasion:* ${occasion}`] : []),
    ...(STYLES[wish.style] ? [`*Gift style:* ${STYLES[wish.style]}`] : []),
    ...(wish.date ? [`*Needed on:* ${niceDate(wish.date)}`] : []),
    ...(ideas ? ['', '*My ideas*', ideas] : []),
  ].join('\n');
}
export const customLink = (whatsapp, wish) => `https://wa.me/${whatsapp}?text=${encodeURIComponent(customMessage(wish))}`;
