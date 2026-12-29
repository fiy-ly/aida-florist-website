// Flower shapes, modelled petal by petal after the shop's own photos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GOLDEN = 2.39996;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function randomFrom(seed) { // repeatable, so every visit shows the same flower
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// One petal as a curved sheet. It grows from the origin along a centre line that starts at angle
// `lean` from vertical, ends at `leanTip`, then rolls back by `curl`. `cup` is its sideways curve.
function petal(o) {
  const { L, W, nu = 8, nv = 10, base = 0, lean = 0, leanTip = 0, curl = 0, cup = 1, side = 0, ruffle = 0,
    freq = 6, jag = 0, round = 0.28, tip = 0, seed = 0, narrow = 0.35, shade } = o;
  const STEPS = 40, line = [];
  let r = 0, h = 0;
  for (let k = 0; k <= STEPS; k++) {
    const v = k / STEPS, a = mix(lean, leanTip, v) + curl * smooth(0.6, 1, v) ** 1.3;
    line.push([r + base * (1 - Math.exp(-6 * v)), h, a]);
    r += (Math.sin(a) * L) / STEPS; h += (Math.cos(a) * L) / STEPS;
  }
  const at = (v) => {
    const f = Math.min(STEPS - 1e-4, Math.max(0, v * STEPS)), k = Math.floor(f), t = f - k;
    return line[k].map((x, n) => mix(x, line[k + 1][n], t));
  };
  const pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u = (i / nu) * 2 - 1, au = Math.abs(u);
    const edge = 1 - round * au ** 2.6 + tip * Math.exp(-((u / 0.2) ** 2)) + jag * (i % 2 ? 1 : -1) * v;
    const [pr, ph, a] = at((v * edge) / (1 + tip + jag));
    const s = u * W * mix(narrow, 1, smooth(0, 0.6, v));
    let out = -cup * (1 - Math.cos(s / cup)); // cupping: sides lift toward the flower's heart
    out += side * smooth(0.5, 1, au) * smooth(0.35, 1, v);
    out += ruffle * v * v * (Math.sin(u * freq + seed) + 0.5 * Math.sin(u * freq * 2.1 + seed * 3));
    pos.push(cup * Math.sin(s / cup), ph - Math.sin(a) * out, pr + Math.cos(a) * out);
    uv.push(i / nu, v);
    col.push(...shade(v, u));
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i;
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const shadeOf = (x, warm = 0.6) => [x ** warm, x ** 1.15, x]; // shadows between petals stay colourful

function rose() {
  const rnd = randomFrom(41), parts = [], n = 50;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), seed = rnd() * 9, tone = mix(0.9, 1, rnd());
    const g = petal({
      L: 0.6 + 0.3 * t + rnd() * 0.05, W: 0.17 + 0.38 * t ** 0.75, nu: 12, nv: 14,
      base: 0.02 + 0.2 * t ** 1.2, cup: 0.12 + 0.42 * t, lean: 0.1 + 1.25 * t, leanTip: -0.32 + 0.72 * t ** 1.5,
      curl: 0.15 + 1.2 * t, side: 0.015 + 0.09 * t, ruffle: 0.004 + 0.024 * t, freq: 3 + rnd() * 2,
      round: 0.3, tip: 0.07 * t, seed,
      shade: (v, u) => shadeOf(tone * mix(0.16, 1, smooth(0.15, 0.95, v)) * mix(0.66, 1, smooth(0, 0.5, t)) * (1 - 0.1 * (1 - Math.abs(u)) * (1 - v))),
    });
    g.rotateX((rnd() - 0.5) * 0.12 * t).rotateY(i * GOLDEN + (rnd() - 0.5) * 0.35);
    g.translate(0, -0.1 * t, 0); // outer petals sit lower, so the side view is layered
    parts.push(g);
  }
  return mergeGeometries(parts).translate(0, -0.12, 0);
}

function carnation() {
  const rnd = randomFrom(77), parts = [], n = 54;
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt(i / (n - 1)), tone = mix(0.86, 1, rnd());
    const g = petal({
      L: 0.62 + rnd() * 0.1, W: 0.24 + 0.08 * rnd(), nu: 14, nv: 7, base: 0.02 + 0.1 * t, cup: 0.4,
      lean: 0.05 + 0.75 * t, leanTip: 0.05 + 1.35 * t, curl: 0.35, ruffle: 0.05, freq: 6 + rnd() * 3,
      jag: 0.035, round: 0.12, seed: rnd() * 9, narrow: 0.12,
      shade: (v) => shadeOf(tone * mix(0.22, 1, smooth(0.35, 1, v)) * mix(0.8, 1, t)),
    });
    g.rotateY(i * GOLDEN + rnd() * 0.4);
    parts.push(g);
  }
  return mergeGeometries(parts).translate(0, -0.2, 0);
}

function paint(g, rgb) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const lin = (hex) => new THREE.Color(hex).toArray();
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

