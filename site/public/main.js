import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FLOWERS, calyxGeometry, leafMaterial, stemMaterial } from './blooms.js';
import { BOX, carrier, greenery } from './carrier.js';
import { wrap } from './bouquet.js';
import { setupCard } from './card.js';
import { setupExtras } from './extras.js';
import { loadBuild, saveBuild } from './js/build.js';
import { BUILDER_ORDERS } from './js/shared/builder.js';

const BASE_PRICE = 15;       // box or wrap: a guess, like the flower prices in blooms.js
const PLACES = 18;
const DOME = 1.12;           // how far flowers stand from the middle of their side
const TAP_PX = 8;            // less movement than this is a tap
const SNAP_PX = 170;         // how near the bouquet a dragged flower must be
const SLIDE_PX = 35, WHEEL_REST_MS = 250; // a sideways slide changes box and bouquet; a touchpad slide counts once until it rests
const HOLD_MS = 350;         // rest this long first to move a flower or turn the gift instead of sliding
const SLOW_FPS = 25;         // battery savers cap at 30, which is not "slow"
const SAMPLE = [ // flower, and roughly where it goes: right, up, front
  ['rose-pink', 0.2, 0.62, 0.75], ['daisy', -0.35, 0.6, 0.7], ['daisy', 0.8, 0.5, 0.4], ['button', 0.65, 0.3, 0.75], ['daisy', -0.1, 0.25, 1],
  ['carnation-pink', 0.95, 0.35, 0], ['carnation-pink', -0.1, 1, 0], ['goldenrod', -0.4, 0.9, -0.3], ['goldenrod', 0.4, 0.9, -0.3],
  ['caspia', 0.8, 0.6, -0.4], ['button', 0.55, 0.85, 0.2], ['rose-red', 0.3, 0.5, -0.9], ['daisy', 0, 0.5, -0.8], ['rose-white', 1, 0.7, 0.5], ['carnation-pink', 0, 0.8, 0.5]];

