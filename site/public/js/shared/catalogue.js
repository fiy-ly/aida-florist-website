// What the shop sells. Prices are whole numbers in sen: RM79 is 7900.
export const TYPES = { bouquet: 'Bouquet', cup: 'Cup holder' };
export const OCCASIONS = [
  { id: 'birthday', name: 'Birthday & Wishes', text: 'For birthdays, get well soon, congratulations, or just because.', types: ['bouquet', 'cup'] },
  { id: 'wedding', name: 'Wedding & Engagement', text: 'Flowers for the happy couple, with a card in your own words.', types: ['bouquet'] },
  { id: 'convocation', name: 'Convocation', text: 'Something bright to hold in all the photos.', types: ['bouquet'] },
];

const product = (id, occasion, type, name, ringgit) => ({ id, occasion, type, name, price: ringgit * 100, photo: '', alt: '', available: true });
export const START = { // guessed prices, until the shop sends real ones
  whatsapp: '',
  products: [
    product('BB1', 'birthday', 'bouquet', 'Bouquet 1', 79),
    product('BB2', 'birthday', 'bouquet', 'Bouquet 2', 99),
    product('BB3', 'birthday', 'bouquet', 'Bouquet 3', 129),
    product('BC1', 'birthday', 'cup', 'Cup holder 1', 59),
    product('BC2', 'birthday', 'cup', 'Cup holder 2', 69),
    product('BC3', 'birthday', 'cup', 'Cup holder 3', 89),
    product('WB1', 'wedding', 'bouquet', 'Flower box 1', 149),
    product('WB2', 'wedding', 'bouquet', 'Flower box 2', 189),
    product('WB3', 'wedding', 'bouquet', 'Bouquet 1', 229),
    product('CB1', 'convocation', 'bouquet', 'Bouquet 1', 69),
    product('CB2', 'convocation', 'bouquet', 'Bouquet 2', 89),
    product('CB3', 'convocation', 'bouquet', 'Bouquet 3', 109),
  ],
  extras: { drink: { price: 1400, available: true }, cake: { price: 1600, available: true } },
  longCardPrice: 500, areas: [], closedDates: [],
};

const MAX_PRICE = 1_000_000; // RM10,000
const isPrice = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_PRICE;
const isText = (s, max, min = 1) => typeof s === 'string' && s.length <= max && s.trim().length >= min;
const isObject = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const repeated = (list) => list.length !== new Set(list).size;

function checkProduct(p) {
  if (!isObject(p)) return ['A product is not valid.'];
  const name = isText(p.name, 60) ? p.name : 'A product', problems = [];
  const occasion = OCCASIONS.find((o) => o.id === p.occasion);
  if (!/^[A-Z0-9]{2,12}$/.test(p.id)) problems.push(`${name}: the code is not valid.`);
  if (!isText(p.name, 60)) problems.push('Every product needs a name, up to 60 letters.');
  if (!isPrice(p.price)) problems.push(`${name}: the price is not valid.`);
  if (!occasion) problems.push(`${name}: choose an occasion.`);
  else if (!occasion.types.includes(p.type)) problems.push(`${name}: ${occasion.name} does not have that type.`);
  if (!/^([0-9a-f-]{36}\.jpg)?$/.test(p.photo)) problems.push(`${name}: the photo is not valid.`);
  if (!isText(p.alt, 160, 0)) problems.push(`${name}: the photo description is too long.`);
  if (typeof p.available !== 'boolean') problems.push(`${name}: say if it is available.`);
  return problems;
}

// Every problem with a catalogue, in words. Empty when it is fine.
export function checkCatalogue(c) {
  if (!isObject(c) || !isObject(c.extras) || ![c.products, c.areas, c.closedDates].every(Array.isArray)) return ['The catalogue is not complete.'];
  const problems = [];
  if (c.whatsapp !== '' && !/^60\d{8,10}$/.test(c.whatsapp)) problems.push('The WhatsApp number is not a Malaysian number.');
  problems.push(...c.products.flatMap(checkProduct));
  if (c.products.some((p) => p?.id === 'CUSTOM')) problems.push('The code CUSTOM is kept for make-your-own orders.');
  if (repeated(c.products.map((p) => p?.id))) problems.push('Two products have the same code.');
  for (const name of ['drink', 'cake'])
    if (!isPrice(c.extras[name]?.price) || typeof c.extras[name]?.available !== 'boolean') problems.push(`The ${name} price is not valid.`);
  if (!isPrice(c.longCardPrice)) problems.push('The long card price is not valid.');
  for (const a of c.areas) {
    const codes = a?.postcodes;
    if (!isText(a?.name, 60) || !isPrice(a.price) || !Array.isArray(codes) || !codes.length || !codes.every((p) => /^\d{5}$/.test(p)))
      problems.push(`${a?.name || 'A delivery area'}: needs a name, a price and 5-digit postcodes.`);
  }
  if (repeated(c.areas.flatMap((a) => a?.postcodes ?? []))) problems.push('A postcode is in the list twice.');
  if (!c.closedDates.every(isDate)) problems.push('A closed day is not a real date.');
  return problems;
}
