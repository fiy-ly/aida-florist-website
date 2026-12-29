// "Who is it for?" section: it stays in place while the page scrolls and opens one occasion at a time.
import { OCCASIONS } from './products.js';

const STEP = 0.6; // screens of scrolling for each occasion

const section = document.getElementById('occasions'), list = section.querySelector('ul');
const pictures = section.querySelector('.pictures'), dots = section.querySelector('.dots');
section.style.height = `${(1 + STEP * OCCASIONS.length) * 100}vh`;

const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const rows = OCCASIONS.map((o, i) => {
  const li = make('li', ''), title = make('button', 'name', o.name), more = make('div', 'more'), inner = make('div', '');
  const go = Object.assign(make('a', 'button', 'See ready-made flowers'), { href: `shop.html?for=${o.id}` });
  go.setAttribute('aria-label', `See ready-made flowers: ${o.name}`);
  inner.append(make('p', '', o.text), go); more.append(inner); li.append(title, more); list.append(li);
  title.addEventListener('click', () => scrollTo({ top: section.offsetTop + (i + 0.5) * STEP * innerHeight }));
  const picture = o.photo
    ? Object.assign(make('img', ''), { src: `photos/${o.photo}`, alt: o.alt })
    : make('div', 'missing', `Your ${o.name.toLowerCase()} photo goes here`);
  pictures.append(picture);
  const dot = make('i', ''); dots.append(dot);
  return { li, title, more, picture, dot };
});

let open = -1;
function update() {
  const past = (scrollY - section.offsetTop) / (STEP * innerHeight);
  const now = Math.min(OCCASIONS.length - 1, Math.max(0, Math.floor(past)));
  document.body.classList.toggle('on-white', scrollY > section.offsetTop - 60);
  // Snapping is for the first two screens. Here it would stop a smooth scroll when a row opens.
  document.documentElement.classList.toggle('no-snap', scrollY > section.offsetTop - innerHeight / 2);
  if (now === open) return;
  open = now;
  rows.forEach((r, i) => {
    for (const e of [r.li, r.picture, r.dot]) e.classList.toggle('on', i === now);
    r.more.inert = i !== now; r.title.setAttribute('aria-expanded', i === now);
    r.picture.ariaHidden = String(i !== now);
  });
}
addEventListener('scroll', update, { passive: true });
addEventListener('resize', update);
update();
