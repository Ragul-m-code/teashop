import express from 'express';
import QRCode from 'qrcode';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './config.js';
import { createAuth } from './auth.js';
import { InputError, imageType, parseCategory, parseItem, parseOrder, parseSettings } from './validate.js';

const CSP = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const PUBLIC = path.join(ROOT, 'public');
const PRIVATE_NETWORK = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;
const THIS_PC = ['localhost', '127.0.0.1', '[::1]', '::1'];

function wifiAddress() {
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n.family === 'IPv4' && !n.internal && PRIVATE_NETWORK.test(n.address))
    .map((n) => n.address);
  // Virtual adapters (WSL, VirtualBox) mostly use 172.x, home and shop routers mostly 192.168.x.
  return addresses.find((a) => a.startsWith('192.168.') && !a.startsWith('192.168.56.')) ?? addresses[0];
}

// Vercel looks for the file that calls express(), so server.js makes the app and passes it in.
export function createApp(store, app = express()) {
  const auth = createAuth(store);
  // Read through import.meta.url so Vercel packs these files with the server code.
  const menuTemplate = fs.readFileSync(new URL('../views/menu.html', import.meta.url), 'utf8');
  const adminPage = fs.readFileSync(new URL('../views/admin.html', import.meta.url), 'utf8');

  app.disable('x-powered-by');
  // Vercel replaces any address a visitor sends with the real one, so its header can be trusted.
  app.set('trust proxy', process.env.VERCEL ? true : 'loopback');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    });
    // Browsers ignore these two on plain http, which is how the menu runs on the shop Wi-Fi.
    if (req.secure) {
      res.set({ 'Strict-Transport-Security': 'max-age=15552000', 'Cross-Origin-Opener-Policy': 'same-origin' });
    }
    next();
  });

  app.get('/', async (req, res) => {
    const { settings: { publicUrl, ...settings }, ...menu } = await store.getMenuPage();
    const data = { settings, ...menu };
    const json = JSON.stringify(data).replace(/</g, '\\u003c');
    res.set('Cache-Control', 'no-store').type('html').send(menuTemplate.replace('{{DATA}}', () => json));
  });

  app.get('/admin', (req, res) => {
    res.set('Cache-Control', 'no-store').type('html').send(adminPage);
  });

  // Links with ?v= change whenever the picture changes, so Vercel's network may keep those for a year.
  const pictureCache = (req) =>
    req.query.v ? 'public, max-age=604800, s-maxage=31536000, immutable' : 'public, max-age=300';

  app.get('/logo', async (req, res) => {
    const logo = await store.getLogo();
    if (!logo) return res.set('Cache-Control', 'no-cache').redirect('/logo-default.jpg');
    res.set('Cache-Control', pictureCache(req)).type(logo.type).send(logo.data);
  });

  app.get('/photo/:id', async (req, res) => {
    const photo = await store.getPhoto(Number(req.params.id));
    if (!photo) return res.status(404).type('text').send('No photo');
    res.set('Cache-Control', pictureCache(req)).type(photo.type).send(photo.data);
  });

  app.use(express.static(PUBLIC, { index: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

  const api = express.Router();
  app.use('/api/admin', api);

  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const { origin, host } = req.headers;
    if (req.method !== 'GET' && origin && URL.parse(origin)?.host !== host) {
      return res.status(403).json({ error: 'Request blocked because it came from another website.' });
    }
    next();
  });
  api.use(express.json({ limit: '50kb' }), (req, res, next) => {
    req.body ??= {};
    next();
  });

  api.get('/status', async (req, res) => res.json({ needsSetup: await auth.needsSetup(), loggedIn: await auth.isLoggedIn(req) }));
  api.post('/setup', auth.setup);
  api.post('/login', auth.login);
  api.post('/logout', auth.logout);

  api.use(auth.requireLogin);

  // "localhost" only opens on this PC, so fall back to the Wi-Fi address that phones in the shop can reach.
  async function menuUrl(req) {
    const { publicUrl } = await store.getSettings();
    if (publicUrl) return { url: publicUrl, kind: 'saved' };
    const host = req.get('host');
    if (!THIS_PC.includes(req.hostname)) {
      return { url: `${req.protocol}://${host}/`, kind: PRIVATE_NETWORK.test(req.hostname) ? 'wifi' : 'live' };
    }
    const wifi = wifiAddress();
    const port = req.socket.localPort;
    return wifi ? { url: `http://${wifi}:${port}/`, kind: 'wifi' } : { url: `${req.protocol}://${host}/`, kind: 'local' };
  }

  api.get('/data', async (req, res) => {
    const [settings, logoVersion, url, categories] = await Promise.all([
      store.getSettings(), store.logoVersion(), menuUrl(req), store.getMenu({ includeHidden: true }),
    ]);
    res.json({ settings, logoVersion, menuUrl: url, categories });
  });

  api.put('/password', auth.changePassword);

  api.put('/settings', async (req, res) => {
    const changes = parseSettings(req.body);
    const { openTime, closeTime } = { ...(await store.getSettings()), ...changes };
    if (openTime === closeTime) throw new InputError('Opening and closing time cannot be the same.');
    await store.saveSettings(changes);
    res.json({ ok: true });
  });

  const pictureBody = express.raw({ type: 'image/*', limit: '3mb' });
  function pictureType(body) {
    const type = imageType(body);
    if (!type) throw new InputError('Choose a JPG, PNG or WebP picture.');
    return type;
  }

  api.put('/logo', pictureBody, async (req, res) => {
    await store.saveLogo(pictureType(req.body), req.body);
    res.json({ ok: true });
  });
  api.delete('/logo', async (req, res) => {
    await store.deleteLogo();
    res.json({ ok: true });
  });

  const mustExist = (kind, record) => {
    if (!record) throw new InputError(`That ${kind} no longer exists. Reload the page.`, 404);
    return record;
  };

  api.put('/categories/order', async (req, res) => {
    await store.orderCategories(parseOrder(req.body.ids, await store.categoryIds()));
    res.json({ ok: true });
  });
  api.post('/categories', async (req, res) => {
    res.status(201).json(await store.addCategory(parseCategory(req.body)));
  });
  api.put('/categories/:id', async (req, res) => {
    const id = Number(req.params.id);
    mustExist('category', await store.getCategory(id));
    res.json(await store.updateCategory(id, parseCategory(req.body)));
  });
  api.delete('/categories/:id', async (req, res) => {
    mustExist('category', await store.deleteCategory(Number(req.params.id)));
    res.json({ ok: true });
  });
  api.put('/categories/:id/photo', pictureBody, async (req, res) => {
    const { id } = mustExist('category', await store.getCategory(Number(req.params.id)));
    await store.savePhoto(id, pictureType(req.body), req.body);
    res.json({ ok: true });
  });
  api.delete('/categories/:id/photo', async (req, res) => {
    await store.deletePhoto(Number(req.params.id));
    res.json({ ok: true });
  });
  api.put('/categories/:id/order', async (req, res) => {
    await store.orderItems(parseOrder(req.body.ids, await store.itemIds(Number(req.params.id))));
    res.json({ ok: true });
  });

  api.post('/items', async (req, res) => {
    res.status(201).json(await store.addItem(await parseItem(req.body, store)));
  });
  api.patch('/items/:id', async (req, res) => {
    const id = Number(req.params.id);
    const current = mustExist('item', await store.getItem(id));
    res.json(await store.updateItem(id, await parseItem({ ...current, ...req.body }, store)));
  });
  api.delete('/items/:id', async (req, res) => {
    mustExist('item', await store.deleteItem(Number(req.params.id)));
    res.json({ ok: true });
  });

  const QR_OPTIONS = { errorCorrectionLevel: 'M', margin: 4, color: { dark: '#1A1816', light: '#FFFFFF' } };
  api.get('/qr.svg', async (req, res) => {
    res.type('image/svg+xml').send(await QRCode.toString((await menuUrl(req)).url, { ...QR_OPTIONS, type: 'svg' }));
  });
  api.get('/qr.png', async (req, res) => {
    res.attachment('menu-qr-code.png').send(await QRCode.toBuffer((await menuUrl(req)).url, { ...QR_OPTIONS, width: 1200 }));
  });

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((req, res) => res.status(404).type('text').send('Page not found. The menu is at /'));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof InputError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too big. Use a picture under 3 MB.' });
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'The request was not valid.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. Try again.' });
  });

  return { app, auth };
}
