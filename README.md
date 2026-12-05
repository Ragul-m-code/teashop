# A & V's Chennai 600077: QR menu

A phone menu that customers open by scanning a QR code, and an admin portal to change it.

## Start it

Needs [Node.js](https://nodejs.org) 22.13 or newer. The first time only:

```powershell
npm install
```

Every time:

```powershell
npm start
```

The window prints two links: the menu (`http://localhost:3000/`) and the admin portal (`http://localhost:3000/admin`). The first admin link includes a one-time setup code. Open it to choose your password. Keep the window open while the menu is in use.

## Try it on a phone

Join the phone to the same Wi-Fi as this computer, open **QR code** in the admin portal and scan the code on screen. If Windows asks about the firewall, allow Node.js on private networks.

## Change the tile photos

In the admin portal, open **Menu**, pick a category, then **Edit category** and **Choose photo**. Upright photos with the food in the middle fit best. A category without a photo shows its drawn icon.

The `photos` folder holds the starting photos. Each one is copied into the menu the first time it is found, named after its category (`momos.jpg`).

## Put it online (Vercel and Turso)

Vercel runs the menu, and Turso keeps the data. Both have free plans. Vercel wipes its own disk all the time, so everything you save goes to Turso.

**1. Make the database**
1. Sign up at [turso.tech](https://turso.tech) and create a database. Pick the region closest to Chennai, Mumbai if it is listed.
2. Open the database and copy its URL (it starts with `libsql://`). Then create a token and copy it.
3. In this folder, copy `.env.example` to a new file called `.env` and paste both values into it. Never share this file: the token lets anyone change your menu.

**2. Copy your menu to Turso**

```powershell
npm run copy-to-turso
```

This copies the categories, items, photos, logo, offers and your admin password. While `.env` is there, `npm start` on this computer also uses the online data.

**3. Put the site on Vercel**
1. Sign up at [vercel.com](https://vercel.com), then in this folder run `npx vercel` and answer the questions. The defaults are fine.
2. Add the same two values to Vercel:

```powershell
npx vercel env add TURSO_DATABASE_URL production
```

```powershell
npx vercel env add TURSO_AUTH_TOKEN production
```

3. Publish it:

```powershell
npx vercel --prod
```

**4. Print the QR cards.** Open `https://your-address.vercel.app/admin`, log in, open **QR code**, save the web address, and print.

From then on, make changes in the online admin portal. Running `copy-to-turso` again stops if the online menu has a password. Add `-- --replace` only if you want to overwrite everything online with this computer's copy.

### Keeping the admin portal safe
- Only you know the password. Nothing on the menu links to `/admin`.
- Ten wrong passwords lock that connection out for 15 minutes.
- Use a password of at least 12 characters that is not the shop name or phone number.

## Back up and recover

- On this computer everything is in `data/menu.db`. Stop the menu, then copy that file. Online, Turso keeps backups you can restore from its website.
- Forgot the password? Run `npm run reset-password`. With `.env` in place it resets the online menu. Open the setup link it prints and choose a new password.

## For developers

- `npm test` runs the tests. `npm run build` recompiles `public/menu.css` after changing classes in `views/menu.html` or `public/menu.js`.
- `docs/design.md` records what was agreed. `docs/design-reference` holds the original Stitch file.
- Restart the menu after editing anything in `views` or `src`.
- Fonts are in `public/fonts`. The security rules in `src/create-app.js` block files from other websites.
