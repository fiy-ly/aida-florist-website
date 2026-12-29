// The "Tell us your budget" section: ends in a WhatsApp chat with the florist.
import { loadCatalogue, make } from './load.js';
import { OCCASIONS } from './shared/catalogue.js';
import { BUDGETS, IDEAS_MAX, STYLES, checkCustom, customLink } from './shared/custom.js';
import { malaysiaDate } from './shared/order.js';

const $ = (id) => document.getElementById(id), form = $('custom-form'), field = (name) => form.elements[name];
const picks = (box, name, choices) => $(box).replaceChildren(...choices.map(([value, text]) => make('label', {}, make('input', { type: 'radio', name, value }), make('span', { textContent: text }))));
picks('budgets', 'budget', [...BUDGETS.map((rm) => [String(rm), `RM${rm}`]), ['other', 'Other amount'], ['unsure', 'Not sure']]);
picks('reasons', 'occasion', OCCASIONS.map((o) => [o.id, o.name]));
picks('styles', 'style', Object.entries(STYLES));
field('ideas').maxLength = IDEAS_MAX; field('date').min = malaysiaDate();
let catalogue = null;
const ready = loadCatalogue().then((c) => { catalogue = c; }).catch(() => { /* tried again on send */ });

const read = () => Object.fromEntries(['budget', 'other', 'occasion', 'style', 'date', 'ideas'].map((name) => [name, field(name).value]));
function clear() { $('custom-problem').textContent = ''; form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid')); }
form.addEventListener('input', (event) => {
  clear(); $('other-box').hidden = field('budget').value !== 'other';
  if (event.target.value === 'other') field('other').focus();
});
form.addEventListener('submit', async (event) => {
  event.preventDefault(); clear();
  await ready;
  if (!catalogue) { try { catalogue = await loadCatalogue(); } catch { $('custom-problem').textContent = 'No connection. Please try again.'; return; } }
  const wish = read(), [problem] = checkCustom(wish, catalogue.closedDates);
  if (problem) {
    const found = field(problem.field), input = found instanceof RadioNodeList ? found[0] : found;
    $('custom-problem').textContent = problem.message; input.setAttribute('aria-invalid', 'true'); input.focus({ preventScroll: true }); (input.closest('fieldset') ?? input.closest('label')).scrollIntoView({ block: 'center' });
    return;
  }
  if (!catalogue.whatsapp) { $('custom-problem').textContent = "The shop's WhatsApp is not connected yet."; return; }
  const link = customLink(catalogue.whatsapp, wish);
  $('custom-note').replaceChildren('Did you press send in WhatsApp? We only get your message after that. ', make('a', { href: link, textContent: 'Open WhatsApp again' }));
  location.href = link;
});
