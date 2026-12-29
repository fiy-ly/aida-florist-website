// Hands the customer's flowers from the 3D builder to the order form. Kept only in this browser tab.
import { MAX_STALKS, readBuild } from './shared/builder.js';

const KEY = 'aida-build';
export function countFlowers(blooms) { return blooms.reduce((all, b) => ({ ...all, [b.id]: (all[b.id] ?? 0) + 1 }), {}); }
export function saveBuild(build) { try { sessionStorage.setItem(KEY, JSON.stringify(build)); return true; } catch { return false; } }
export function loadBuild() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY)), places = saved.blooms.map((b) => b.place);
    const good = readBuild({ look: saved.look, flowers: countFlowers(saved.blooms) }) && places.every((p) => Number.isInteger(p) && p >= 0 && p < MAX_STALKS) && new Set(places).size === places.length
      && ['drink', 'cake'].every((name) => Array.isArray(saved.extras[name].choices)) && typeof saved.wish === 'string';
    return good ? saved : null;
  } catch { return null; }
}
export function clearBuild() { try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } }
