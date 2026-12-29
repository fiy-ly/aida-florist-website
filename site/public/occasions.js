// "Who is it for?" section: it stays in place while the page scrolls and opens one occasion at a time.
import { OCCASIONS } from './js/shared/catalogue.js';
import { loadCatalogue, loadSamples } from './js/load.js';

const [catalogue, samples] = await Promise.all([loadCatalogue().catch(() => ({ products: [] })), loadSamples()]);
function pictureOf(occasion) { // the shop's own photo first, then a sample
  const own = catalogue.products.find((p) => p.occasion === occasion.id && p.photo), sample = samples.occasions?.[occasion.id];
  return own ? { src: `/photos/${own.photo}`, alt: own.alt || own.name } : sample ? { src: `/samples/${sample.photo}`, alt: sample.alt } : null;
}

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
  const found = pictureOf(o), picture = found
    ? Object.assign(make('img', ''), found)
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
// This section only gets its full height now, so a link to a part below it has to be followed again.
const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), SETTLE = 4000;
if (target) { // other parts still grow while they load: stay on the target until then, or until the customer touches the page
  const grow = new ResizeObserver(() => target.scrollIntoView({ behavior: 'instant' })), stop = () => grow.disconnect();
  target.scrollIntoView({ behavior: 'instant' }); grow.observe(document.body); setTimeout(stop, SETTLE);
  for (const touch of ['pointerdown', 'touchstart', 'wheel', 'keydown']) addEventListener(touch, stop, { once: true, passive: true });
}
