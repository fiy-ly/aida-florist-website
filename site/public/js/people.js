// The couple, drawn like an ink sketch. Only the bouquet is in full colour: it is a picture of the site's own 3D flowers.
// Each person faces right, stands on y = 0, and is about 250 tall. pose() moves their joints.
const NS = 'http://www.w3.org/2000/svg';
const INK = '#3d1a25', PAPER = '#fffdfa', SKIN = '#f0cdb4', DUSK = '#7c4a57', BLUSH = '#eebfbd', LINE = 2.6;
const { sin, cos, PI, hypot, atan2, acos, min, max } = Math;

export function el(name, attributes = {}, ...children) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children); return node;
}
const shape = (d, fill = 'none', extra = {}) => el('path', { d, fill, stroke: INK, 'stroke-width': LINE, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra });
const flat = (d, fill) => shape(d, fill, { stroke: 'none' });
const n1 = (v) => v.toFixed(1);

// Where the knee or elbow goes, for two bones of length a and b. side: 1 bends forward, -1 back.
function joint([x1, y1], [x2, y2], a, b, side) {
  const far = min(hypot(x2 - x1, y2 - y1), a + b - 0.01), aim = atan2(y2 - y1, x2 - x1);
  const open = acos(max(-1, min(1, (a * a + far * far - b * b) / (2 * a * far || 1))));
  const mid = [x1 + a * cos(aim - side * open), y1 + a * sin(aim - side * open)];
  return { mid, end: [x1 + far * cos(aim), y1 + far * sin(aim)] };
}
// A tapered limb through three points, with a soft bend.
function limb(p, q, r, wide, middle, thin) {
  const normal = ([ax, ay], [bx, by]) => { const l = hypot(bx - ax, by - ay) || 1; return [-(by - ay) / l, (bx - ax) / l]; };
  const u = normal(p, q), v = normal(q, r), m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], at = ([x, y], [nx, ny], w) => `${n1(x + nx * w)} ${n1(y + ny * w)}`;
  return `M${at(p, u, wide)}Q${at(q, m, middle * 1.15)} ${at(r, v, thin)}L${at(r, v, -thin)}Q${at(q, m, -middle * 1.15)} ${at(p, u, -wide)}A${wide} ${wide} 0 0 1 ${at(p, u, wide)}Z`; // round at the shoulder or hip
}
const place = (node, x, y, turn = 0) => node.setAttribute('transform', `translate(${n1(x)} ${n1(y)}) rotate(${n1(turn)})`);

export function bouquet() { // its own 0,0 is the bow, where a hand holds it
  return el('g', { class: 'bouquet' }, el('image', { href: 'pictures/bouquet.webp', x: -37.7, y: -60.9, width: 74, height: 69.8 }));
}

// ---- one step cycle: heel down, roll over the foot, toe off, swing ----
const STRIDE = 86, ON_GROUND = 0.6, LIFT = 15;
export const CYCLE = STRIDE / ON_GROUND; // how far one full cycle (two steps) carries him
const soft = (t) => t * t * (3 - 2 * t);
function foot(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < ON_GROUND) {
    const heelUp = soft(max(0, (p - 0.36) / (ON_GROUND - 0.36))), heelDown = 1 - min(1, p / 0.09);
    return { x: STRIDE * (0.5 - p / ON_GROUND), y: -heelUp * 12, turn: heelUp * 44 - heelDown * 20 };
  }
  const q = (p - ON_GROUND) / (1 - ON_GROUND), s = soft(q);
  return { x: STRIDE * (s - 0.5), y: -12 * (1 - s) - LIFT * sin(PI * q), turn: 44 * (1 - s) - 20 * s };
}