function bead(radius, rgb, x, y, z) {
  const g = new THREE.IcosahedronGeometry(radius, 0);
  const smoothBead = new THREE.BufferGeometry().copy(g);
  smoothBead.setAttribute('normal', g.attributes.position.clone()); // round shading on few triangles
  smoothBead.attributes.normal.needsUpdate = true;
  const nm = smoothBead.attributes.normal;
  for (let i = 0; i < nm.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(nm, i).normalize(); nm.setXYZ(i, v.x, v.y, v.z); }
  return paint(smoothBead, rgb).translate(x, y, z);
}

function daisy() {
  const rnd = randomFrom(23), petals = [], heart = [];
  const white = lin('#fffdf6'), base = lin('#c9d79a');
  for (let i = 0; i < 38; i++) {
    const layer = i < 21 ? 0 : 1, k = layer ? (i - 21) / 17 : i / 21, tone = mix(0.86, 1, rnd());
    const g = petal({
      L: (layer ? 0.6 : 0.74) * mix(0.92, 1.05, rnd()), W: 0.105, nu: 4, nv: 7, base: 0.12, cup: 0.12,
      lean: layer ? 0.95 : 1.3, leanTip: (layer ? 1.15 : 1.5) + rnd() * 0.18, curl: 0.12 + rnd() * 0.25,
      round: 0.34, narrow: 0.55, seed: i,
      shade: (v) => blend(base, white, smooth(0.05, 0.45, v)).map((x) => x * tone * mix(0.72, 1, smooth(0.1, 0.7, v))),
    });
    g.rotateY(k * Math.PI * 2 + (rnd() - 0.5) * 0.16).translate(0, layer * 0.05, 0);
    petals.push(g);
  }
  const lime = lin('#8fb51e'), yellow = lin('#dcd23a');
  for (let i = 0; i < 90; i++) {
    const t = (i + 0.5) / 90, a = Math.acos(1 - t * 0.95), y = Math.cos(a), r = Math.sin(a) * 0.24;
    heart.push(bead(0.034, blend(lime, yellow, smooth(0.45, 1, t)).map((x) => x * mix(0.75, 1, rnd())), Math.cos(i * GOLDEN) * r, 0.02 + y * 0.16, Math.sin(i * GOLDEN) * r));
  }
  return mergeGeometries([mergeGeometries(petals).toNonIndexed(), ...heart]);
}

function button() {
  const rnd = randomFrom(9), parts = [], n = 170, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const deep = lin('#4c7a14'), light = lin('#b9d948');
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = 1 - t * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y));
    const d = new THREE.Vector3(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
    const g = petal({
      L: mix(0.24, 0.42, t), W: 0.075, nu: 2, nv: 4, cup: 0.08, lean: 0.35, leanTip: -0.1, curl: mix(-0.7, 0.5, t), narrow: 0.6,
      shade: (v) => blend(deep, light, smooth(0.2, 1, v)).map((x) => x * mix(0.8, 1, rnd())),
    });
    g.rotateY(rnd() * 6.3).applyQuaternion(q.setFromUnitVectors(up, d)).translate(d.x * 0.42, d.y * 0.36, d.z * 0.42);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function twig(a, b, r, rgb) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.6, r, d.length(), 4, 1, true);
  g.translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return paint(g.translate(a.x, a.y, a.z).toNonIndexed(), rgb);
}

// Feathery filler: a stem with arching side branches covered in tiny buds.
function spray({ seed, branches, buds, budSize, height, reach, stem, colours, droop }) {
  const rnd = randomFrom(seed), parts = [], stemRgb = lin(stem), pal = colours.map(lin);
  const top = new THREE.Vector3(0, height, 0);
  parts.push(twig(new THREE.Vector3(0, -0.5, 0), top, 0.018, stemRgb));
  for (let b = 0; b < branches; b++) {
    const t = b / branches, a = b * GOLDEN, len = reach * mix(1, 0.28, t) * mix(0.8, 1.15, rnd());
    let from = new THREE.Vector3(0, mix(0.1, height, t), 0);
    const start = from.clone();
    for (let k = 1; k <= buds; k++) {
      const s = k / buds;
      const p = new THREE.Vector3(Math.cos(a) * len * s * 0.62, start.y + len * (s * 0.95 - droop * s * s), Math.sin(a) * len * s * 0.62);
      if (k % 4 === 0 || k === buds) { parts.push(twig(from, p, 0.007, stemRgb)); from = p.clone(); }
      const j = budSize * 1.7, rgb = blend(pal[0], pal[1], rnd()).map((x) => x * mix(0.7, 1, rnd()));
      if (s > 0.2) for (let m = 0; m < 2; m++)
        parts.push(bead(budSize * mix(0.65, 1.15, rnd()), rgb, p.x + (rnd() - 0.5) * j, p.y + (rnd() - 0.2) * j, p.z + (rnd() - 0.5) * j));
    }
  }
  return mergeGeometries(parts);
}

