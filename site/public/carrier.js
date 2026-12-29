// The shop's kraft drink carrier: drink on the left, flowers on the right, card clipped in front.
import * as THREE from 'three';
import { leafGeometry, leafMaterial } from './blooms.js';
import { makePaper } from './card.js';

export const BOX = { width: 2.7, depth: 1.35, height: 0.84 };
const WALL = 0.045;

function kraft() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#bd9468'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) { // paper fibres
    x.strokeStyle = Math.random() > 0.5 ? 'rgba(255,236,206,.1)' : 'rgba(84,52,24,.08)';
    const a = Math.random() * 512, b = Math.random() * 512, t = (Math.random() - 0.5) * 0.8;
    x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * 11, b + Math.sin(t) * 11); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function wishCard(paper) {
  const g = new THREE.Group();
  g.add(paper.mesh);
  const pts = [[0.05, -0.12], [0.05, 0.13], [-0.05, 0.13], [-0.05, -0.16], [0.02, -0.16], [0.02, 0.07]].map(([a, b]) => new THREE.Vector3(a, b + 0.3, 0.02));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3), 50, 0.011, 8), new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.3 })));
  return g;
}

function icedLatte() {
  const g = new THREE.Group();
  const drink = new THREE.CylinderGeometry(0.43, 0.32, 1.25, 40, 12), p = drink.attributes.position, col = [];
  const milk = new THREE.Color('#efdcc2'), coffee = new THREE.Color('#5d3216'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 1.25 + 0.5 + 0.06 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 7);
    c.lerpColors(milk, coffee, THREE.MathUtils.smoothstep(t, 0.4, 0.98)); col.push(c.r, c.g, c.b);
  }
  drink.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.add(new THREE.Mesh(drink, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 })));
  const clear = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, roughness: 0.06, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.335, 1.55, 40, 1, true), clear); shell.position.y = 0.12;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.47, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), clear); lid.position.y = 0.9;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.022, 10, 48).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: 0.6, roughness: 0.1 })); rim.position.y = 0.9;
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 12), new THREE.MeshStandardMaterial({ color: '#f7f4ec', roughness: 0.4 })); straw.position.set(0.06, 1.05, 0); straw.rotation.z = -0.12;
  g.add(shell, lid, rim, straw);
  for (let i = 0; i < 5; i++) {
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshPhysicalMaterial({ color: '#fff3e2', transparent: true, opacity: 0.45, roughness: 0.1 }));
    ice.position.set(Math.cos(i * 1.3) * 0.22, 0.66, Math.sin(i * 1.3) * 0.22); ice.rotation.set(i, i * 2, i * 3); g.add(ice);
  }
  return g;
}

// A slice of cake on a small board. Its bottom is at 0.
function cakeSlice() {
  const g = new THREE.Group(), wedge = new THREE.Shape();
  wedge.moveTo(0, 0.52); wedge.lineTo(-0.36, -0.36); wedge.quadraticCurveTo(0, -0.5, 0.36, -0.36); wedge.closePath();
  const layer = (y, h, colour, grow = 0) => {
    const geometry = new THREE.ExtrudeGeometry(wedge, { depth: h, bevelEnabled: true, bevelSize: 0.012 + grow, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 16 });
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8 })); // point faces the front
    m.rotation.x = Math.PI / 2; m.position.y = y + h; g.add(m);
  };
  const board = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.025, 48), new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.6 }));
  board.position.y = 0.0125; g.add(board);
  [0.04, 0.23, 0.42].forEach((y) => { layer(y, 0.13, '#d9a25f'); layer(y + 0.14, 0.04, '#fff4e4', 0.008); });
  layer(0.6, 0.05, '#fff4e4', 0.016);
  const cream = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 12).scale(1, 0.55, 1), new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 }));
  cream.position.set(0, 0.7, -0.14); g.add(cream);
  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16).scale(1, 1.2, 1), new THREE.MeshPhysicalMaterial({ color: '#c9152b', roughness: 0.3, clearcoat: 0.6 }));
  berry.position.set(0, 0.83, -0.14); g.add(berry);
  return g;
}

export function carrier() {
  const { width: W, depth: D, height: H } = BOX, g = new THREE.Group(), map = kraft();
  const paper = new THREE.MeshStandardMaterial({ map, roughness: 0.92, bumpMap: map, bumpScale: 0.4 });
  const wall = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paper); m.position.set(x, y, z); g.add(m); };
  wall(W, H, WALL, 0, -H / 2, D / 2); wall(W, H, WALL, 0, -H / 2, -D / 2);
  wall(WALL, H, D, -W / 2, -H / 2, 0); wall(WALL, H, D, W / 2, -H / 2, 0);
  wall(W, WALL, D, 0, -H + WALL / 2, 0);

  // Handle board between the two sides: wide at the box, curving in to a rounded grip with a slot.
  const a = D / 2 - WALL / 2, top = 1.72, grip = 0.42, s = new THREE.Shape();
  s.moveTo(-a, -H); s.lineTo(-a, 0.02); s.bezierCurveTo(-a, 0.35, -grip, 0.25, -grip, 0.7); s.lineTo(-grip, top - 0.16);
  s.quadraticCurveTo(-grip, top, -grip + 0.16, top); s.lineTo(grip - 0.16, top); s.quadraticCurveTo(grip, top, grip, top - 0.16);
  s.lineTo(grip, 0.7); s.bezierCurveTo(grip, 0.25, a, 0.35, a, 0.02); s.lineTo(a, -H);
  const slot = new THREE.Path(), y0 = top - 0.32, hw = 0.24, hr = 0.075;
  slot.moveTo(-hw + hr, y0 - hr); slot.lineTo(hw - hr, y0 - hr); slot.absarc(hw - hr, y0, hr, -Math.PI / 2, Math.PI / 2, false);
  slot.lineTo(-hw + hr, y0 + hr); slot.absarc(-hw + hr, y0, hr, Math.PI / 2, Math.PI * 1.5, false);
  s.holes.push(slot);
  const board = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 20 }), paper);
  board.rotation.y = Math.PI / 2; board.position.x = -0.03;
  g.add(board);

  const wish = makePaper(), card = wishCard(wish), drink = icedLatte(), cake = cakeSlice();
  for (const part of [g, card, drink, cake]) part.traverse((m) => { if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = true; } });
  return { group: g, paper: wish, card, drink, cake }; // main.js puts the last three in place
}

// Leaves tucked in around the flower side.
export function greenery(centre) {
  const spots = [ // angle around, angle from upright, size
    [0.3, 1.55, 1.0], [0.8, 1.75, 1.05], [1.35, 1.5, 0.95], [1.75, 1.3, 0.8], [1.1, 1.15, 0.95], [0.1, 1.2, 1.0], [-0.4, 1.5, 1.05],
    [-0.9, 1.35, 1.0], [-1.4, 1.5, 0.95], [-1.75, 1.2, 0.85], [0.55, 0.85, 1.0], [1.5, 0.7, 0.95], [-0.6, 0.85, 1.1], [-1.4, 0.7, 1.05], [0.2, 0.45, 1.0]];
  const m = new THREE.InstancedMesh(leafGeometry, leafMaterial, spots.length), o = new THREE.Object3D();
  spots.forEach(([around, tilt, size], i) => {
    // `around` is measured from the right-hand end toward the front
    o.rotation.set(tilt - 0.35, Math.PI / 2 - around, 0, 'YXZ');
    o.position.set(centre.x + Math.cos(around) * 0.3, 0.02, centre.z + Math.sin(around) * 0.3);
    o.scale.setScalar(size); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = m.receiveShadow = true;
  return m;
}
