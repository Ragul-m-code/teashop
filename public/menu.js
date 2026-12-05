import { ICONS } from './icons.js';

const { settings, logoVersion, categories } = JSON.parse(document.getElementById('data').textContent);
const $ = (id) => document.getElementById(id);

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

// Icon markup is our own file, never text typed in the admin portal, so innerHTML is safe here.
function svg(markup, className) {
  const holder = document.createElement('div');
  holder.innerHTML = `<svg class="${className}" fill="none" viewBox="0 0 64 64" aria-hidden="true">${markup}</svg>`;
  return holder.firstChild;
}

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

function clock(time) {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? 'AM' : 'PM'}`;
}

function isOpen() {
  const now = minutes(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()),
  );
  const open = minutes(settings.openTime);
  const close = minutes(settings.closeTime);
  return open < close ? now >= open && now < close : now >= open || now < close;
}

function showOpenState() {
  const open = isOpen();
  $('openText').textContent = open ? 'OPEN NOW' : 'CLOSED';
  $('openDot').className = `h-2.5 w-2.5 rounded-full ${open ? 'bg-emerald-700' : 'bg-dinerRed'}`;
}

function showShop() {
  $('logo').src = `/logo?v=${logoVersion}`;
  $('logo').alt = settings.shopName;
  document.title = `${settings.shopName} Menu`;
  $('shopName').textContent = settings.shopName;
  $('hours').textContent = `Cafe & Diner • ${clock(settings.openTime)} to ${clock(settings.closeTime)} Daily`;
  $('call').href = `tel:${settings.phone.replace(/[^\d+]/g, '')}`;
}

const offerPrice = (offer) => `@ ₹${offer.price} ONLY`;

function showOffer() {
  const { offers } = settings;
  $('offer').hidden = !settings.offerEnabled;
  $('offerLabel').textContent = settings.offerLabel;
  $('offerText').textContent = offers[0].text;
  $('offerPrice').textContent = offerPrice(offers[0]);
  $('offerPrice').hidden = offers[0].price === 0;
  $('offerExtra').textContent = offers[0].extra;
  $('offerMore').textContent = offers.length === 1 ? "See today's offer" : `See all ${offers.length} offers`;
}

const countAvailable = (category) => category.items.filter((item) => !item.soldOut).length;

// The category's photo, or its drawn icon until a photo is uploaded.
function picture(category, photoClass, iconClass) {
  if (!category.photoVersion) return svg(ICONS[category.icon].tile, iconClass);
  const photo = el('img', photoClass);
  photo.alt = '';
  photo.src = `/photo/${category.id}?v=${category.photoVersion}`;
  return photo;
}

function buildCategories() {
  for (const category of categories) {
    const pill = el(
      'button',
      'category-pill-btn tap-44 sketch-pill px-3 h-9 text-sm font-heading font-bold uppercase bg-white text-charcoal flex items-center gap-2 shrink-0',
      el(
        'span',
        'w-5 h-5 rounded-full overflow-hidden inline-block border border-amber-900/30 bg-white',
        picture(category, 'w-full h-full object-cover', 'w-full h-full'),
      ),
      category.name,
    );
    pill.type = 'button';
    pill.dataset.slug = category.slug;
    pill.addEventListener('click', () => openSheet(category));
    $('pills').append(pill);

    const count = countAvailable(category);
    const tile = el(
      'button',
      'category-card sketch-border p-0 text-center flex flex-col justify-end group relative overflow-hidden rounded-lg min-h-[175px] min-w-0 border-amber-950/70 bg-amber-50',
      picture(
        category,
        'absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-300',
        'absolute inset-x-0 top-5 mx-auto w-4/5 h-auto group-hover:scale-110 transition-transform duration-300',
      ),
      el('div', `absolute inset-0 bg-gradient-to-t from-black/85 ${category.photoVersion ? 'via-black/25' : 'via-transparent'} to-transparent pointer-events-none`),
      el(
        'div',
        'relative z-10 px-0.5 py-1.5 flex flex-col items-center justify-end w-full bg-black/60',
        el('span', 'text-[13px] max-[359px]:text-xs max-[359px]:tracking-normal font-heading font-bold uppercase text-amber-100 leading-tight max-w-full break-words', category.name),
        el('span', 'text-[11px] font-mono font-bold leading-none px-1.5 max-[379px]:px-1 py-0.5 rounded-full whitespace-nowrap bg-dinerYellow text-charcoal border border-charcoal mt-1', `${count} ${count === 1 ? 'Item' : 'Items'}`),
      ),
    );
    tile.type = 'button';
    tile.addEventListener('click', () => openSheet(category));
    $('tiles').append(tile);
  }

  // The card has a fixed height, so past two rows the tiles scroll inside it.
  if (categories.length > 8) $('tiles').classList.add('overflow-y-auto', 'min-h-0', 'catalog-scroll-area');
}

function itemRow(item, index) {
  const name = el('span', `text-charcoal ${item.highlight ? 'text-dinerBlue font-bold' : ''}`, item.name);
  const diet = item.veg
    ? el('span', 'text-[11px] text-emerald-800 bg-emerald-100 border border-emerald-400 rounded px-1 py-0.5 leading-none font-bold shrink-0', 'VEG')
    : el('span', 'text-[11px] text-red-800 bg-red-100 border border-red-400 rounded px-1 py-0.5 leading-none font-bold shrink-0', 'NON-VEG');
  const left = el('div', 'flex items-center space-x-2 min-w-0', el('span', 'w-5 text-stone-600 font-mono text-xs font-bold text-right shrink-0', `${index + 1}-`), name, diet);
  const right = item.soldOut
    ? el('span', 'text-xs font-mono font-bold text-stone-700 bg-stone-200 border border-stone-400 px-2 py-0.5 rounded-full shrink-0', 'SOLD OUT')
    : el('span', 'bg-dinerYellow text-charcoal border border-charcoal text-sm font-mono font-bold px-2 py-0.5 rounded-full shrink-0', `₹${item.price}`);
  if (item.soldOut) name.className = 'text-stone-600 line-through';
  return el(
    'div',
    `menu-item-row flex items-center justify-between gap-2 py-1.5 px-2 rounded border border-transparent ${item.highlight ? 'bg-amber-100/70 font-bold border-amber-200' : ''}`,
    left,
    right,
  );
}

function offerRow(offer) {
  const row = el(
    'div',
    'bg-white border-2 border-charcoal rounded-xl p-3 mb-2',
    el('p', 'text-base font-extrabold uppercase leading-snug break-words', offer.text),
  );
  const details = el('div', 'flex flex-wrap items-center gap-2 mt-2');
  if (offer.price) details.append(el('span', 'bg-dinerRed text-white font-heading font-bold text-lg px-2.5 py-0.5 rounded leading-tight', offerPrice(offer)));
  if (offer.extra) details.append(el('span', 'text-sm font-bold', offer.extra));
  if (details.childElementCount) row.append(details);
  return row;
}

function showOffers() {
  const { offers } = settings;
  $('feature').hidden = true;
  $('sheetTitle').textContent = settings.offerLabel;
  $('itemCount').textContent = `${offers.length} ${offers.length === 1 ? 'OFFER' : 'OFFERS'}`;
  $('items').replaceChildren(...offers.map(offerRow));
  $('items').scrollTop = 0;
}

function showCategory(category) {
  $('feature').hidden = false;
  const available = countAvailable(category);
  $('sheetTitle').textContent = `${categories.indexOf(category) + 1}. ${category.title}`;
  $('itemCount').textContent = `${available} ${available === 1 ? 'ITEM' : 'ITEMS'} AVAILABLE`;
  $('featureTitle').textContent = category.featureTitle;
  $('featureDesc').textContent = category.featureDesc;
  $('featureIcon').replaceChildren(svg(ICONS[category.icon].small, 'w-8 h-8'));
  $('items').replaceChildren(
    ...(category.items.length
      ? category.items.map(itemRow)
      : [el('p', 'text-stone-600 text-center py-10', 'Nothing here today. Try another category.')]),
  );
  $('items').scrollTop = 0;
}

// The category on the back of the card, or OFFERS.
const OFFERS = {};
let current = null;

function setFlipped(flipped) {
  $('flipDeck').classList.remove('flip-sway');
  $('flipDeck').classList.toggle('is-flipped', flipped);
  $('frontFace').inert = flipped;
  $('backFace').inert = !flipped;
}

function restartAnimation(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

function markPill(category) {
  for (const pill of $('pills').children) {
    const active = pill.dataset.slug === category?.slug;
    pill.classList.toggle('is-active', active);
    pill.setAttribute('aria-pressed', active);
    if (active) {
      const row = $('pills');
      row.scrollTo({ left: pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
}

function openSheet(sheet) {
  const alreadyOpen = $('flipDeck').classList.contains('is-flipped');
  if (alreadyOpen && sheet === current) return;
  current = sheet;
  if (sheet === OFFERS) showOffers();
  else showCategory(sheet);
  markPill(sheet);
  if (alreadyOpen) {
    restartAnimation($('flipDeck'), 'flip-sway');
    restartAnimation($('page'), 'page-turn-animation');
  } else {
    setFlipped(true);
  }
}

showShop();
showOpenState();
setInterval(showOpenState, 30_000);
showOffer();

$('offer').addEventListener('click', () => openSheet(OFFERS));
$('backButton').addEventListener('click', () => {
  setFlipped(false);
  markPill(null);
  const opener = current === OFFERS ? $('offer') : $('tiles').children[categories.indexOf(current)];
  opener?.focus({ preventScroll: true, focusVisible: false });
});

setFlipped(false);
if (categories.length) {
  buildCategories();
  // A link such as /#coffee opens that category straight away. The QR code opens the tiles.
  const linked = categories.find((c) => c.slug === location.hash.slice(1));
  if (linked) openSheet(linked);
} else {
  $('tiles').className = 'flex-1 flex items-center justify-center text-center';
  $('tiles').append(el('p', 'text-sm font-semibold text-charcoal', 'The menu is being updated. Please ask at the counter.'));
}