const $ = (id) => document.getElementById(id);
const canvas = $('view'), ghost = $('ghost'), hint = $('hint'), tools = $('tools');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const kind = Object.fromEntries(FLOWERS.map((f) => [f.id, f]));

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping; // keeps petal colours true
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
const sun = new THREE.DirectionalLight('#fff0dc', 3);
sun.position.set(-4, 5.5, 4.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0005; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
const rim = new THREE.DirectionalLight('#ffe9f2', 1.1);
rim.position.set(4, 3, -5);
scene.add(sun, rim);

const tilt = new THREE.Group(), spin = new THREE.Group(), model = new THREE.Group();
scene.add(tilt); tilt.add(spin); spin.add(model);
const { group: box, paper, card: cardModel, drink, cake } = carrier();
model.add(cardModel, drink, cake);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#5a2430', opacity: 0.3 }));
floor.position.y = -BOX.height - 0.01; floor.receiveShadow = true; tilt.add(floor);

const UP = new THREE.Vector3(0, 1, 0);
const stemGeo = new THREE.CylinderGeometry(0.022, 0.028, 1, 6).translate(0, -0.5, 0);
const preview = new THREE.Mesh(FLOWERS[0].geometry); preview.visible = false; model.add(preview);

// Places on a dome, leaning toward the front so blooms face the customer.
const dome = ({ spread, lean, low, beside }) => Array.from({ length: PLACES }, (_, i) => {
  const y = 1 - ((i + 0.5) / PLACES) * (1 - Math.cos(spread)), r = Math.sqrt(1 - y * y), a = i * 2.39996 + 1.2;
  const d = new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyAxisAngle(new THREE.Vector3(1, 0, 0), lean);
  if (beside && d.x < 0) d.x *= 0.4; // keep clear of the handle and drink
  d.y = Math.max(d.y, low);
  return d.normalize();
});

// The two gifts. heart: where the stems meet. The same flowers move from one to the other.
const LOOKS = {
  box: { name: 'cup holder', heart: new THREE.Vector3(0.74, 0.1, 0.05), yaw: -0.42, low: 0.2, places: dome({ spread: 1.42, lean: 0.42, low: 0.2, beside: true }), body: box, card: [0.5, -0.42, BOX.depth / 2 + 0.05, -0.05, -0.07] },
  bouquet: { name: 'bouquet', heart: new THREE.Vector3(0, 0.5, 0), yaw: -0.2, low: 0.42, places: dome({ spread: 1.12, lean: 0.3, low: 0.42 }), body: wrap(), card: [0.12, 0.16, 0.98, 0.34, -0.05] },
};
for (const l of Object.values(LOOKS)) {
  const leaves = greenery(l.heart); leaves.position.y = l === LOOKS.box ? 0 : 0.62;
  l.parts = new THREE.Group(); l.parts.add(l.body, leaves); model.add(l.parts);
}
let look = LOOKS.box, extras = null;

function arrange() {
  const drinkOn = extras.has('drink'), cakeOn = extras.has('cake'), both = drinkOn && cakeOn, inBox = look === LOOKS.box;
  for (const l of Object.values(LOOKS)) l.parts.visible = l === look;
  const [x, y, z, tip, turn] = look.card;
  cardModel.position.set(x, y, z); cardModel.rotation.set(tip, 0, turn);
  drink.visible = drinkOn; cake.visible = cakeOn;
  if (inBox) drink.position.set(-0.7, -0.19, 0); else drink.position.set(-1.6, -0.2, both ? -0.25 : 0.2);
  if (!inBox) cake.position.set(both ? -1.25 : -1.55, -BOX.height, both ? 0.7 : 0.2);
  else if (both) cake.position.set(-0.62, -BOX.height, 1.12);
  else cake.position.set(-0.7, -0.45, 0);
  cake.scale.setScalar(both ? 0.78 : 1);
  model.position.x = inBox ? -0.2 : drinkOn || cakeOn ? 0.65 : 0; // turn around the middle of the whole gift
}

let card = null, held = false; // held: facing front while the card is being written
let blooms = [], picked = null, yaw = look.yaw, pitch = 0.27, yawSpeed = 0, lastTouch = -1e4;
const bloomAt = (place) => blooms.find((b) => b.place === place);
const freePlace = () => look.places.findIndex((_, i) => !bloomAt(i));

function addBloom(id, place = freePlace()) {
  if (place < 0) { say(`The ${look.name} is full. Remove a flower first.`); return; }
  const f = kind[id], group = new THREE.Group(), head = new THREE.Mesh(f.geometry, f.normal);
  head.scale.setScalar(f.size); head.rotation.y = place * 1.7; head.castShadow = head.receiveShadow = true;
  const rod = new THREE.Mesh(stemGeo, stemMaterial); rod.castShadow = true;
  group.add(head, rod); model.add(group);
  if (['rose', 'carnation'].includes(f.shape)) { const c = new THREE.Mesh(calyxGeometry, leafMaterial); c.castShadow = true; head.add(c); }
  blooms.push({ id, place, group, head, rod, dir: look.places[place].clone(), goal: look.places[place].clone(), grow: calm ? 1 : 0.01, speed: 0 });
  settle(); refresh();
}

function removeBloom(b) {
  model.remove(b.group);
  blooms = blooms.filter((x) => x !== b);
  if (picked === b) pick(null);
  settle(); refresh();
}

// Nudge neighbours apart so big and small blooms sit side by side instead of through each other.
function settle() {
  const real = blooms.filter((b) => !kind[b.id].filler), push = new THREE.Vector3();
  blooms.forEach((b) => b.goal.copy(look.places[b.place]));
  for (let step = 0; step < 50; step++) {
    for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) {
      const a = real[i], b = real[j], room = ((kind[a.id].size + kind[b.id].size) * 0.8) / DOME;
      push.copy(a.goal).sub(b.goal);
      const gap = push.length();
      if (gap >= room || gap < 1e-5) continue;
      push.multiplyScalar(((room - gap) / gap) * 0.4);
      a.goal.add(push); b.goal.sub(push);
    }
    for (const b of real) {
      b.goal.lerp(look.places[b.place], 0.06);
      b.goal.y = Math.max(b.goal.y, look.low); b.goal.normalize();
      if (look !== LOOKS.box) continue;
      const inner = (0.06 + kind[b.id].size * 0.7 - look.heart.x) / DOME; // never through the handle
      if (b.goal.x < inner) { b.goal.x = inner; b.goal.normalize(); }
    }
  }
}