export function him() {
  const farLeg = flat('', DUSK), nearLeg = flat('', INK), shoe = 'M-8-5C-3-8 3-8 6-4C10-1 17-1 18 5L-8 5C-9 1-9-2-8-5Z';
  const farShoe = shape(shoe, PAPER), nearShoe = shape(shoe, PAPER);
  const farSleeve = shape('', PAPER), farArm = shape('', SKIN), farHand = shape('M-4-3C0-6 5-4 6 0C6 5 1 8-3 6C-6 4-6 0-4-3Z', SKIN);
  const sleeve = shape('', PAPER), arm = shape('', SKIN), hand = shape('M-6-5C-2-8 4-7 6-3C8 1 6 6 1 7C-4 7-8 3-8-1Z', SKIN), fingers = shape('M5-3L0-2M6 1L1 1.5M4 5L0 4.6', 'none', { 'stroke-width': 1.6 });
  const head = el('g', {},
    shape('M-8-1L-9-14C-16-22-15-38-3-41C6-43 12-37 12-31C11-28 12-26 14-24L17-18.5C17-17 14-16.5 13.5-16C14-14 14.5-13 13-12C14-10 13-9 12.500-8C12-4 8-3 3-4L3 4Z', SKIN),
    flat('M-9-9C-19-16-21-34-11-41C-4-48 9-48 15-42C17-40 16-37 12-37C10-33 4-32 1-32C1-28 0-25-2-24C-6-26-8-22-5-18C-4-15-6-11-9-9Z', INK),
    shape('M-4-21C-6-24-2-26-1-22', 'none', { 'stroke-width': 1.8 }),
    shape('M5-24.500Q7.500-27 10-24.500', 'none', { 'stroke-width': 2 }), shape('M4-30Q8-32 11-30', 'none', { 'stroke-width': 2 }),
    shape('M12.500-12.500Q9-9 5.500-12', 'none', { 'stroke-width': 1.8 }));
  const shirt = shape('M-7-83C-14-81-18-76-18-66C-17-46-19-24-19-1C-8 3 9 4 18 0C19-20 17-34 18-50C19-66 15-78 6-83C2-80-3-80-7-83Z', PAPER);
  const details = el('g', {}, shape('M-7-83C-3-78 3-77 7-83M8-80L11-74L4-76', 'none', { 'stroke-width': 2 }), shape('M12-72C15-50 13-26 14 1M-18-20C-12-18-8-19-4-22M-19-10C-13-9-10-10-7-12', 'none', { 'stroke-width': 1.5 }));
  const body = el('g', {}, shirt, details), node = { back: el('g'), front: el('g') };
  node.back.append(farSleeve, farArm, farHand, farLeg, farShoe, nearLeg, nearShoe, body, head); node.front.append(sleeve, arm, hand, fingers);

  // walk: 0 standing to 1 walking. float: 1 when he drifts down beside the line. hand, farHand: where they are.
  function pose({ phase = 0, walk = 0, float = 0, hold = [36, -140], other = null, lean = 0, nod = 0 }) {
    const steps = walk * (1 - float), bob = steps * (2.500 * cos(phase * 4 * PI) - 3) - 1, hip = [lean * -0.2, -120 + bob - 4 * (1 - steps)], tilt = lean + steps * 2.500 - float * 4;
    const chest = [hip[0] + sin((tilt * PI) / 180) * 80, hip[1] - cos((tilt * PI) / 180) * 80];
    const leg = (path, shoeNode, at, still, hang) => {
      const f = foot(phase + at), x = f.x * steps + still * (1 - steps) * (1 - float) + hang[0] * float, y = -5 + f.y * steps + hang[1] * float, turn = f.turn * steps + hang[2] * float;
      const heel = [x + sin((turn * PI) / 180) * 5, y - 5], j = joint(hip, heel, 59, 58, 1);
      path.setAttribute('d', limb([hip[0], hip[1] - 4], j.mid, [j.end[0], j.end[1] + 2], 11.500, 9, 6.500)); place(shoeNode, j.end[0], j.end[1] + 5, turn);
    };
    leg(nearLeg, nearShoe, 0, 5, [8, -9, 32]); leg(farLeg, farShoe, 0.5, -5, [-9, -17, 44]);
    place(body, hip[0], hip[1] + 4, tilt); place(head, chest[0], chest[1] - 3, tilt * 0.4 + nod);
    const armTo = (from, to, a, b, sleevePath, armPath, handNode, turn) => {
      const j = joint(from, to, a, b, -1), cuff = [j.mid[0] + (j.end[0] - j.mid[0]) * 0.18, j.mid[1] + (j.end[1] - j.mid[1]) * 0.18];
      armPath.setAttribute('d', limb(j.mid, [(j.mid[0] + j.end[0]) / 2, (j.mid[1] + j.end[1]) / 2], j.end, 5.500, 5, 3.800));
      sleevePath.setAttribute('d', limb(from, j.mid, cuff, 9, 9, 7.500)); place(handNode, j.end[0], j.end[1], turn(j)); return j;
    };
    const shoulder = [chest[0] - 3, chest[1] + 10], swing = steps * 0.42 * sin(phase * 2 * PI + 0.3);
    const rest = other ?? [shoulder[0] + sin(swing) * 72 + 4, shoulder[1] + cos(swing) * 74];
    const along = (j) => (atan2(j.end[1] - j.mid[1], j.end[0] - j.mid[0]) * 180) / PI;
    armTo([shoulder[0] + 3, shoulder[1]], rest, 41, 38, farSleeve, farArm, farHand, along);
    const up = [hold[0], hold[1] * (1 - float) + (hold[1] - 62) * float - bob * 0.6], j = armTo(shoulder, up, 41, 38, sleeve, arm, hand, along);
    place(fingers, j.end[0], j.end[1], along(j));
    return j.end; // where the bouquet is held
  }
  return { ...node, pose };
}

