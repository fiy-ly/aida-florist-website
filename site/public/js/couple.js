// He stands at Start with the bouquet, then walks the How to order line by himself and gives it to her at Finish.
// By himself he keeps the customer company: he waits at the bottom of the screen until they scroll, and catches up when they are ahead.
// A tap on Start plays the whole walk, and the page follows him.
// There is only one of him: he is at Start, on the line, or at Finish with her.
import { CYCLE, bouquet, el, him } from './people.js';
import { FEET, HIS_PLACE, SCENE_END, makeScene } from './scene.js';
import { layPath } from './walk-path.js';

const TALL = 250; // how tall he is in the drawing
const CADENCE = 1.25, DRIFT = 210; // step cycles a second along a row; pixels a second down the side
const FIRST_LOOK = 1.2; // seconds he stands still before setting off by himself
const LOOK_AT = 0.6; // he stays at 60% of the screen height
const couple = document.querySelector('.couple'), path = document.querySelector('#how .path'), start = path.querySelector('.start');
const steps = [...path.querySelectorAll('ol > li')], calm = matchMedia('(prefers-reduced-motion: reduce)');
const draw = makeScene(couple), he = him(), flowers = bouquet(), figure = el('g', {}, he.back, flowers, he.front), walker = el('svg', { class: 'walker', 'aria-hidden': 'true' }, figure);
let coupleSeen = false, startSeen = false, together = false, sceneTime = 0, walk = null, map = null, running = false, last = 0, stood = 0;

function measure() {
  const box = path.getBoundingClientRect(), end = path.querySelector('.end').getBoundingClientRect(), art = couple.getBoundingClientRect();
  const boxes = steps.map((s) => { const b = s.getBoundingClientRect(); return { left: b.left - box.left, right: b.right - box.left, top: b.top - box.top }; });
  const home = { x: art.left - box.left + art.width * HIS_PLACE, y: art.top - box.top + art.height * FEET };
  const { road, whole } = layPath(boxes, { right: end.right - box.left, top: end.top - box.top }, parseFloat(getComputedStyle(path).getPropertyValue('--bend')), home);
  const line = el('path', { d: road }), roadLength = line.getTotalLength();
  line.setAttribute('d', whole);
  const small = (box.width < 800 ? 126 : 158) / TALL, button = start.getBoundingClientRect();
  return { line, boxes, roadLength, length: line.getTotalLength(), width: box.width, small, big: art.width / 400, rest: button.right - box.left + small * 34 - boxes[0].left };
}

// Puts him at a distance along the line. face: 1 right, -1 left, and between them while he turns round.
function put(at, face, pose) {
  const p = map.line.getPointAtLength(at), grow = Math.max(0, (at - map.roadLength) / (map.length - map.roadLength)), size = map.small + (map.big - map.small) * grow * grow * (3 - 2 * grow);
  const x = Math.min(Math.max(p.x, size * 34), map.width - size * 34), hand = he.pose(pose);
  flowers.setAttribute('transform', `translate(${hand[0].toFixed(1)} ${hand[1].toFixed(1)}) rotate(${(4 * Math.sin((pose.phase ?? 0) * 4 * Math.PI) * (pose.walk ?? 0)).toFixed(1)})`);
  figure.setAttribute('transform', `translate(${x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(size * face).toFixed(3)} ${size.toFixed(3)})`);
  return { x: p.x, y: p.y, size };
}

function follow(y, dt) {
  const goal = path.getBoundingClientRect().top + scrollY + y - innerHeight * LOOK_AT;
  scrollTo({ top: scrollY + (goal - scrollY) * (1 - Math.exp(-3 * dt)), behavior: 'instant' });
}

// The part of the line the customer can see, measured on the page.
function view() { const top = -path.getBoundingClientRect().top; return { top: top + 90, bottom: top + innerHeight - 24 }; }
function catchUp(w, top) { // the customer is ahead: go to where the line comes back on the screen
  while (w.at < map.length - 1 && map.line.getPointAtLength(w.at).y - map.small * TALL * 0.4 < top) w.at += 12;
}

