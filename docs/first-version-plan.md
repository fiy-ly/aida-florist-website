# Aida Florist Website, First Version: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers buy ready-made flowers with drink, cake, wish card and delivery details, and send one complete order to the shop's WhatsApp; the shop manages stock, prices and photos from a phone.

**Architecture:** Plain HTML/CSS/JS pages served by one Cloudflare Worker, which also answers a small JSON API. The catalogue is one JSON document in D1 (changes show at once); photos are in KV. Order rules are pure functions in `public/js/shared/`, used by the pages and the Worker. Orders are never sent to or stored on the server.

**Tech Stack:** JavaScript ES modules, Node 26 `node --test`, Wrangler (only dependency), Cloudflare Workers + D1 + KV. No framework or build step.

**Spec:** `docs/website-design.md`

## Global Constraints

- New code goes in `site/`. `3d-test/` stays as reference; its look (colours, Jost/WindSong, occasions section) is carried over.
- The 3D builder is not in this version and nothing links to it.
- Occasions, exactly: `Birthday & Wishes` (bouquet, cup holder), `Wedding & Engagement`, `Convocation`.
- Drink and cake: optional, ZUS only, exactly 3 choices each when on; customer gets 1 and pays for 1.
- Wish card: 50 words free, longer costs extra.
- Order ID: `AF` + YYMMDD (Malaysia date) + `-` + 4 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`.
- Prices are integers in sen. Shown as `RM79` or `RM79.50`.
- Every price is shown before sending. Unknown delivery area shows `we will confirm on WhatsApp`.
- Customer details leave the browser only inside the WhatsApp link and in `POST /api/orders`, which emails them to the shop. None is saved or logged.
- The order page posts to `/api/orders` on Send order, waits at most 3 seconds, and opens WhatsApp whatever the answer.
- No `mock-*.jpg` file and no invented review may enter `site/`.
- All dates use `Asia/Kuala_Lumpur`.
- Works at 375 px and 1280 px wide, by keyboard, and with reduced motion. Input text is 16 px or larger.

## Review Focus

1. Item sells out while the customer fills the form: sending is stopped with a clear message, form kept. (Task 5)
2. Customer returns from WhatsApp without sending: details are still there and the same order ID is used. (Task 5)
3. Wish with emoji, line breaks, `&` or `#`: arrives in WhatsApp exactly as typed. (Task 2)
4. Order just after midnight in Malaysia, when UTC is still yesterday: today is allowed, yesterday is not. (Task 2)
5. Admin uploads a 12 MB iPhone photo: it is shrunk in the browser before upload. (Task 7)

## Files

| File in `site/` | Responsibility |
|---|---|
| `public/js/shared/catalogue.js` | Catalogue shape, validation, starting data |
| `public/js/shared/order.js` | Totals, checks, order ID, WhatsApp message |
| `worker/index.js` | Routes requests |
| `worker/store.js` | Reads and writes D1 and KV |
| `worker/auth.js` | Admin password, session cookie, lockout |
| `public/index.html`, `js/home.js` | Home, occasions, reviews, social |
| `public/shop.html`, `js/shop.js` | Ready-made page for one occasion |
| `public/order.html`, `js/order-page.js` | Order details, price list, send |
| `public/admin.html`, `js/admin.js` | Shop's private page |
| `test/*.test.js` | Tests for shared and Worker code |

---

### Task 1: Project and catalogue

**Files:** Create `site/package.json`, `site/wrangler.jsonc`, `site/.gitignore`, `site/public/js/shared/catalogue.js`, `site/test/catalogue.test.js`

**Interfaces:** Produces
- `OCCASIONS: {id, name, text, types}[]`, ids `birthday`, `wedding`, `convocation`; types from `bouquet`, `cup`
- `START: Catalogue`
- `checkCatalogue(value: unknown): string[]` (problems, empty when valid)
- `Catalogue = { whatsapp: string, products: {id, occasion, type, name, price, photo, alt, available}[], extras: { drink: {price, available}, cake: {price, available} }, longCardPrice, areas: {name, postcodes: string[], price}[], closedDates: string[] }`

- [ ] **Step 1:** `git init` in the project root. Ignore `node_modules/`, `.wrangler/`, `.dev.vars`, `3d-test/photos/mock-*`.
- [ ] **Step 2: Write the failing tests**

```js
test('the starting catalogue is valid', () => assert.deepEqual(checkCatalogue(START), []));
test('rejects a price that is negative, fractional or text', () => {
  for (const price of [-1, 1.5, '79']) assert.equal(checkCatalogue(withProduct({ price })).length, 1);
});
test('rejects an unknown occasion or a type that occasion does not sell', () => {
  assert.equal(checkCatalogue(withProduct({ occasion: 'x' })).length, 1);
  assert.equal(checkCatalogue(withProduct({ occasion: 'wedding', type: 'cup' })).length, 1);
});
test('rejects duplicate product ids and a postcode in two areas', () => { /* one problem each */ });
test('whatsapp must be empty or 60 followed by 8 to 10 digits', () => {
  assert.deepEqual(checkCatalogue({ ...START, whatsapp: '60123456789' }), []);
  assert.equal(checkCatalogue({ ...START, whatsapp: '0123456789' }).length, 1);
});
```