export function her() {
  const id = 'sprig'; // the small print on her baju kurung
  const print = el('pattern', { id, width: 17, height: 21, patternUnits: 'userSpaceOnUse' }, el('rect', { width: 17, height: 21, fill: BLUSH }),
    ...[[4, 5], [12.5, 15.5]].map(([x, y]) => shape(`M${x} ${y}v4M${x} ${y + 1}l-2.500-2M${x} ${y + 1}l2.500-2M${x} ${y}v-2.500`, 'none', { 'stroke-width': 1.1, stroke: '#a4465c' })));
  const shoes = shape('M-10-5C-8-9-2-9 2-6L15-1V1H-10ZM3-6C5-9 10-8 13-5L22-1V1H6Z', INK);
  const skirt = flat('M-15-64C-19-44-24-22-25-5C-12-1 8-1 20-5C20-24 18-44 15-64Z', INK), folds = shape('M-6-50C-8-34-9-20-9-7M6-50C7-34 8-20 8-7', 'none', { stroke: DUSK, 'stroke-width': 1.600 });
  const tunic = shape('M-9-192C-17-188-19-176-17-160C-14-144-16-124-20-98C-23-80-26-68-28-55C-14-49 8-49 23-55C21-76 17-98 15-124C14-138 18-152 17-166C16-182 12-190 5-192Z', `url(#${id})`);
  const creases = shape('M-14-140C-6-136 2-137 8-140M-18-112C-17-94-19-78-20-66M12-108C14-92 15-76 16-64', 'none', { 'stroke-width': 1.500 });
  const farSleeve = shape('', BLUSH), farHand = shape('M-4-3C0-6 5-4 7-1C8 3 3 6-1 5C-5 4-6 0-4-3Z', SKIN), sleeve = shape('', `url(#${id})`), hand = shape('M-4-4C1-7 7-4 8-1C9 3 4 6-1 5C-5 4-6-1-4-4Z', SKIN);
  const smile = shape('M12.500-13.500Q9.500-9 5-12.500', 'none', { 'stroke-width': 1.800 }), laugh = flat('M13-14C11-7.500 6-8 4.500-13C7-12 10-12.500 13-14Z', '#a3324c');
  const head = el('g', {},
    shape('M3 0C12-1 13-6 13-9C14-11 13-12 13.500-13.500C14.500-14.500 14-16 13.500-17C14-18 17-18.500 16.500-20L13.500-25C14-31 11-36 5-37L-4-20Z', SKIN),
    shape('M5.500-24.500Q8-22 11-24.500', 'none', { 'stroke-width': 2 }), shape('M5-30Q8-32 11-30.500', 'none', { 'stroke-width': 1.700 }), flat('M4-17a3.500 2.500 0 1 0 7 0a3.500 2.500 0 1 0-7 0Z', '#e59a92'), smile, laugh);
  // The tudung: one long cloth, round the face, over the shoulder, its end hanging behind.
  const tail = shape('M-14-196C-24-186-27-168-26-148C-25-134-29-124-27-116C-20-113-14-116-11-120C-9-142-6-164-4-182Z', PAPER);
  const scarfHead = shape('M13-33C10-43-2-47-11-41C-21-34-21-18-15-6C-12 1-4 5 6 4C10 3 12 1 11-1C5-2 2-6 2-12C2-20 5-28 13-33Z', PAPER), pleats = shape('M7-36C-2-37-8-30-9-20C-9-12-6-5 0 0M-15-30C-17-20-14-9-8-1', 'none', { 'stroke-width': 1.500 });
  const drape = shape('M-15-203C-22-194-22-180-19-170C-8-160 8-159 21-168C21-180 17-194 9-203C2-198-8-198-15-203Z', PAPER), drapeFolds = shape('M10-199C4-186-6-178-18-176M13-192C9-181 2-173-6-167M-12-201C-6-194 2-192 8-196', 'none', { 'stroke-width': 1.500 });
  const upper = el('g', {}, tail, drape, drapeFolds), face = el('g', {}, head, scarfHead, pleats), node = { back: el('g'), front: el('g') }, whole = el('g');
  const defs = el('defs', {}, print);
  whole.append(shoes, skirt, folds, farSleeve, farHand, tunic, creases, upper, face); node.back.append(defs, whole); node.front.append(sleeve, hand);

  function pose({ hands = [[16, -126], [20, -128]], nod = 0, rise = 0, lean = 0, joy = 0, wind = 0 }) {
    whole.setAttribute('transform', `translate(0 ${n1(-rise)}) rotate(${n1(lean)})`); node.front.setAttribute('transform', `translate(0 ${n1(-rise)}) rotate(${n1(lean)})`);
    place(face, 0, -196, nod); tail.setAttribute('transform', `rotate(${n1(wind)} -12 -194)`);
    laugh.style.opacity = joy; smile.style.opacity = 1 - joy;
    [[farSleeve, farHand, [2, -180], hands[0]], [sleeve, hand, [-5, -180], hands[1]]].forEach(([path, handNode, from, to]) => {
      const j = joint(from, to, 40, 37, -1), wrist = [j.mid[0] + (j.end[0] - j.mid[0]) * 0.86, j.mid[1] + (j.end[1] - j.mid[1]) * 0.86];
      path.setAttribute('d', limb(from, j.mid, wrist, 8.500, 9.500, 8)); place(handNode, j.end[0], j.end[1], (atan2(j.end[1] - j.mid[1], j.end[0] - j.mid[0]) * 180) / PI);
    });
  }
  return { ...node, pose };
}
