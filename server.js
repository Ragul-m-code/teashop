import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './src/db.js';
import { createApp } from './src/create-app.js';
import { DB_TOKEN, DB_URL, ON_TURSO, PORT } from './src/config.js';

if (process.env.VERCEL && !ON_TURSO) {
  throw new Error('Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the Vercel project settings. Without them nothing could be saved.');
}
if (!ON_TURSO) fs.mkdirSync(path.dirname(fileURLToPath(DB_URL)), { recursive: true });

const store = openStore(DB_URL, DB_TOKEN);
const { app, auth } = createApp(store, express());

// Vercel runs the exported app itself. On a computer it is started here.
if (!process.env.VERCEL) {
  await store.ready;
  app.listen(PORT, async (err) => {
    if (err) {
      console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the menu already running?` : err);
      process.exit(1);
    }
    console.log(`Menu:  http://localhost:${PORT}/`);
    if (ON_TURSO) console.log('Using the online Turso database.');
    if (await auth.needsSetup()) {
      console.log(`Admin: http://localhost:${PORT}/admin#setup=${await auth.setupCode()}`);
      console.log('Open that admin link once to choose your password.');
    } else {
      console.log(`Admin: http://localhost:${PORT}/admin`);
    }
  });
}

export default app;
