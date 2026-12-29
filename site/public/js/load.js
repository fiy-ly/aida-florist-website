// Shared by the shop pages: gets the latest flowers, and makes page parts.
export async function loadCatalogue() {
  const answer = await fetch('/api/catalogue', { cache: 'no-store' });
  if (!answer.ok) throw new Error('No catalogue');
  return answer.json();
}
export function make(tag, props = {}, ...children) { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; }
// Sample photos exist only while testing on this computer. Online there are none, and this gives {}.
export async function loadSamples() { try { const answer = await fetch('/samples.json'); return answer.ok ? await answer.json() : {}; } catch { return {}; } }
export function photo(product, className = 'photo', samples = {}) {
  const sample = samples.products?.[product.id];
  if (product.photo) return make('img', { className, src: `/photos/${product.photo}`, alt: product.alt || product.name, loading: 'lazy' });
  if (sample) return make('img', { className, src: `/samples/${sample.photo}`, alt: sample.alt, loading: 'lazy' });
  return make('div', { className: `${className} missing`, textContent: 'Photo coming soon' });
}

// Who is signed in: { member (null for a guest), rewards }.
export async function loadMember() {
  const answer = await fetch('/api/member', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!answer.ok) throw new Error('No member');
  return answer.json();
}