function pick(b) {
  if (picked) picked.head.material = kind[picked.id].normal;
  picked = b;
  if (b) b.head.material = kind[b.id].picked;
  tools.hidden = !b; hint.hidden = !!b;
  if (b) tools.querySelector('[data-act=colour]').hidden = colours(b.id).length < 2;
}

function say(text) { hint.textContent = text; hint.hidden = false; }

function refresh() {
  const n = blooms.length, sum = blooms.reduce((t, b) => t + kind[b.id].price, 0);
  $('total').textContent = `RM${n ? BASE_PRICE + sum + (card?.extra() ?? 0) + extras.price() : 0}`;
  $('count').textContent = `${n} of ${PLACES} stalks`;
  if (!picked) say(n ? `Slide for the ${look === LOOKS.box ? 'bouquet' : 'cup holder'}. Tap anything to edit it, or hold a flower to move it.` : `Drag a flower into the ${look.name}, or tap it`);
}

// ---- finding things under the finger ----
const v = new THREE.Vector3(), w = new THREE.Vector3(), ray = new THREE.Raycaster(), ball = new THREE.Sphere();
const spotOf = (dir, out) => out.copy(dir).multiplyScalar(DOME).add(look.heart);

function bloomUnder(e) {
  const b = canvas.getBoundingClientRect();
  ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 }, camera);
  let best = null, near = Infinity;
  for (const x of blooms) {
    const f = kind[x.id];
    x.group.localToWorld(ball.center.set(0, f.filler ? 0.3 : 0.1, 0));
    ball.radius = f.filler ? 0.32 : f.size * 0.8;
    if (!ray.ray.intersectSphere(ball, v)) continue;
    const d = v.distanceTo(camera.position) + (f.filler ? 0.5 : 0); // prefer blooms over fillers
    if (d < near) { near = d; best = x; }
  }
  return best;
}

// True when the wish card is what you see under the finger, not a flower in front of it.
function cardUnder(e) {
  bloomUnder(e); // aims the ray
  const hit = ray.intersectObject(paper.mesh)[0];
  if (!hit || w.set(0, 0, 1).transformDirection(paper.mesh.matrixWorld).dot(ray.ray.direction) > 0) return false;
  return !ray.intersectObjects(blooms.map((b) => b.head)).some((h) => h.distance < hit.distance);
}

const inside = (part, whole) => { for (let o = part; o; o = o.parent) if (o === whole) return true; return false; };

// What the finger is on: 'extras' for the drink, the cake or their side of the box, 'gift' for the rest, or nothing.
function partUnder(e) {
  bloomUnder(e); // aims the ray
  const seen = [look.body, cardModel, drink, cake, ...blooms.map((b) => b.head)].filter((o) => o.visible);
  const hit = ray.intersectObjects(seen, true)[0];
  if (!hit) return null;
  const drinkSide = look === LOOKS.box && inside(hit.object, box) && model.worldToLocal(v.copy(hit.point)).x < -0.1;
  return drinkSide || inside(hit.object, drink) || inside(hit.object, cake) ? 'extras' : 'gift';
}