function stepAlong(dt) {
  const w = walk;
  let going = 1;
  if (!w.following) { const seen = view(); catchUp(w, seen.top); if (map.line.getPointAtLength(Math.min(map.length, w.at + 10)).y > seen.bottom) going = 0; }
  const a = map.line.getPointAtLength(w.at), b = map.line.getPointAtLength(Math.min(map.length, w.at + 14)), across = b.x - a.x, down = Math.abs(b.y - a.y);
  const steep = down / (Math.abs(across) + down || 1), glide = (rate) => 1 - Math.exp(-rate * dt);
  w.float += (Math.min(1, Math.max(0, steep * 1.6 - 0.4)) - w.float) * glide(7);
  if (Math.abs(across) > 2) w.way = Math.sign(across);
  w.face += (w.way - w.face) * glide(8);
  const left = map.length - w.at, pace = Math.min(1, w.time / 0.7, 0.12 + left / 70); // sets off and stops gently
  w.go += (going - w.go) * glide(6);
  w.walk += ((left < 25 ? 0 : going) - w.walk) * glide(5);
  const moved = (CYCLE * w.size * CADENCE * (1 - w.float) + DRIFT * w.float) * pace * (going ? w.go : w.go > 0.05 ? w.go * 0.5 : 0) * dt;
  w.time += dt; w.at = Math.min(map.length, w.at + moved); w.phase += (moved * (1 - w.float)) / (CYCLE * w.size);
  const spot = put(w.at, Math.abs(w.face) < 0.12 ? 0.12 * w.way : w.face, { phase: w.phase, walk: w.walk, float: w.float });
  w.size = spot.size;
  map.boxes.forEach((s, i) => { if (Math.hypot(s.left - spot.x, s.top - spot.y) < 24) steps[i].classList.add('passed'); });
  if (w.following) follow(spot.y, dt);
  if (w.at >= map.length - 0.5) arrive();
}

function frame(now) {
  const dt = Math.min(Math.max(0, now - last) / 1000, 0.05), clock = now / 1000; last = now;
  if (!walk && startSeen && !together) { stood += dt; if (stood > FIRST_LOOK) setOff(false); }
  if (walk) stepAlong(dt); else if (startSeen && !together) put(map.rest, 1, { hold: [36, -140 + Math.sin(clock * 1.5)] });
  if (coupleSeen) { if (together) sceneTime = Math.min(SCENE_END, sceneTime + dt); draw(sceneTime, clock, !together); }
  running = !!walk || startSeen || coupleSeen;
  if (running) requestAnimationFrame(frame);
}
function wake() {
  if (calm.matches) { if (!together) put(map.rest, 1, {}); draw(SCENE_END, 0, !together); return; }
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
}

function standAtStart() {
  together = false; stood = 0; map = measure();
  steps.forEach((s) => s.classList.remove('passed'));
  walker.classList.add('resting'); path.append(walker); put(map.rest, 1, {});
}
function meetHer() { together = true; sceneTime = 0; walker.remove(); draw(0, last / 1000, false); }

function arrive() {
  walk.watch.abort(); walk = null;
  document.documentElement.classList.remove('no-snap');
  if (coupleSeen) meetHer(); else standAtStart();
}

// Decides where he is when nobody has tapped, or after the walk.
function settle() {
  if (!walk) {
    if (together && !coupleSeen) standAtStart();
    else if (!together && coupleSeen && !startSeen) meetHer(); // scrolled to Finish without tapping
  }
  wake();
}

function begin() {
  if (calm.matches) { couple.scrollIntoView({ block: 'center' }); return; }
  setOff(true);
}
function setOff(following) { // following: the page moves with him
  walk?.watch.abort(); walk = null; standAtStart(); walker.classList.remove('resting');
  const watch = new AbortController();
  walk = { watch, at: map.rest, size: map.small, phase: 0.1, walk: 0, float: 0, face: 1, way: 1, time: 0, go: 1, following };
  for (const type of ['wheel', 'touchmove', 'keydown']) addEventListener(type, () => { if (walk) walk.following = false; }, { passive: true, signal: watch.signal }); // the customer scrolls: the page is theirs
  if (following) document.documentElement.classList.add('no-snap');
  wake();
}

standAtStart(); draw(0, 0, true);
new IntersectionObserver(([{ isIntersecting }]) => { coupleSeen = isIntersecting; settle(); }, { threshold: 0.45 }).observe(couple);
new IntersectionObserver(([{ isIntersecting }]) => { startSeen = isIntersecting;
  if (startSeen && walk && !walk.following && map.line.getPointAtLength(walk.at).y > view().bottom) { walk.watch.abort(); walk = null; standAtStart(); } // back at the top: he starts again
  settle();
}).observe(start);
start.addEventListener('click', begin);
walker.addEventListener('click', begin);
const refit = new ResizeObserver(() => { // text size, screen turned, or "How do I get the map link?" opened
  const before = map; map = measure();
  if (walk) walk.at *= map.length / before.length; else if (!together) put(map.rest, 1, {});
});
refit.observe(path); refit.observe(start);
