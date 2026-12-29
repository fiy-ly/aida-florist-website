// A hand bouquet in paper wrap with a ribbon. The wrap is only an example: the shop confirms the real one.
import * as THREE from 'three';
import { stemMaterial } from './blooms.js';

const TIE = -0.42, FLOOR = -0.84; // heights of the ribbon and of the stem ends

function sheet({ from, to, narrow, wide, wave, turn, colour }) {
  const nu = 120, nv = 18, p = [], index = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, a = (i / nu) * Math.PI * 2, edge = v ** 3;
    const r = narrow + (wide - narrow) * v ** 0.85 + 0.035 * v * Math.sin(a * 17 + turn) + 0.05 * edge * Math.sin(a * 5 + turn);
    const front = Math.max(0, Math.sin(a)); // lower in front so the flowers show
    const y = from + (to - from) * v + wave * edge * (Math.sin(a * 6 + turn) + 0.6 * Math.sin(a * 11 + turn * 2)) - wave * 2.4 * edge * front;
    p.push(r * Math.cos(a), y, r * Math.sin(a));
    if (i < nu && j < nv) { const n = j * (nu + 1) + i, m = n + nu + 1; index.push(n, m, n + 1, n + 1, m, m + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.85, emissive: colour, emissiveIntensity: 0.32 }));
}

function bow() {
  const g = new THREE.Group(), satin = new THREE.MeshPhysicalMaterial({ color: '#8e2f4a', roughness: 0.35, sheen: 0.6, side: THREE.DoubleSide });
  const add = (geometry, x, y, z, turn = 0) => { const m = new THREE.Mesh(geometry, satin); m.position.set(x, y, z); m.rotation.z = turn; g.add(m); };
  add(new THREE.CylinderGeometry(0.185, 0.185, 0.1, 32, 1, true), 0, TIE, 0);
  const loop = new THREE.TorusGeometry(0.11, 0.032, 10, 28).scale(1.35, 0.72, 1.3);
  add(loop, -0.15, TIE + 0.03, 0.22, -0.3); add(loop, 0.15, TIE + 0.03, 0.22, 0.3);
  add(new THREE.SphereGeometry(0.052, 14, 10), 0, TIE, 0.23);
  const tail = new THREE.BoxGeometry(0.065, 0.36, 0.008);
  add(tail, -0.09, TIE - 0.2, 0.23, -0.3); add(tail, 0.09, TIE - 0.2, 0.23, 0.3);
  return g;
}

export function wrap() {
  const g = new THREE.Group();
  g.add(sheet({ from: TIE, to: 1.2, narrow: 0.15, wide: 1.2, wave: 0.07, turn: 0.4, colour: '#e3aab0' }));
  g.add(sheet({ from: TIE, to: 0.98, narrow: 0.17, wide: 1.2, wave: 0.08, turn: 2.1, colour: '#fbf1e4' }));
  g.add(sheet({ from: TIE, to: TIE - 0.24, narrow: 0.17, wide: 0.34, wave: 0.02, turn: 1, colour: '#fbf1e4' }));
  const stem = new THREE.CylinderGeometry(0.022, 0.022, TIE - FLOOR, 7);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(stem, stemMaterial), a = i * 2.4, r = 0.04 + 0.012 * i;
    m.position.set(Math.cos(a) * r, (TIE + FLOOR) / 2, Math.sin(a) * r); g.add(m);
  }
  g.add(bow());
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}