- [ ] **Step 3:** Run `npm test` in `site/`. Expected: FAIL, module not found.
- [ ] **Step 4:** Implement `catalogue.js`. `START` uses the names and guessed prices in `3d-test/products.js` (times 100), drink 1400, cake 1600, long card 500, no areas, empty photos, empty `whatsapp`.
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Commit `feat: add project and catalogue rules`.

### Task 2: Order rules and WhatsApp message

**Files:** Create `site/public/js/shared/order.js`, `site/test/order.test.js`

**Interfaces:** Consumes `Catalogue`. Produces
- `Order = { id, productId, drink: string[]|null, cake: string[]|null, wish, sender: {name, phone}, receiver: {name, phone}, address, postcode, mapLink, findNote, date, time }`
- `makeOrderId(now?: Date): string`
- `countWords(text): number`
- `priceLines(catalogue, order): { lines: {label, price: number|null}[], total: number, deliveryKnown: boolean }`
- `checkOrder(catalogue, order, now?: Date): {field, message}[]`
- `orderMessage(catalogue, order): string`, `whatsappLink(catalogue, order): string`
- `money(sen): string`

- [ ] **Step 1: Write the failing tests**

```js
test('50 words are free and 51 add the long card price', ...);
test('a drink adds its price once, not three times', ...);
test('an unknown postcode gives a null delivery price and leaves it out of the total', ...);
test('money', () => { assert.equal(money(7900), 'RM79'); assert.equal(money(7950), 'RM79.50'); });
test('order id uses the Malaysia date', () =>
  assert.match(makeOrderId(new Date('2026-12-28T16:30:00Z')), /^AF261229-[A-HJKMNP-Z2-9]{4}$/));
test('just after midnight in Malaysia, today passes and yesterday fails', ...); // same instant, 2026-12-29 and 2026-12-28
test('rejects closed dates, sold-out products and extras that are off', ...);
test('needs exactly 3 non-empty choices when drink or cake is on', ...);
test('accepts 0123456789, 011-1234 5678 and +60123456789; rejects 12345', ...);
test('accepts maps.app.goo.gl, google.com/maps and waze.com links; rejects other sites', ...);
test('needs sender, receiver, address, 5-digit postcode, map link, date and time; findNote may be empty', ...);
test('the wish survives the link exactly', () => {
  const wish = 'Happy birthday 🎂\nMama & Ayah #1 100%';
  const text = new URL(whatsappLink(catalogue, { ...order, wish })).searchParams.get('text');
  assert.ok(text.includes(wish));
});
test('the message holds every field of the order', ...); // each Order value, product name, every price line
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Message order: order ID, item, drink and cake with numbered choices, wish card, sender, receiver, address, postcode, map link, how to find it, date and time, price lines, total. An unknown delivery price reads `Delivery: we will confirm on WhatsApp`. Links go to `https://wa.me/<number>?text=`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Commit `feat: add order rules and WhatsApp message`.

### Task 3: Worker, storage and admin sign-in

**Files:** Create `site/worker/index.js`, `store.js`, `auth.js`, `site/schema.sql`, `site/test/worker.test.js`

**Interfaces:** Consumes `checkCatalogue`, `START`. Produces
- `GET /api/catalogue` → `Catalogue` + `version`, `cache-control: no-store`
- `POST /api/admin/login` `{password}` → 204 and cookie, or 401, or 429; `POST /api/admin/logout` → 204
- `PUT /api/admin/catalogue` `{catalogue, version}` → `{version}`, 400 with problems, or 409 when someone else saved first
- `POST /api/admin/photos` (JPEG body, at most 2 MB) → `{name}`; `GET /photos/:name` cached for a year
- `createApp({ store, password, secret, now }) → { fetch(request) }`, so tests use an in-memory store

- [ ] **Step 1: Write the failing tests**

