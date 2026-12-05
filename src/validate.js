import { ICONS } from '../public/icons.js';

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function text(value, label, max, { required = true } = {}) {
  if (typeof value !== 'string') throw new InputError(`${label} is missing.`);
  const clean = value.replace(/\s+/g, ' ').trim();
  if (required && !clean) throw new InputError(`${label} cannot be empty.`);
  if (clean.length > max) throw new InputError(`${label} is too long (${max} characters at most).`);
  return clean;
}

function rupees(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 99999) {
    throw new InputError(`${label} must be a whole number of rupees.`);
  }
  return value;
}

function flag(value, label) {
  if (typeof value !== 'boolean') throw new InputError(`${label} must be on or off.`);
  return value;
}

function time(value, label) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new InputError(`${label} is not a valid time.`);
  }
  return value;
}

function phone(value) {
  const clean = text(value, 'Phone number', 20);
  const digits = clean.replace(/\D/g, '');
  if (!/^\+?[\d\s-]+$/.test(clean) || digits.length < 8 || digits.length > 15) {
    throw new InputError('Enter a phone number with 8 to 15 digits, for example +91 and then 10 digits.');
  }
  return clean;
}

function webAddress(value) {
  const clean = text(value, 'Menu web address', 200, { required: false });
  if (!clean) return '';
  const url = URL.parse(clean);
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new InputError('The menu web address must start with http:// or https://');
  }
  return url.href;
}

export function parseCategory(c) {
  if (!Object.hasOwn(ICONS, c.icon)) throw new InputError('Choose an icon for the category.');
  return {
    name: text(c.name, 'Category name', 24),
    icon: c.icon,
    title: text(c.title, 'List heading', 60),
    // The menu no longer shows the banner. These stay stored so older data still loads.
    featureTitle: text(c.featureTitle ?? c.name, 'Banner title', 60),
    featureDesc: text(c.featureDesc ?? '', 'Banner description', 200, { required: false }),
    visible: flag(c.visible, 'Show on menu'),
  };
}

export async function parseItem(i, store) {
  if (!Number.isInteger(i.categoryId) || !(await store.getCategory(i.categoryId))) throw new InputError('Choose a category for the item.');
  return {
    categoryId: i.categoryId,
    name: text(i.name, 'Item name', 60),
    price: rupees(i.price, 'Price'),
    veg: flag(i.veg, 'Veg'),
    highlight: flag(i.highlight, 'Highlight'),
    soldOut: flag(i.soldOut, 'Sold out'),
    visible: flag(i.visible, 'Show on menu'),
  };
}

function offers(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) throw new InputError('Add between 1 and 10 offers.');
  return value.map((offer) => ({
    text: text(offer?.text, 'Offer', 80),
    price: rupees(offer.price, 'Offer price'),
    extra: text(offer.extra, 'Extra note', 20, { required: false }),
  }));
}

const SETTINGS = {
  shopName: (v) => text(v, 'Shop name', 40),
  phone,
  openTime: (v) => time(v, 'Opening time'),
  closeTime: (v) => time(v, 'Closing time'),
  offerEnabled: (v) => flag(v, 'Show offer'),
  offerLabel: (v) => text(v, 'Offer label', 30),
  offers,
  publicUrl: webAddress,
};

export function parseSettings(body) {
  const result = {};
  for (const [key, value] of Object.entries(body)) {
    if (!Object.hasOwn(SETTINGS, key)) throw new InputError(`Unknown setting: ${key}`);
    result[key] = SETTINGS[key](value);
  }
  return result;
}

export function parseOrder(ids, existing) {
  const valid =
    Array.isArray(ids) &&
    ids.length === existing.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => existing.includes(id));
  if (!valid) throw new InputError('The list changed while you were reordering. Reload the page and try again.');
  return ids;
}

export function imageType(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.toString('hex', 0, 3) === 'ffd8ff') return 'image/jpeg';
  if (buffer.toString('hex', 0, 8) === '89504e470d0a1a0a') return 'image/png';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
