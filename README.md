# Aida Florist

A website for a flower shop in Shah Alam, Malaysia. Customers choose flowers, add a drink, cake and wish card, and send one complete order to the shop's WhatsApp.

![Home page with a 3D flower gift box](docs/screenshots/home.jpg)

**Status:** in development, not online yet. Prices are samples, and product photos will be added by the shop.

## The problem

The shop takes orders by WhatsApp, and staff often have to ask again for missing details such as the unit number, the date or the card message. This website collects everything first, shows the prices, then opens WhatsApp with the full order already written.

## Features

**For customers**
- 3D gift builder: add, move and recolour flowers, and write on the wish card
- Ready-made flowers for birthdays, weddings and convocations
- Order form that checks every detail and gives each order an ID
- Budget form for customers who want the florist to suggest something
- Accounts with points, levels and a birthday treat
- Animated "How to order" guide

**For the shop**
- Private admin page for stock, prices, photos, delivery areas and closed days
- Customer list, points and payment confirmation
- Email backup of each order is written and tested, but needs an email service before launch

| 3D builder | Budget form |
|---|---|
| ![3D flower builder](docs/screenshots/builder.jpg) | ![Budget form](docs/screenshots/budget.jpg) |

| How to order | On a phone |
|---|---|
| ![How to order guide](docs/screenshots/how-to-order.jpg) | <img src="docs/screenshots/phone-home.jpg" alt="Home page on a phone" width="260"> |

## Built with

- **Front end:** HTML, CSS and JavaScript modules, with no framework or build step
- **3D:** Three.js
- **Back end:** Node.js using only its built-in modules, with SQLite
- **Tests:** Node's built-in test runner, 74 tests

## Technical choices

- **Shared order rules.** Prices and checks live in `site/public/js/shared/`. The browser and the server use the same code, so they cannot disagree.
- **Little customer data kept.** Receiver details, addresses and card messages go to the shop's WhatsApp and are not saved. Members' accounts keep only a short order summary for points.
- **Protected accounts.** Passwords are hashed with PBKDF2, session cookies are signed and `HttpOnly`, and repeated wrong passwords are locked out.
- **Safe saving.** Records have version numbers, so two people editing at once cannot silently overwrite each other.

## Run it

Needs Node.js 26 (the version it is tested on). There is nothing to install.

```bash
git clone https://github.com/fiy-ly/aida-florist-website.git
cd aida-florist-website/site
npm start
```

Open http://localhost:4180. The first run creates a local database and a random admin address in `site/.data/`, which is never uploaded.

Run the tests from the `site` folder:

```bash
npm test
```

## Folders

| Folder | What is inside |
|---|---|
| `site/public` | Customer pages, 3D builder and shared order rules |
| `site/admin` | The shop's private admin page |
| `site/server` | Server, sign-in, accounts, orders and storage |
| `site/test` | Automated tests |
| `docs` | [Original design](docs/website-design.md), [first plan](docs/first-version-plan.md) and screenshots |
| `3d-test` | Early 3D prototype, kept to show how the design started. Its sample photos are not included. |

The design and plan are the starting point. Some decisions changed during the build, such as adding customer accounts.

## How it was made

I planned the product, made the design decisions and tested it, and used AI tools as a coding assistant.

## Rights

The Aida Florist name, photos and videos belong to the shop. Three.js is used under its [MIT licence](site/public/vendor/three/LICENSE).