// Nearest place on the side facing the viewer. With freeOnly, taken places are skipped.
function placeUnder(e, freeOnly) {
  const b = canvas.getBoundingClientRect();
  let best = -1, near = SNAP_PX;
  look.places.forEach((dir, i) => {
    if (freeOnly && bloomAt(i)) return;
    w.copy(dir).transformDirection(model.matrixWorld);
    model.localToWorld(spotOf(dir, v));
    if (w.dot(camera.position.clone().sub(v).normalize()) < -0.1) return;
    v.project(camera);
    const d = Math.hypot(b.left + ((v.x + 1) / 2) * b.width - e.clientX, b.top + ((1 - v.y) / 2) * b.height - e.clientY);
    if (d < near) { near = d; best = i; }
  });
  return best;
}

function showPreview(place, id) {
  preview.visible = place >= 0;
  if (place < 0) return;
  const f = kind[id];
  preview.geometry = f.geometry; preview.material = f.preview; preview.scale.setScalar(f.size);
  preview.quaternion.setFromUnitVectors(UP, look.places[place]);
  spotOf(look.places[place], preview.position).addScaledVector(look.places[place], -(f.sink || 0));
}

// ---- sliding between the box and the bouquet ----
let slideX = 0, slideGoal = 0, nextLook = null;
const perPixel = () => (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z) / H;

function slideTo(name, way = name === 'bouquet' ? -1 : 1) {
  if (LOOKS[name] === (nextLook ?? look)) { slideGoal = nextLook ? slideGoal : 0; return; }
  pick(null);
  nextLook = LOOKS[name]; slideGoal = way * (Math.max(giftX, W - giftX) * perPixel() + 2.4);
  for (const b of document.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(b.dataset.look === name));
  if (calm) { slideX = 0; swapLook(); slideX = 0; }
}
const otherLook = () => ((nextLook ?? look) === LOOKS.box ? 'bouquet' : 'box');

function swapLook() { // out of sight: change the gift, then bring it in from the other side
  look = nextLook; nextLook = null;
  slideX = -slideGoal; slideGoal = 0;
  yaw = look.yaw; yawSpeed = 0; lastTouch = performance.now();
  arrange(); settle();
  blooms.forEach((b) => b.dir.copy(b.goal));
  refresh();
}
for (const b of document.querySelectorAll('[data-look]')) b.onclick = () => slideTo(b.dataset.look);

// ---- turning the gift, and tapping or moving a flower ----
let hold = null;
canvas.addEventListener('pointerdown', (e) => {
  if (hold) return;
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('busy');
  const part = inBuilder ? partUnder(e) : 'gift';
  hold = { id: e.pointerId, start: performance.now(), part, slide: true, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, bloom: inBuilder ? bloomUnder(e) : null, moved: false };
  yawSpeed = 0;
});
canvas.addEventListener('pointermove', (e) => {
  if (hold?.id !== e.pointerId) return;
  lastTouch = performance.now();
  if (!hold.moved && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < TAP_PX) return;
  if (!hold.moved && inBuilder && hold.part && lastTouch - hold.start > HOLD_MS) hold.slide = false;
  hold.moved = true;
  if (hold.slide) { if (!nextLook) slideX = slideGoal = (e.clientX - hold.x) * perPixel(); return; }
  if (hold.bloom) { moveBloom(hold.bloom, placeUnder(e, false)); return; }
  const dx = e.clientX - hold.lastX, dy = e.clientY - hold.lastY;
  yaw += dx * 0.009; yawSpeed = dx * 0.009;
  if (e.pointerType === 'mouse') pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, 0.02, 1.1);
  hold.lastX = e.clientX; hold.lastY = e.clientY;
});
function release(e) {
  if (hold?.id !== e.pointerId) return;
  const across = e.clientX - hold.x;
  if (hold.moved && e.type === 'pointerup' && hold.slide && Math.abs(across) > SLIDE_PX) slideTo(otherLook(), Math.sign(across));
  else if (hold.slide && !nextLook) slideGoal = 0;
  if (!hold.moved && e.type === 'pointerup' && cardUnder(e)) { pick(null); card.open(); }
  else if (!hold.moved && e.type === 'pointerup' && hold.part === 'extras') { pick(null); extras.open(); }
  else if (!hold.moved && e.type === 'pointerup') { pick(hold.bloom === picked ? null : hold.bloom); refresh(); }
  hold = null; lastTouch = performance.now();
  canvas.classList.remove('busy');
}
canvas.addEventListener('pointerup', release);
// A finger on a flower moves the flower; anywhere else, up and down scrolls the page.
canvas.addEventListener('touchstart', (e) => { if (inBuilder && bloomUnder(e.touches[0])) e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointercancel', release);

// Two fingers sideways on a laptop touchpad arrive as a sideways wheel.
let wheelX = 0, wheelLast = 0, wheelUsed = false;
canvas.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); // not the browser's own back and forward
  const now = performance.now();
  if (now - wheelLast > WHEEL_REST_MS) { wheelX = 0; wheelUsed = false; }
  wheelLast = now; wheelX += e.deltaX;
  if (wheelUsed || Math.abs(wheelX) < SLIDE_PX) return;
  wheelUsed = true; slideTo(otherLook(), -Math.sign(wheelX));
}, { passive: false });

