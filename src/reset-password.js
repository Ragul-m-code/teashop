import { openStore } from './db.js';
import { DB_TOKEN, DB_URL, ON_TURSO } from './config.js';
import { createAuth } from './auth.js';

const store = openStore(DB_URL, DB_TOKEN);
await store.deleteSecret('password');
await store.deleteAllSessions();
const code = await createAuth(store).setupCode();
store.close();
console.log(ON_TURSO ? 'Password removed from the online menu.' : 'Password removed.');
console.log(`Open your admin page with #setup=${code} at the end, for example https://your-menu-address/admin#setup=${code}`);
console.log('Then choose a new password.');
