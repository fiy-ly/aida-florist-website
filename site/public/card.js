// The wish card: it slides out of the box toward you, you write on it, then it goes back with your words.
import * as THREE from 'three';
import { loadCatalogue } from './js/load.js';

import { FREE_WORDS, countWords } from './js/shared/order.js';
const CARD = { width: 0.94, height: 0.67 };
const FONT = '"Caveat", "Segoe Print", cursive', INK = '#26221f';
const TEXT = { comfy: 24, least: 16, line: 1.08 }; // px; below 16 an iPhone zooms the page in
const EASE = 'cubic-bezier(.2, .85, .25, 1)';

// ---- the paper on the box ----
function wrap(x, text, width) {
  const lines = [];
  for (const row of text.split('\n')) {
    let line = '';
    for (const word of row.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      if (x.measureText(longer).width <= width) { line = longer; continue; }
      if (line) lines.push(line);
      line = word;
      while (x.measureText(line).width > width) { // one very long word
        let n = line.length - 1;
        while (n > 1 && x.measureText(line.slice(0, n)).width > width) n--;
        lines.push(line.slice(0, n)); line = line.slice(n);
      }
    }
    lines.push(line);
  }
  return lines;
}

export function makePaper() {
  const c = document.createElement('canvas'); c.width = 940; c.height = 670;
  const x = c.getContext('2d'), map = new THREE.CanvasTexture(c), pad = 56;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const plain = new THREE.MeshStandardMaterial({ color: '#fffefa' }), face = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(CARD.width, CARD.height, 0.008), [plain, plain, plain, plain, face, plain]);
  const write = (text) => {
    x.fillStyle = '#fffefa'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = text ? INK : '#8a6a72'; x.textBaseline = 'middle';
    let size = 164, lines;
    do {
      size -= 4; x.font = `500 ${size}px ${FONT}`;
      lines = wrap(x, text || 'Tap here to\nwrite your wish', c.width - pad * 2);
    } while (lines.length * size * 1.08 > c.height - pad * 2 && size > 24);
    const spare = c.height - pad * 2 - lines.length * size * 1.08;
    const top = pad + Math.max(0, Math.min(spare, spare / 2 + 70)); // short wishes sit below the paperclip
    lines.forEach((l, i) => x.fillText(l, pad, top + (i + 0.5) * size * 1.08));
    map.needsUpdate = true;
  };
  write('');
  return { mesh, write };
}

// Where the paper's corners are on the screen right now.
function corners(mesh, camera, canvas) {
  const b = canvas.getBoundingClientRect(), v = new THREE.Vector3();
  return [[-1, 1], [1, 1], [-1, -1]].map(([sx, sy]) => {
    mesh.localToWorld(v.set((sx * CARD.width) / 2, (sy * CARD.height) / 2, 0.005)).project(camera);
    return [b.left + ((v.x + 1) / 2) * b.width, b.top + ((1 - v.y) / 2) * b.height];
  });
}

// ---- writing on it ----
export function setupCard({ paper, camera, canvas, faceFront, calm, onChange }) {
  const dialog = document.getElementById('card'), sheet = dialog.querySelector('.paper');
  const input = dialog.querySelector('textarea'), count = document.getElementById('card-count'), bar = dialog.querySelector('.card-bar');
  let state = 'closed', longPrice = 0; // RM, set by the shop in the admin page
  const words = () => countWords(input.value);
  const extra = () => (words() > FREE_WORDS ? longPrice : 0);

  // Keeps the card and the word count above the phone's keyboard. Gives the most height the paper can have.
  function makeRoom() {
    const seen = window.visualViewport ?? { height: innerHeight, offsetTop: 0 }, short = seen.height < 480;
    const top = short ? 12 : Math.max(76, innerHeight * 0.13);
    dialog.style.paddingTop = `${seen.offsetTop + top}px`;
    return seen.height - top - bar.offsetHeight - 24;
  }

  function refresh() {
    const room = makeRoom(), width = sheet.clientWidth, usual = Math.min(room, (width * CARD.height) / CARD.width);
    let size = Math.round(width / 9);
    const shrink = (least) => { do { size -= 1; input.style.fontSize = `${size}px`; } while (input.scrollHeight > input.clientHeight && size > least); };
    sheet.style.height = `${usual}px`; shrink(TEXT.comfy);
    if (input.scrollHeight > input.clientHeight) { // a long wish: a longer card, then smaller writing
      sheet.style.height = `${room}px`;
      if (input.scrollHeight > input.clientHeight) shrink(TEXT.least);
      else { input.style.height = '0'; const needed = input.scrollHeight + sheet.offsetHeight - sheet.clientHeight + parseFloat(getComputedStyle(sheet).paddingTop) * 2; input.style.height = ''; sheet.style.height = `${Math.min(room, Math.ceil(needed) + 2)}px`; }
    }
    const n = words(), names = n === 1 ? 'word' : 'words';
    count.textContent = n > FREE_WORDS ? `${n} ${names}${longPrice ? `, +RM${longPrice}` : ''}` : `${n} of ${FREE_WORDS} free words`;
  }

  // The style that lays the flat card exactly over the 3D one.
  function onBox() {
    const [tl, tr, bl] = corners(paper.mesh, camera, canvas), w = sheet.offsetWidth, h = sheet.offsetHeight;
    const m = [(tr[0] - tl[0]) / w, (tr[1] - tl[1]) / w, (bl[0] - tl[0]) / h, (bl[1] - tl[1]) / h, tl[0] - sheet.offsetLeft, tl[1] - sheet.offsetTop];
    return `matrix(${m.join(',')})`;
  }

  const fly = (frames, duration) => sheet.animate(frames, { duration: calm ? 0 : duration, easing: EASE, fill: 'both' }).finished;

  async function open() {
    if (state !== 'closed') return;
    state = 'moving';
    await faceFront(true);
    dialog.showModal(); refresh(); input.focus({ preventScroll: true });
    paper.mesh.visible = false; dialog.classList.add('open');
    await fly([{ transform: onBox() }, { transform: 'none' }], 750);
    state = 'open'; refresh();
  }

  async function close() {
    if (state !== 'open') return;
    state = 'moving';
    input.blur(); paper.write(input.value.trim()); dialog.classList.remove('open');
    await fly([{ transform: 'none' }, { transform: onBox() }], 600);
    paper.mesh.visible = true; dialog.close();
    sheet.getAnimations().forEach((a) => a.cancel());
    state = 'closed'; faceFront(false); onChange();
  }

  loadCatalogue().then((shop) => { longPrice = shop.longCardPrice / 100; onChange(); if (dialog.open) refresh(); }).catch(() => { /* the order form shows the price */ });
  input.addEventListener('input', refresh);
  const fit = () => { if (dialog.open && state !== 'moving') refresh(); };
  addEventListener('resize', fit);
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, fit); // the keyboard opens or closes
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  for (const type of ['wheel', 'touchmove']) // keep the page behind still
    dialog.addEventListener(type, (e) => { if (e.target !== input) e.preventDefault(); }, { passive: false });
  document.getElementById('card-done').onclick = close;
  document.getElementById('card-open').onclick = open;
  document.fonts?.load(`500 40px ${FONT}`).then(() => paper.write(input.value.trim())).catch(() => {}); // the fallback font stays
  const restore = (text) => { input.value = text; paper.write(text.trim()); };
  return { open, extra, text: () => input.value.trim(), restore };
}
