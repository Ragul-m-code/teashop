# A & V's Chennai 600077: QR menu and admin portal

Agreed 3 December 2026.

**Intent.** A customer scans a QR code and sees the shop's menu on their phone. The owner keeps it current without a developer.

**Goals**
- Customer menu matches `docs/design-reference/stitch-photo-tiles.html` (opens on the Explore photo tiles, a tile flips to its items).
- Admin portal: add, edit, reorder, hide, delete categories and items; price, veg/non-veg, highlight, sold out; tile photos; today's offers, opening hours, phone number, logo.
- QR code to download or print as a table card.
- One owner login, password chosen on first open.

**Non-goals.** Ordering, payment, customer accounts, a photo for every item.

**Hosting (changed 5 December 2026).** The owner chose Vercel. The menu runs there with its data in Turso, an online SQLite database. On a computer without Turso settings it uses `data/menu.db`.

**Approaches considered (3 December)**
- A (chosen): one Node.js site with a built-in SQLite file. Runs on the shop PC now, moves online by copying the folder. Needs a small paid server when live.
- B: Cloudflare services. Likely free, but needs an account first and ties the shop to one company.

**Agreed changes to the Stitch design**
- OPEN NOW follows the opening hours (India time) and becomes CLOSED outside them.
- Tapping the red offer box flips the card to a list of only today's offers (up to 10). Requested 4 December 2026.
- No banner above each category's items (title, description and icon). Removed at the owner's request, 6 December 2026.
- The offer stands still and shows all its text, instead of sliding and bouncing.
- Buttons have a touch area of at least 44px, text is at least 11px, and every text colour passes 4.5:1 contrast.
- Plain card faces instead of glass and shimmer, which hazed the text. The flip and the sway between categories stay.
- A drawn phone icon replaces the emoji.
- Placeholder phone number until the owner changes it: +91 00000 00000, which cannot reach anybody.

**Builder's calls**
- Express, libSQL (SQLite in a local file or on Turso), plain JavaScript pages, Tailwind compiled once instead of loaded from its CDN.
- First-time setup needs a one-time code printed by the server, so a stranger cannot claim the admin portal once it is online.
- Prices are whole rupees.
- Fonts are served by the menu itself, so customers' phones contact no other company.
- Uploaded pictures are redrawn in the browser, which shrinks them and drops hidden data such as location.
- The menu page keeps the reference's layout, photos, colours and flip. The admin portal, which had no reference, uses the same colours and type and follows the antislop rules.