function moveBloom(b, place) {
  if (place < 0 || place === b.place) return;
  const other = bloomAt(place);
  if (other) other.place = b.place;
  b.place = place;
  settle();
}

// ---- the tray: slide sideways to see more, drag up to add ----
function makeTray() {
  const shot = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  shot.environment = scene.environment; shot.environmentIntensity = 0.6;
  const light = new THREE.DirectionalLight('#fff', 2.8); light.position.set(-2, 4, 3); shot.add(light);
  const mesh = new THREE.Mesh(FLOWERS[0].geometry); shot.add(mesh);
  renderer.setSize(220, 220, false);
  for (const f of FLOWERS) {
    mesh.geometry = f.geometry; mesh.material = f.normal;
    f.geometry.computeBoundingSphere();
    const { center, radius } = f.geometry.boundingSphere;
    const from = (f.filler ? new THREE.Vector3(0, 0.1, 1) : new THREE.Vector3(0, 0.85, 0.6)).normalize();
    cam.position.copy(center).addScaledVector(from, (radius / Math.sin((cam.fov * Math.PI) / 360)) * 0.95); cam.lookAt(center);
    renderer.render(shot, cam);
    const b = document.createElement('button'), img = new Image(), name = document.createElement('span'), note = document.createElement('small');
    b.className = 'flower'; b.disabled = !!f.soldOut;
    img.src = canvas.toDataURL(); img.alt = '';
    name.textContent = f.name; note.textContent = f.soldOut ? 'Sold out' : `RM${f.price}`;
    b.append(img, name, note);
    if (!f.soldOut) trayDrag(b, f.id, img.src);
    $('tray').append(b);
  }
}

function trayDrag(button, id, src) {
  let drag = null;
  button.addEventListener('pointerdown', (e) => {
    button.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: false, place: -1 };
  });
  button.addEventListener('pointermove', (e) => {
    if (!drag) return;
    lastTouch = performance.now();
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < TAP_PX) return;
    if (!drag.moved) { drag.moved = true; ghost.src = src; ghost.hidden = false; pick(null); }
    ghost.style.transform = `translate(${e.clientX}px, ${e.clientY - 30}px)`;
    drag.place = placeUnder(e, true);
    showPreview(drag.place, id);
  });
  const end = (e) => {
    if (!drag) return;
    const { moved, place } = drag;
    drag = null; ghost.hidden = true; preview.visible = false; lastTouch = performance.now();
    if (e.type === 'pointercancel') return; // the tray was being scrolled
    if (!moved) addBloom(id);
    else if (place >= 0) addBloom(id, place);
    else say(freePlace() < 0 ? `The ${look.name} is full. Remove a flower first.` : 'Drop it on the flowers');
  };
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  button.addEventListener('click', (e) => { if (e.detail === 0) addBloom(id); }); // keyboard
}

