// Drink and cake: the customer says yes or no to each, then writes 3 choices in case one is sold out.
const PRICES = { drink: 14, cake: 16 }; // guesses

export function setupExtras({ onChange }) {
  const dialog = document.getElementById('extras'), form = dialog.querySelector('form'), error = document.getElementById('extras-error');
  let order = { drink: { on: true, choices: ['', '', ''] }, cake: { on: false, choices: ['', '', ''] } }, cakeShop = '';
  const parts = Object.keys(PRICES).map((name) => {
    const box = form.querySelector(`[data-extra=${name}]`);
    return { name, on: box.querySelector('[type=checkbox]'), list: box.querySelector('.choices'), inputs: [...box.querySelectorAll('[type=text]')] };
  });

  const sync = () => parts.forEach((p) => { p.list.hidden = !p.on.checked; });
  function open() {
    for (const p of parts) {
      p.on.checked = order[p.name].on;
      p.inputs.forEach((input, i) => { input.value = order[p.name].choices[i]; input.removeAttribute('aria-invalid'); });
    }
    form.elements.cakeShop.value = cakeShop;
    error.textContent = ''; sync(); dialog.showModal();
  }

  form.addEventListener('change', sync);
  form.addEventListener('input', (e) => { e.target.removeAttribute('aria-invalid'); error.textContent = ''; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const empty = parts.filter((p) => p.on.checked).flatMap((p) => p.inputs).filter((input) => !input.value.trim());
    if (empty.length) {
      empty.forEach((input) => input.setAttribute('aria-invalid', 'true'));
      error.textContent = 'Please write all 3 choices, or switch it off.';
      empty[0].focus(); return;
    }
    if (parts.find((p) => p.name === 'cake').on.checked && !form.elements.cakeShop.value) {
      error.textContent = 'Please choose ZUS or Secret Recipe for the cake.';
      form.elements.cakeShop[0].focus(); return;
    }
    cakeShop = form.elements.cakeShop.value;
    order = Object.fromEntries(parts.map((p) => [p.name, { on: p.on.checked, choices: p.inputs.map((input) => input.value.trim()) }]));
    dialog.close(); onChange();
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.getElementById('extras-cancel').onclick = () => dialog.close();
  document.getElementById('extras-open').onclick = open;

  return {
    open,
    state: () => structuredClone(order),
    restore: (saved) => { order = saved; },
    has: (name) => order[name].on,
    price: () => Object.keys(PRICES).reduce((sum, name) => sum + (order[name].on ? PRICES[name] : 0), 0),
  };
}
