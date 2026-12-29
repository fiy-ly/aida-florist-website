// Prices for flowers made in the 3D builder, in sen. A test keeps them the same as the ones shown in the builder (blooms.js, main.js).
// The 3D builder is only for fun for now. True brings back its order button; also change the words in index.html.
export const BUILDER_ORDERS = false;
export const BUILD_ID = 'CUSTOM', MAX_STALKS = 18, WRAP_PRICE = 1500;
export const GIFT_STYLES = { box: 'Cup holder', bouquet: 'Bouquet' };
export const STALKS = {
  'rose-pink': { name: 'Hot pink rose', price: 800 }, 'rose-red': { name: 'Red rose', price: 800 }, 'rose-white': { name: 'White rose', price: 800 },
  'carnation-pink': { name: 'Carnation', price: 500 }, daisy: { name: 'Daisy', price: 400 }, button: { name: 'Green button', price: 400 },
  goldenrod: { name: 'Goldenrod', price: 300 }, caspia: { name: 'Caspia', price: 300 }, 'rose-peach': { name: 'Peach rose', price: 800, soldOut: true },
};

const has = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);

// A build is { look: 'box', flowers: { daisy: 3 } }. Gives a clean copy, or null when it is not one.
export function readBuild(value) {
  if (!has(GIFT_STYLES, value?.look) || typeof value.flowers !== 'object' || value.flowers === null) return null;
  const flowers = Object.entries(value.flowers), count = flowers.reduce((sum, [, n]) => sum + n, 0);
  if (!flowers.length || !flowers.every(([id, n]) => has(STALKS, id) && Number.isInteger(n) && n > 0) || count > MAX_STALKS) return null;
  return { look: value.look, flowers: Object.fromEntries(flowers) };
}

// The build as something that can be ordered, like a ready-made product.
export function buildProduct(build) {
  const flowers = Object.entries(build.flowers).map(([id, n]) => ({ ...STALKS[id], n }));
  const lines = [...flowers.map((f) => ({ label: `${f.name} x ${f.n}`, price: f.price * f.n })), { label: build.look === 'box' ? 'Cup holder box' : 'Bouquet wrap', price: WRAP_PRICE }];
  return { id: BUILD_ID, name: `Make your own: ${GIFT_STYLES[build.look]}`, lines, price: lines.reduce((sum, l) => sum + l.price, 0), available: !flowers.some((f) => f.soldOut) };
}