const colours = (id) => FLOWERS.filter((f) => f.shape === kind[id].shape && !f.soldOut).map((f) => f.id);
tools.addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!picked || !act) return;
  if (act === 'remove') { removeBloom(picked); return; }
  const same = colours(picked.id);
  picked.id = same[(same.indexOf(picked.id) + 1) % same.length];
  picked.head.material = kind[picked.id].picked;
  refresh();
});
const clear = () => { [...blooms].forEach(removeBloom); };
const sample = () => {
  clear();
  for (const [id, ...at] of SAMPLE) {
    const want = new THREE.Vector3(...at).normalize();
    const free = look.places.map((d, i) => i).filter((i) => !bloomAt(i)).sort((a, b) => look.places[b].dot(want) - look.places[a].dot(want));
    addBloom(id, free[0]);
  }
};
$('order-own').hidden = !BUILDER_ORDERS;
$('order-own').onclick = () => {
  if (!blooms.length) { say('Add a flower first, then order.'); return; }
  const style = Object.keys(LOOKS).find((name) => LOOKS[name] === (nextLook ?? look));
  if (saveBuild({ look: style, blooms: blooms.map(({ id, place }) => ({ id, place })), extras: extras.state(), wish: card.text(), fresh: true })) location.href = 'order.html?product=CUSTOM';
  else say("Your browser can't keep your flowers. Please turn off private browsing and try again.");
};
$('clear').onclick = clear;
$('sample').onclick = sample;

// ---- drawing ----
// The page scrolls from the first screen (0) to the builder (1), and the gift glides along with it.
const TOP = 2.3, BOTTOM = BOX.height + 0.35, HALF_WIDTH = 1.95;
const middle = new THREE.Vector3(0, (TOP - BOTTOM) / 2, 0);
let W = 1, H = 1, giftX = 0, heroArea, buildArea, inBuilder = false;

function resize() {
  W = innerWidth; H = canvas.clientHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  const tall = W <= H, words = document.querySelector('.words').getBoundingClientRect().height + 84;
  heroArea = tall ? [W * 0.02, words, W * 0.96, H - words - 10] : [W * 0.46, H * 0.12, W * 0.5, H * 0.8];
  const beside = matchMedia('(orientation: landscape) and (max-height: 500px)').matches; // a phone on its side: flowers left, panel right
  buildArea = beside ? [W * 0.02, 58, W * 0.42, H - 58 - 56] : [W * 0.02, 58, W * 0.96, H - $('panel').offsetHeight - 58 - 62];
}
addEventListener('resize', resize);
new ResizeObserver(resize).observe($('panel'));
document.fonts?.ready.then(resize);

function placeCamera() {
  const t = THREE.MathUtils.smoothstep(scrollY / H, 0.05, 0.95);
  const [x, y, w, h] = heroArea.map((a, i) => a + (buildArea[i] - a) * t);
  giftX = x + w / 2;
  const half = Math.tan((camera.fov * Math.PI) / 360); // fit the gift inside x, y, w, h
  const dist = Math.max(((TOP + BOTTOM) / 2 / half) * (H / h), (HALF_WIDTH / half) * (H / w));
  camera.position.set(0, middle.y, dist); camera.lookAt(middle);
  camera.setViewOffset(W, H, W / 2 - (x + w / 2), H / 2 - (y + h / 2), W, H);
  const now = t > 0.8;
  if (now !== inBuilder) { inBuilder = now; if (!now) pick(null); }
}

