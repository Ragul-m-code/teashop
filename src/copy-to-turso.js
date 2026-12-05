import { openStore, DATA_TABLES } from './db.js';
import { DB_TOKEN, DB_URL, LOCAL_DB_URL, ON_TURSO } from './config.js';

// Copies the menu, photos, logo and password from data/menu.db on this computer to the Turso database online.
if (!ON_TURSO) {
  console.error('Put TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the .env file first. See README.md.');
  process.exit(1);
}

const local = openStore(LOCAL_DB_URL);
const online = openStore(DB_URL, DB_TOKEN);
const tables = Object.fromEntries(await Promise.all(DATA_TABLES.map(async (t) => [t, await local.rawRows(t)])));

// A password set online means someone already changed the menu there. Never wipe that by accident.
if ((await online.getSecret('password')) && !process.argv.includes('--replace')) {
  console.error('The online menu already has a password and may have changes made there.');
  console.error('To replace everything online with the menu on this computer, run: npm run copy-to-turso -- --replace');
  process.exit(1);
}

await online.replaceAll(tables);
const count = (t) => tables[t].length;
console.log(`Copied ${count('categories')} categories, ${count('items')} items and ${count('category_photos')} photos to Turso.`);
console.log(tables.secrets.some((r) => r.key === 'password') ? 'Your admin password works online too.' : 'No password yet. Run npm run reset-password to get a setup link.');
local.close();
online.close();