// ---- surfaces ----
function veins() { // fine lines running up a petal, used as a height map
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), rnd = randomFrom(5);
  x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 150; i++) {
    const u = rnd() * 256;
    x.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.16)';
    x.lineWidth = 0.6 + rnd() * 1.8;
    x.beginPath(); x.moveTo(128 + (u - 128) * 0.45, 256);
    x.quadraticCurveTo(128 + (u - 128) * 0.8, 130, u + (rnd() - 0.5) * 24, 0); x.stroke();
  }
  return new THREE.CanvasTexture(c);
}
const veinMap = veins();

// Light passing through thin petals: glow when the sun is behind them.
export function glowThrough(material, amount) {
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        float behind = max(0.0, dot(-normal, directionalLights[0].direction));
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * behind * ${amount.toFixed(2)};
      #endif
      #include <opaque_fragment>`);
  };
  return material;
}

const petalSurface = (hex, extra) => glowThrough(new THREE.MeshPhysicalMaterial({
  color: hex, vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, bumpMap: veinMap, bumpScale: 0.6,
  sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(hex), ...extra }), 0.13);
const plainSurface = (extra) => glowThrough(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, ...extra }), 0.12);

const shapes = {
  rose: rose(), carnation: carnation(), daisy: daisy(), button: button(),
  goldenrod: spray({ seed: 13, branches: 26, buds: 15, budSize: 0.021, height: 1.35, reach: 0.8, stem: '#7f9440', colours: ['#a9b22a', '#e0d44a'], droop: 0.3 }),
  caspia: spray({ seed: 31, branches: 24, buds: 11, budSize: 0.019, height: 1.15, reach: 0.9, stem: '#74876a', colours: ['#b9a3d6', '#f3edf8'], droop: 0.12 }),
};

// size = how big it is next to the others; sink = how deep fillers sit in the bouquet. Prices are guesses.
export const FLOWERS = [
  { id: 'rose-pink', name: 'Hot pink rose', shape: 'rose', hex: '#f0176a', size: 0.68, price: 8 },
  { id: 'rose-red', name: 'Red rose', shape: 'rose', hex: '#c80a1e', size: 0.68, price: 8 },
  { id: 'rose-white', name: 'White rose', shape: 'rose', hex: '#fff4e2', size: 0.68, price: 8 },
  { id: 'carnation-pink', name: 'Carnation', shape: 'carnation', hex: '#ff6fa3', size: 0.5, price: 5 },
  { id: 'daisy', name: 'Daisy', shape: 'daisy', size: 0.4, price: 4 },
  { id: 'button', name: 'Green button', shape: 'button', size: 0.36, price: 4 },
  { id: 'goldenrod', name: 'Goldenrod', shape: 'goldenrod', size: 0.9, price: 3, filler: true, sink: 0.5 },
  { id: 'caspia', name: 'Caspia', shape: 'caspia', size: 0.9, price: 3, filler: true, sink: 0.5 },
  { id: 'rose-peach', name: 'Peach rose', shape: 'rose', hex: '#ffa67c', size: 0.6, price: 8, soldOut: true },
].map((f) => {
  const soft = f.id === 'rose-white' ? { emissive: new THREE.Color('#e0b79c'), emissiveIntensity: 0.16 } : {}; // white petals pass more light
  const make = (extra) => (f.hex ? petalSurface(f.hex, { ...soft, ...extra }) : plainSurface(extra));
  const glow = { emissive: new THREE.Color(f.hex || '#8a8a6a'), emissiveIntensity: 0.18 };
  return { ...f, geometry: shapes[f.shape], normal: make(), picked: make(glow), preview: make({ transparent: true, opacity: 0.5 }) };
});

// ---- greenery ----
function leaf() {
  const deep = lin('#1f5a26'), light = lin('#5d9a3c');
  const g = petal({
    L: 1, W: 0.3, nu: 8, nv: 14, cup: 0.5, lean: 0.1, leanTip: 0.75, curl: 0.3, round: 0, narrow: 1, ruffle: 0.012, freq: 5,
    shade: (v, u) => blend(deep, light, 0.25 + 0.45 * Math.abs(Math.sin(v * 30 - Math.abs(u) * 5)) ** 6 + (Math.abs(u) < 0.13 ? 0.45 : 0)),
  });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // pinch the sheet into a pointed oval
    const v = Math.floor(i / 9) / 14;
    p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, v * 0.97 + 0.03) ** 0.8) ** 0.75);
  }
  g.computeVertexNormals();
  return g;
}
export const leafGeometry = leaf();
export const leafMaterial = glowThrough(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.42 }), 0.12);
export const stemMaterial = new THREE.MeshStandardMaterial({ color: '#4d7a35', roughness: 0.7 });

// Green calyx that holds a bloom on its stem.
export const calyxGeometry = (() => {
  const parts = [new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.8, 1).translate(0, -0.16, 0)];
  const green = lin('#4f8435');
  parts[0] = paint(parts[0], green);
  for (let i = 0; i < 5; i++) parts.push(petal({ L: 0.42, W: 0.09, nu: 4, nv: 6, base: 0.12, lean: 1.1, leanTip: 0.6, curl: 1.1, cup: 0.15, round: 0.5, shade: () => green }).rotateY((i / 5) * Math.PI * 2).translate(0, -0.18, 0));
  return mergeGeometries(parts);
})();