```js
test('a new site returns the starting catalogue', ...);
test('every admin address except login returns 401 without a valid cookie', ...);
test('a changed or expired cookie is refused', ...);
test('10 wrong passwords from one address lock it for 15 minutes', ...);
test('an invalid catalogue is refused and the old one stays', ...);
test('saving with an old version returns 409', ...);
test('a photo that is not JPEG bytes, or is over 2 MB, is refused', ...);
test('admin writes from another origin return 403', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Cookie: `HttpOnly; Secure; SameSite=Strict`, 30 days, HMAC-SHA-256 signed. `ADMIN_PASSWORD` (16 or more characters) and `SESSION_SECRET` are Worker secrets; the app refuses to start sign-in without them. Compare passwords in constant time. Photo names are random UUIDs.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Start `npx wrangler dev`; `/api/catalogue` returns 200. Commit `feat: add API and admin sign-in`.

### Task 4: Home and ready-made pages

**Files:** Create `index.html`, `shop.html`, `css/site.css`, `js/home.js`, `js/shop.js`

**Interfaces:** Consumes `GET /api/catalogue`, `OCCASIONS`, `money`. Produces links to `/order.html?product=<id>`.

- [ ] **Step 1:** Home: carry over the first screen, pinned occasions, reviews and social from `3d-test/`. The first button reads `Choose flowers` and goes to the occasions. A still photo replaces the 3D gift. Review cards appear only when there are real reviews.
- [ ] **Step 2:** Shop: `?for=<occasion>&type=<type>`. Sold-out items show `Sold out` and have no Buy link. Items without a photo show `Photo coming soon`. If the catalogue fails to load, show `We can't load the flowers. Please try again.` with a retry button.
- [ ] **Step 3:** Check in the browser at 375 and 1280 px: each occasion opens the right items, a sold-out item cannot be bought, no sideways scrolling, no console errors. Commit `feat: add home and ready-made pages`.

### Task 5: Order page

**Files:** Create `order.html`, `js/order-page.js`

**Interfaces:** Consumes everything from `order.js`, and `GET /api/catalogue`.

- [ ] **Step 1:** Build in four parts on one page: extras, wish card, delivery, price list. Labels sit above inputs. Drink, cake and wish card behave as in `3d-test/`.
- [ ] **Step 2:** Prices update as the customer types. The first problem gets focus and its message sits beside the field.
- [ ] **Step 3:** On **Send order**: load the catalogue again, run `checkOrder`, then go to the link in the same tab (iPhone blocks new windows opened after a wait). If the item has sold out, show `Sorry, this one has just sold out.` with a link to similar items and keep the form.
- [ ] **Step 4:** Keep the form and order ID in `sessionStorage`. On return show `Did you press send in WhatsApp? Your order reaches us only after you send it.` with **Open WhatsApp again** and **Start a new order** (clears everything).
- [ ] **Step 5:** With no `whatsapp` number set, show the message on the page instead of opening a link.
- [ ] **Step 6:** Check in the browser: Review Focus 1 and 2, keyboard only, 375 and 1280 px, and that no request carries customer details. Commit `feat: add order page`.

### Task 6: Admin page, stock and prices

**Files:** Create `admin.html`, `js/admin.js`

**Interfaces:** Consumes the admin API and `checkCatalogue`.

- [ ] **Step 1:** Sign-in, then sections: Flowers, Drink and cake, Delivery areas, Closed days, Shop WhatsApp. Each item has a large `Available` switch that saves at once.
- [ ] **Step 2:** Prices are typed in RM (`79` or `79.50`) and saved in sen. Add and delete products; delete asks first.
- [ ] **Step 3:** On 409 show `Someone else changed this. Load the latest?`. On 401 return to sign-in without losing what was typed.
- [ ] **Step 4:** Check in the browser: switch an item off and see it sold out on the shop page after a reload. Commit `feat: add admin page`.

### Task 7: Admin photos

**Files:** Modify `js/admin.js`; create `js/photo.js`, `site/test/photo.test.js`

**Interfaces:** Produces `fitInside(width, height, max): {width, height}`, `shrink(file: File): Promise<Blob>` (JPEG, longest side 1600 px, under 2 MB)

- [ ] **Step 1:** Failing test: `fitInside(4032, 3024, 1600)` is `{1600, 1200}`; `fitInside(800, 600, 1600)` is unchanged.
- [ ] **Step 2:** Implement, using `createImageBitmap` with `imageOrientation: 'from-image'`. A file the browser cannot read shows `This photo can't be opened. Please choose a JPG or PNG.`
- [ ] **Step 3:** Run `npm test`. Expected: PASS. Upload a 12 MB photo in the browser: it arrives under 2 MB and upright. Commit `feat: add product photos`.

### Task 8: Launch (needs the owner)

- [ ] **Step 1:** Ask the owner before each of these: using their Cloudflare account, creating the database and storage, and putting the site online. The owner types the admin password.
- [ ] **Step 2:** Publish to a private test address with search engines blocked.
- [ ] **Step 3:** Owner adds the real number, photos, prices and areas in the admin page.
- [ ] **Step 4:** Send a full test order from a real iPhone and a real Android phone. Go through every line of `It is ready when` in the spec.
- [ ] **Step 5:** After the owner says yes, connect the domain and allow search engines.