let last = performance.now(), frames = 0, since = last, slowChecks = 0, simple = false;
function checkSpeed(now) {
  frames++;
  if (now - since < 1000) return;
  const fps = Math.round((frames * 1000) / (now - since));
  frames = 0; since = now;
  slowChecks = fps < SLOW_FPS ? slowChecks + 1 : 0;
  if (slowChecks >= 3 && !simple) { // weaker phone: drop shadows and sharpness
    simple = true; sun.castShadow = false; renderer.setPixelRatio(1); resize();
  }
  $('speed').textContent = `Speed: ${fps} fps${simple ? ' · light mode' : ''}`;
}

function frame(now) {
  requestAnimationFrame(frame);
  const gap = now - last, dt = Math.min(gap / 1000, 0.05);
  last = now;
  if (gap > 500) { frames = 0; since = now; slowChecks = 0; } else checkSpeed(now); // ignore pauses

  if (held) {
    const k = 1 - Math.exp(-14 * dt);
    yaw += (look.yaw + Math.round((yaw - look.yaw) / (2 * Math.PI)) * 2 * Math.PI - yaw) * k; pitch += (0.27 - pitch) * k;
  } else if (!hold) {
    yaw += yawSpeed; yawSpeed *= Math.exp(-4 * dt);
    if (!calm && !picked && now - lastTouch > 4000) { // drift back to the best side, then sway
      const turns = Math.round((yaw - look.yaw) / (2 * Math.PI)) * 2 * Math.PI;
      yaw += (look.yaw + turns + 0.32 * Math.sin(now / 2600) - yaw) * (1 - Math.exp(-1.4 * dt));
    }
  }
  if (!hold?.slide || nextLook) slideX += (slideGoal - slideX) * (1 - Math.exp(-9 * dt));
  if (nextLook && Math.abs(slideGoal - slideX) < 0.5) swapLook();
  spin.position.x = slideX;
  spin.rotation.y = yaw; tilt.rotation.x = pitch;

  for (const b of blooms) {
    const f = kind[b.id];
    b.dir.lerp(b.goal, calm ? 1 : 1 - Math.exp(-12 * dt)).normalize();
    spotOf(b.dir, b.group.position).addScaledVector(b.dir, -(f.sink || 0));
    b.group.quaternion.setFromUnitVectors(UP, b.dir);
    b.rod.scale.y = DOME - (f.sink || 0);
    if (!calm) { // little bounce when a flower lands
      b.speed += ((b === picked ? 1.1 : 1) - b.grow) * 260 * dt;
      b.speed *= Math.exp(-16 * dt);
      b.grow = Math.max(0.01, b.grow + b.speed * dt);
      b.head.scale.setScalar(f.size * b.grow);
    }
  }
  if (scrollY > 2 * H) return; // hidden behind the occasions section
  placeCamera();
  renderer.render(scene, camera);
}

// Turns the card side to the front and keeps it there; waits only if it has far to turn.
function faceFront(on) {
  held = on; yawSpeed = 0; lastTouch = performance.now();
  const away = Math.abs(Math.atan2(Math.sin(yaw - look.yaw), Math.cos(yaw - look.yaw)));
  return new Promise((done) => { setTimeout(done, on && away > 0.5 ? 450 : 0); });
}

extras = setupExtras({ onChange: () => { arrange(); refresh(); } });
const saved = BUILDER_ORDERS ? loadBuild() : null; // back from the order form: the customer's own flowers, not the sample
if (saved) {
  look = LOOKS[saved.look]; yaw = look.yaw; extras.restore(saved.extras);
  for (const b of document.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(b.dataset.look === saved.look));
}
arrange();
makeTray();
card = setupCard({ paper, camera, canvas, faceFront, calm, onChange: refresh });
if (saved) { card.restore(saved.wish); saved.blooms.forEach((b) => addBloom(b.id, b.place)); } else sample();
resize();
requestAnimationFrame(frame);
