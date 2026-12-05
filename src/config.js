import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = path.join(import.meta.dirname, '..');
export const PHOTO_DIR = path.join(ROOT, 'photos');
export const PORT = Number(process.env.PORT) || 3000;
export const LOCAL_DB_URL = pathToFileURL(process.env.DB_FILE || path.join(ROOT, 'data', 'menu.db')).href;

// Online the menu uses the Turso database named in these two settings. Without them it uses data/menu.db.
export const DB_URL = process.env.TURSO_DATABASE_URL || LOCAL_DB_URL;
export const DB_TOKEN = process.env.TURSO_AUTH_TOKEN;
export const ON_TURSO = !!process.env.TURSO_DATABASE_URL;
