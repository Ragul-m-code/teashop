import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { SEED_CATEGORIES, DEFAULT_SETTINGS } from './seed.js';
import { PHOTO_DIR } from './config.js';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    icon TEXT NOT NULL,
    title TEXT NOT NULL,
    feature_title TEXT NOT NULL,
    feature_desc TEXT NOT NULL,
    visible INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    veg INTEGER NOT NULL DEFAULT 1,
    highlight INTEGER NOT NULL DEFAULT 0,
    sold_out INTEGER NOT NULL DEFAULT 0,
    visible INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS logo (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    type TEXT NOT NULL,
    data BLOB NOT NULL,
    version INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS category_photos (
    category_id INTEGER PRIMARY KEY REFERENCES categories(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    data BLOB NOT NULL,
    version INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS login_failures (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
`;

// Tables copied by copy-to-turso, parents before children.
export const DATA_TABLES = ['categories', 'items', 'settings', 'secrets', 'logo', 'category_photos'];

const toItem = (r) => ({
  id: r.id,
  categoryId: r.category_id,
  name: r.name,
  price: r.price,
  veg: !!r.veg,
  highlight: !!r.highlight,
  soldOut: !!r.sold_out,
  visible: !!r.visible,
});

const toCategory = (r) => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  icon: r.icon,
  title: r.title,
  featureTitle: r.feature_title,
  featureDesc: r.feature_desc,
  visible: !!r.visible,
});

const toSettings = (rows) => ({ ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])) });

const toPhoto = (r) => r && { type: r.type, data: Buffer.from(r.data), version: r.version };

function buildMenu(categoryRows, itemRows, photoRows) {
  const items = itemRows.map(toItem);
  const photos = new Map(photoRows.map((r) => [r.category_id, r.version]));
  return categoryRows.map((row) => ({
    ...toCategory(row),
    photoVersion: photos.get(row.id) ?? 0,
    items: items.filter((i) => i.categoryId === row.id),
  }));
}

// `url` is a libSQL address: a Turso database online, file:... on this computer, or :memory: for tests.
export function openStore(url, authToken) {
  const client = createClient({ url, authToken });
  const q = (sql, ...args) => ({ sql, args });
  const rows = async (sql, ...args) => (await client.execute(q(sql, ...args))).rows;
  const row = async (sql, ...args) => (await rows(sql, ...args))[0];
  const run = (sql, ...args) => client.execute(q(sql, ...args));
  // Every statement in one batch is saved together or not at all.
  const batch = (statements) => client.batch(statements, 'write');

  const menuReads = (includeHidden) => {
    const where = includeHidden ? '' : 'WHERE visible = 1';
    return [
      q(`SELECT * FROM categories ${where} ORDER BY position, id`),
      q(`SELECT * FROM items ${where} ORDER BY position, id`),
      q('SELECT category_id, version FROM category_photos'),
    ];
  };

  async function uniqueSlug(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
    const taken = new Set((await rows("SELECT slug FROM categories WHERE slug = ? OR slug LIKE ? || '-%'", base, base)).map((r) => r.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  const store = {
    close: () => client.close(),

    async getSettings() {
      return toSettings(await rows('SELECT key, value FROM settings'));
    },
    saveSettings: (values) =>
      batch(
        Object.entries(values).map(([key, value]) =>
          q('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value)),
        ),
      ),

    async getMenu({ includeHidden = false } = {}) {
      const [categories, items, photos] = await client.batch(menuReads(includeHidden), 'read');
      return buildMenu(categories.rows, items.rows, photos.rows);
    },

    // Everything the customer page needs, in one trip to the database.
    async getMenuPage() {
      const [settings, logo, categories, items, photos] = await client.batch(
        [q('SELECT key, value FROM settings'), q('SELECT version FROM logo WHERE id = 1'), ...menuReads(false)],
        'read',
      );
      return {
        settings: toSettings(settings.rows),
        logoVersion: logo.rows[0]?.version ?? 0,
        categories: buildMenu(categories.rows, items.rows, photos.rows),
      };
    },

    async getCategory(id) {
      const r = await row('SELECT * FROM categories WHERE id = ?', id);
      return r && toCategory(r);
    },
    async addCategory(c) {
      const { lastInsertRowid } = await run(
        `INSERT INTO categories (slug, name, icon, title, feature_title, feature_desc, visible, position)
         SELECT ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM categories`,
        c.slug ?? (await uniqueSlug(c.name)), c.name, c.icon, c.title, c.featureTitle, c.featureDesc, +c.visible,
      );
      return store.getCategory(Number(lastInsertRowid));
    },
    async updateCategory(id, c) {
      await run(
        'UPDATE categories SET name = ?, icon = ?, title = ?, feature_title = ?, feature_desc = ?, visible = ? WHERE id = ?',
        c.name, c.icon, c.title, c.featureTitle, c.featureDesc, +c.visible, id,
      );
      return store.getCategory(id);
    },
    // Turso does not keep foreign keys switched on between requests, so the items and photo go first by hand.
    async deleteCategory(id) {
      const results = await batch([
        q('DELETE FROM items WHERE category_id = ?', id),
        q('DELETE FROM category_photos WHERE category_id = ?', id),
        q('DELETE FROM categories WHERE id = ?', id),
      ]);
      return results[2].rowsAffected > 0;
    },
    categoryIds: async () => (await rows('SELECT id FROM categories')).map((r) => r.id),
    orderCategories: (ids) => batch(ids.map((id, i) => q('UPDATE categories SET position = ? WHERE id = ?', i + 1, id))),

    async getItem(id) {
      const r = await row('SELECT * FROM items WHERE id = ?', id);
      return r && toItem(r);
    },
    async addItem(i) {
      const { lastInsertRowid } = await run(
        `INSERT INTO items (category_id, name, price, veg, highlight, sold_out, visible, position)
         SELECT ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM items WHERE category_id = ?`,
        i.categoryId, i.name, i.price, +i.veg, +i.highlight, +i.soldOut, +i.visible, i.categoryId,
      );
      return store.getItem(Number(lastInsertRowid));
    },
    async updateItem(id, i) {
      // An item moved to another category goes to the end of that category.
      await run(
        `UPDATE items SET category_id = ?1, name = ?2, price = ?3, veg = ?4, highlight = ?5, sold_out = ?6, visible = ?7,
         position = CASE WHEN category_id = ?1 THEN position
           ELSE (SELECT COALESCE(MAX(position), 0) + 1 FROM items WHERE category_id = ?1) END
         WHERE id = ?8`,
        i.categoryId, i.name, i.price, +i.veg, +i.highlight, +i.soldOut, +i.visible, id,
      );
      return store.getItem(id);
    },
    deleteItem: async (id) => (await run('DELETE FROM items WHERE id = ?', id)).rowsAffected > 0,
    itemIds: async (categoryId) => (await rows('SELECT id FROM items WHERE category_id = ?', categoryId)).map((r) => r.id),
    orderItems: (ids) => batch(ids.map((id, i) => q('UPDATE items SET position = ? WHERE id = ?', i + 1, id))),

    getLogo: async () => toPhoto(await row('SELECT type, data, version FROM logo WHERE id = 1')),
    logoVersion: async () => (await row('SELECT version FROM logo WHERE id = 1'))?.version ?? 0,
    saveLogo: (type, data) =>
      run(
        `INSERT INTO logo VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET type = excluded.type, data = excluded.data, version = excluded.version`,
        type, data, Date.now(),
      ),
    deleteLogo: () => run('DELETE FROM logo'),

    getPhoto: async (categoryId) => toPhoto(await row('SELECT type, data, version FROM category_photos WHERE category_id = ?', categoryId)),
    savePhoto: (categoryId, type, data) =>
      run(
        `INSERT INTO category_photos VALUES (?, ?, ?, ?)
         ON CONFLICT(category_id) DO UPDATE SET type = excluded.type, data = excluded.data, version = excluded.version`,
        categoryId, type, data, Date.now(),
      ),
    deletePhoto: (categoryId) => run('DELETE FROM category_photos WHERE category_id = ?', categoryId),

    getSecret: async (key) => (await row('SELECT value FROM secrets WHERE key = ?', key))?.value,
    setSecret: (key, value) =>
      run('INSERT INTO secrets VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value),
    // Keeps the value already saved, so two servers starting at once agree on it.
    async getOrCreateSecret(key, value) {
      await run('INSERT INTO secrets VALUES (?, ?) ON CONFLICT(key) DO NOTHING', key, value);
      return store.getSecret(key);
    },
    deleteSecret: (key) => run('DELETE FROM secrets WHERE key = ?', key),

    addSession: (hash, expiresAt) =>
      batch([q('DELETE FROM sessions WHERE expires_at < ?', Date.now()), q('INSERT INTO sessions VALUES (?, ?)', hash, expiresAt)]),
    hasSession: async (hash) => !!(await row('SELECT 1 AS ok FROM sessions WHERE token_hash = ? AND expires_at > ?', hash, Date.now())),
    deleteSession: (hash) => run('DELETE FROM sessions WHERE token_hash = ?', hash),
    deleteAllSessions: () => run('DELETE FROM sessions'),

    // Counts one more try in a single statement, so tries sent at the same moment are all counted.
    async countTry(key, lockMs) {
      const now = Date.now();
      const [, result] = await batch([
        q('DELETE FROM login_failures WHERE until < ?', now),
        q(
          `INSERT INTO login_failures VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1, until = ?2
           RETURNING count`,
          key, now + lockMs,
        ),
      ]);
      return result.rows[0].count;
    },
    clearTries: (key) => run('DELETE FROM login_failures WHERE key = ?', key),

    rawRows: async (table) => rows(`SELECT * FROM ${table}`),
    replaceAll: (tables) =>
      batch([
        ...DATA_TABLES.toReversed().map((table) => q(`DELETE FROM ${table}`)),
        q('DELETE FROM sessions'),
        ...DATA_TABLES.flatMap((table) =>
          tables[table].map((r) => {
            const columns = Object.keys(r);
            return {
              sql: `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
              args: columns.map((c) => r[c]),
            };
          }),
        ),
      ]),
  };

  async function prepare() {
    await client.executeMultiple(SCHEMA);

    // Every step checks the seeded flag inside the same batch, so two servers starting at once add the menu only once.
    const notSeeded = "NOT EXISTS (SELECT 1 FROM secrets WHERE key = 'seeded')";
    await batch(
      SEED_CATEGORIES.flatMap(({ items, ...c }, index) => [
        q(
          `INSERT INTO categories (slug, name, icon, title, feature_title, feature_desc, visible, position)
           SELECT ?, ?, ?, ?, ?, ?, 1, ? WHERE ${notSeeded}`,
          c.slug, c.name, c.icon, c.title, c.featureTitle, c.featureDesc, index + 1,
        ),
        ...items.map((item, position) =>
          q(
            `INSERT INTO items (category_id, name, price, veg, highlight, sold_out, visible, position)
             SELECT id, ?, ?, ?, ?, 0, 1, ? FROM categories WHERE slug = ? AND ${notSeeded}`,
            item.name, item.price, +item.veg, +item.highlight, position + 1, c.slug,
          ),
        ),
      ]).concat(q("INSERT INTO secrets VALUES ('seeded', '1') ON CONFLICT(key) DO NOTHING")),
    );

    // Menus saved before there could be several offers kept their only offer in three separate settings.
    const oldOffer = Object.fromEntries(
      (await rows("SELECT key, value FROM settings WHERE key IN ('offerText', 'offerPrice', 'offerExtra')")).map((r) => [r.key, JSON.parse(r.value)]),
    );
    if (Object.keys(oldOffer).length) {
      const [first] = DEFAULT_SETTINGS.offers;
      const { offerText = first.text, offerPrice = first.price, offerExtra = first.extra } = oldOffer;
      await batch([
        q('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'offers',
          JSON.stringify([{ text: offerText, price: offerPrice, extra: offerExtra }])),
        q("DELETE FROM settings WHERE key IN ('offerText', 'offerPrice', 'offerExtra')"),
      ]);
    }

    // Each starting photo is added once. If the owner replaces or removes it, it does not come back.
    // Online the photos folder is not there; copy-to-turso brings the photos along instead.
    for (const { slug } of SEED_CATEGORIES) {
      const photo = path.join(PHOTO_DIR, `${slug}.jpg`);
      const key = `photo:${slug}`;
      if (!fs.existsSync(photo) || (await row('SELECT 1 AS done FROM secrets WHERE key = ?', key))) continue;
      await batch([
        q(
          `INSERT INTO category_photos SELECT id, 'image/jpeg', ?, ? FROM categories WHERE slug = ?
           ON CONFLICT(category_id) DO NOTHING`,
          fs.readFileSync(photo), Date.now(), slug,
        ),
        q('INSERT INTO secrets VALUES (?, ?) ON CONFLICT(key) DO NOTHING', key, '1'),
      ]);
    }
  }

  // Each call waits for the first-time setup above, which runs once per server start.
  const ready = prepare();
  ready.catch(() => {});
  for (const [name, method] of Object.entries(store)) {
    if (name !== 'close') store[name] = async (...args) => (await ready, method(...args));
  }
  store.ready = ready;
  return store;
}
