import { ICONS } from './icons.js';

const $ = (id) => document.getElementById(id);
const PLACEHOLDER_PHONE = '910000000000';

let data = null;
let selectedId = null;

// ---------- helpers ----------

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'className' || typeof value === 'boolean') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

// Icon markup is our own file, never typed text, so innerHTML is safe here.
function icon(name) {
  const holder = document.createElement('div');
  holder.innerHTML = `<svg fill="none" viewBox="0 0 64 64" aria-hidden="true">${ICONS[name].tile}</svg>`;
  return holder.firstChild;
}

class ApiError extends Error {}

async function api(method, path, body) {
  const isFile = body instanceof Blob;
  let response;
  try {
    response = await fetch(`/api/admin${path}`, {
      method,
      headers: body ? { 'Content-Type': isFile ? body.type : 'application/json' } : {},
      body: body && (isFile ? body : JSON.stringify(body)),
    });
  } catch {
    throw new ApiError('Could not reach the menu server. Check that it is running, then try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (response.ok) return result;
  if (response.status === 401 && path !== '/login') showGate(false);
  throw new ApiError(result.error ?? 'Something went wrong. Try again.');
}

let toastTimer;
function toast(message, isError = false) {
  const box = $('toast');
  clearTimeout(toastTimer);
  // Re-opening puts the message above any dialog that is open.
  if (box.matches(':popover-open')) box.hidePopover();
  box.className = `toast ${isError ? 'is-error' : ''}`;
  box.showPopover();
  box.textContent = message;
  toastTimer = setTimeout(() => box.hidePopover(), isError ? 6000 : 2500);
}

function onSubmit(form, handler) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = form.querySelector('.form-error');
    const button = form.querySelector('[type=submit]');
    error.textContent = '';
    button.disabled = true;
    try {
      await handler(form.elements);
    } catch (err) {
      error.textContent = err.message;
      if (!(err instanceof ApiError)) console.error(err);
    } finally {
      button.disabled = false;
    }
  });
}

function confirmDelete(title, text) {
  const dialog = $('confirmDialog');
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  dialog.returnValue = 'no';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

function clock(time) {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? 'AM' : 'PM'}`;
}

// ---------- loading and drawing ----------

async function refresh() {
  data = await api('GET', '/data');
  if (!data.categories.some((c) => c.id === selectedId)) selectedId = data.categories[0]?.id ?? null;
  draw();
}

function draw() {
  const focusKey = document.activeElement?.dataset?.key;
  drawCategories();
  drawItems();
  drawShared();
  drawPreview();
  if (focusKey) {
    const target = document.querySelector(`[data-key="${focusKey}"]`);
    (target?.disabled ? target.parentElement.querySelector('button:not(:disabled)') : target)?.focus({ preventScroll: true });
  }
}

function drawCategories() {
  const list = $('categoryList');
  list.replaceChildren(
    ...data.categories.map((category) => {
      const button = el(
        'button',
        {
          type: 'button',
          className: 'category-btn',
          'data-key': `category-${category.id}`,
          onclick: () => {
            selectedId = category.id;
            draw();
          },
        },
        icon(category.icon),
        category.name,
        el('small', {}, category.visible ? String(category.items.length) : 'Hidden'),
      );
      if (category.id === selectedId) button.setAttribute('aria-current', 'true');
      return button;
    }),
  );
  const active = list.querySelector('[aria-current]');
  if (active) list.scrollLeft = active.offsetLeft - 60;
}

function orderButtons(label, key, index, count, move) {
  const button = (direction, arrow, disabled) =>
    el(
      'button',
      {
        type: 'button',
        className: 'order-btn',
        disabled,
        'data-key': `${key}-${direction}`,
        'aria-label': `Move ${label} ${direction}`,
        onclick: () => move(direction === 'up' ? -1 : 1),
      },
      arrow,
    );
  return el('div', { className: 'order' }, button('up', '↑', index === 0), button('down', '↓', index === count - 1));
}

function swapped(list, index, step) {
  const ids = list.map((entry) => entry.id);
  [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
  return ids;
}

async function save(action, message) {
  try {
    await action();
    if (message) toast(message);
    await refresh();
  } catch (err) {
    toast(err.message, true);
    // Put the screen back to what is really saved.
    if (data && !$('app').hidden) draw();
  }
}

function drawItems() {
  const panel = $('itemsPanel');
  const category = data.categories.find((c) => c.id === selectedId);
  if (!category) {
    panel.replaceChildren(
      el(
        'div',
        { className: 'empty' },
        el('h2', {}, 'No categories yet'),
        el('p', {}, 'Use Add category to start the menu. Until then customers see a short notice.'),
      ),
    );
    return;
  }

  const index = data.categories.indexOf(category);
  const head = el(
    'div',
    { className: 'panel-head' },
    el(
      'div',
      {},
      el('h2', {}, category.name),
      el('p', {}, category.visible ? 'Change a price, then tap outside the box to save it.' : 'Customers cannot see this category.'),
    ),
    el(
      'div',
      { className: 'row' },
      orderButtons(`${category.name} category`, 'category-order', index, data.categories.length, (step) =>
        save(() => api('PUT', '/categories/order', { ids: swapped(data.categories, index, step) }), `${category.name} moved`),
      ),
      el(
        'button',
        { type: 'button', className: 'btn', 'data-key': 'edit-category', onclick: () => openCategoryDialog(category) },
        'Edit category',
      ),
      el(
        'button',
        { type: 'button', className: 'btn btn-main', 'data-key': 'add-item', onclick: () => openItemDialog(null) },
        'Add item',
      ),
    ),
  );

  const rows = category.items.length
    ? category.items.map((item, i) => itemRow(category, item, i))
    : [el('div', { className: 'empty' }, el('p', {}, `${category.name} has no items. Use Add item to put the first one on the menu.`))];
  panel.replaceChildren(head, ...rows);
}

function itemRow(category, item, index) {
  const tags = [item.highlight && 'Highlighted', !item.visible && 'Hidden'].filter(Boolean).join(', ');

  const price = el('input', {
    type: 'number',
    inputmode: 'numeric',
    min: '0',
    max: '99999',
    step: '1',
    value: String(item.price),
    'aria-label': `Price of ${item.name}`,
    'data-key': `price-${item.id}`,
    onchange: () => {
      const value = price.valueAsNumber;
      if (!Number.isInteger(value) || value < 0 || value > 99999) {
        price.value = item.price;
        toast('The price must be a whole number of rupees.', true);
        return;
      }
      patchItem({ price: value }, `${item.name} is now ₹${value}`);
    },
    onkeydown: (event) => {
      if (event.key === 'Escape') price.value = item.price;
    },
  });

  const soldOut = el('input', {
    type: 'checkbox',
    checked: item.soldOut,
    'aria-label': `${item.name} is sold out`,
    'data-key': `sold-${item.id}`,
    onchange: () => {
      const value = soldOut.checked;
      patchItem({ soldOut: value }, value ? `${item.name} marked sold out` : `${item.name} is available again`);
    },
  });

  // Updates this row only. Redrawing the list here would wipe a price being typed in the next row.
  async function patchItem(change, message) {
    try {
      Object.assign(item, await api('PATCH', `/items/${item.id}`, change));
      toast(message);
      drawPreview();
    } catch (err) {
      if ('price' in change) price.value = item.price;
      else soldOut.checked = item.soldOut;
      toast(err.message, true);
    }
    row.classList.toggle('is-sold-out', item.soldOut);
  }

  const row = el(
    'div',
    { className: `item ${item.soldOut ? 'is-sold-out' : ''} ${item.visible ? '' : 'is-hidden'}` },
    orderButtons(item.name, `item-${item.id}`, index, category.items.length, (step) =>
      save(() => api('PUT', `/categories/${category.id}/order`, { ids: swapped(category.items, index, step) })),
    ),
    el(
      'div',
      { className: 'item-name' },
      el('span', { className: `diet ${item.veg ? '' : 'diet-nonveg'}`, role: 'img', 'aria-label': item.veg ? 'Veg' : 'Non-veg' }),
      el('span', { className: 'item-title' }, item.name),
      ...(tags ? [el('span', { className: 'tag' }, tags)] : []),
    ),
    el('div', { className: 'price' }, price),
    el('label', { className: 'check sold-out' }, soldOut, 'Sold out'),
    el(
      'button',
      {
        type: 'button',
        className: 'btn item-edit',
        'aria-label': `Edit ${item.name}`,
        'data-key': `edit-${item.id}`,
        onclick: () => openItemDialog(item),
      },
      'Edit',
    ),
  );
  return row;
}

function drawShared() {
  const logo = `/logo?v=${data.logoVersion}`;
  for (const id of ['topLogo', 'logoPreview', 'cardLogo']) {
    if ($(id).getAttribute('src') !== logo) $(id).src = logo;
  }
  $('logoReset').hidden = data.logoVersion === 0;
  $('phoneNotice').hidden = data.settings.phone.replace(/\D/g, '') !== PLACEHOLDER_PHONE;

  const { url, kind } = data.menuUrl;
  const { hostname } = new URL(url);
  const onlyThisPc = kind === 'local' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const onlyWifi = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);
  $('qrLink').textContent = url;
  $('qrLink').href = url;
  const qr = `/api/admin/qr.svg?for=${encodeURIComponent(url)}`;
  if ($('qrImage').getAttribute('src') !== qr) $('qrImage').src = qr;
  $('cardHours').textContent = `${clock(data.settings.openTime)} to ${clock(data.settings.closeTime)} daily`;
  $('qrWarning').hidden = !onlyThisPc && !onlyWifi;
  $('qrWarning').textContent = onlyThisPc
    ? 'This address only opens on this computer. Put the menu online before you print cards.'
    : 'For testing only. This address works on phones joined to the same Wi-Fi while this computer is on. Put the menu online before you print cards for customers.';
}

function drawPreview() {
  const frame = $('preview');
  if (!data || frame.offsetParent === null) return;
  const slug = data.categories.find((c) => c.id === selectedId)?.slug ?? '';
  // replace() keeps preview reloads out of the Back button's history.
  frame.contentWindow.location.replace(`/?preview=${Date.now()}#${slug}`);
}

function fillForm(form, values) {
  for (const input of form.elements) {
    if (!(input.name in values)) continue;
    if (input.type === 'checkbox') input.checked = values[input.name];
    else input.value = values[input.name];
  }
}

// ---------- item and category dialogs ----------

let editingItem = null;
let editingCategory = null;

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

function openItemDialog(item) {
  editingItem = item;
  const form = $('itemForm');
  form.querySelector('.form-error').textContent = '';
  $('itemDialogTitle').textContent = item ? `Edit ${item.name}` : 'Add item';
  form.elements.categoryId.replaceChildren(...data.categories.map((c) => el('option', { value: String(c.id) }, c.name)));
  const { veg, ...rest } = item ?? {
    name: '', price: '', categoryId: selectedId, veg: true, highlight: false, soldOut: false, visible: true,
  };
  fillForm(form, rest);
  form.elements.veg.value = veg ? 'yes' : 'no';
  form.querySelector('[data-delete]').hidden = !item;
  $('itemDialog').showModal();
}

onSubmit($('itemForm'), async (f) => {
  const body = {
    name: f.name.value,
    price: f.price.valueAsNumber,
    categoryId: Number(f.categoryId.value),
    veg: f.veg.value === 'yes',
    highlight: f.highlight.checked,
    soldOut: f.soldOut.checked,
    visible: f.visible.checked,
  };
  const saved = editingItem ? await api('PATCH', `/items/${editingItem.id}`, body) : await api('POST', '/items', body);
  selectedId = saved.categoryId;
  $('itemDialog').close();
  toast(`${saved.name} saved`);
  await refresh();
});

$('itemForm').querySelector('[data-delete]').addEventListener('click', async () => {
  const item = editingItem;
  const text = 'It will be gone for good. If it may come back, choose Sold out or untick Show on menu instead.';
  if (!(await confirmDelete(`Delete ${item.name}?`, text))) return;
  $('itemDialog').close();
  await save(() => api('DELETE', `/items/${item.id}`), `${item.name} deleted`);
});

$('iconChoices').append(
  ...Object.entries(ICONS).map(([name, { label }]) =>
    el('label', {}, el('input', { type: 'radio', name: 'icon', value: name, className: 'visually-hidden', 'aria-label': label }), icon(name)),
  ),
);

function openCategoryDialog(category) {
  editingCategory = category;
  const form = $('categoryForm');
  form.querySelector('.form-error').textContent = '';
  for (const name of ['title', 'featureTitle']) delete form.elements[name].dataset.typed;
  $('categoryDialogTitle').textContent = category ? `Edit ${category.name}` : 'Add category';
  const { icon: iconName, ...rest } = category ?? {
    name: '', icon: 'tea', title: '', featureTitle: '', featureDesc: '', visible: true,
  };
  fillForm(form, rest);
  form.elements.icon.value = iconName;
  newPhoto = undefined;
  showPhoto(category?.photoVersion ? `/photo/${category.id}?v=${category.photoVersion}` : null);
  form.querySelector('[data-delete]').hidden = !category;
  $('categoryDialog').showModal();
}

// Photo chosen in the open dialog: undefined = unchanged, null = remove it, Blob = new photo. Saved with the category.
let newPhoto;

function showPhoto(src) {
  const image = $('photoPreview');
  if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
  if (src) image.src = src;
  else image.removeAttribute('src');
  image.hidden = !src;
  $('photoEmpty').hidden = !!src;
  $('photoRemove').hidden = !src;
}

// Phone photos are often 5 MB or more. Shrinking them here keeps the menu fast on mobile data.
// Redrawing also drops hidden data such as the place a phone photo was taken.
async function shrinkPhoto(file, maxSide = 1000, background = '#fff') {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError('This picture cannot be opened. Save it as JPG or PNG and try again.');
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
}

$('photoFile').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const error = $('categoryForm').querySelector('.form-error');
  error.textContent = '';
  try {
    newPhoto = await shrinkPhoto(file);
    showPhoto(URL.createObjectURL(newPhoto));
  } catch (err) {
    error.textContent = err.message;
  } finally {
    event.target.value = '';
  }
});
$('photoRemove').addEventListener('click', () => {
  newPhoto = null;
  showPhoto(null);
});

// New categories get their headings from the name until the owner types their own.
$('categoryForm').elements.name.addEventListener('input', (event) => {
  if (editingCategory) return;
  const { title, featureTitle } = $('categoryForm').elements;
  const name = event.target.value.trim();
  if (!title.dataset.typed) title.value = name && `${name.toUpperCase()} MENU CATALOG`;
  if (!featureTitle.dataset.typed) featureTitle.value = name;
});
for (const name of ['title', 'featureTitle']) {
  $('categoryForm').elements[name].addEventListener('input', (event) => {
    event.target.dataset.typed = 'yes';
  });
}

$('addCategory').addEventListener('click', () => openCategoryDialog(null));

onSubmit($('categoryForm'), async (f) => {
  const body = {
    name: f.name.value,
    icon: f.icon.value,
    title: f.title.value,
    featureTitle: f.featureTitle.value,
    featureDesc: f.featureDesc.value,
    visible: f.visible.checked,
  };
  const saved = editingCategory ? await api('PUT', `/categories/${editingCategory.id}`, body) : await api('POST', '/categories', body);
  selectedId = saved.id;
  // If the photo fails, saving again must update this category, not add a second one.
  editingCategory ??= { ...saved, items: [], photoVersion: 0 };
  if (newPhoto) await api('PUT', `/categories/${saved.id}/photo`, newPhoto);
  else if (newPhoto === null) await api('DELETE', `/categories/${saved.id}/photo`);
  $('categoryDialog').close();
  toast(`${saved.name} saved`);
  await refresh();
});

$('categoryForm').querySelector('[data-delete]').addEventListener('click', async () => {
  const category = editingCategory;
  const count = category.items.length;
  const items = count ? `This also deletes its ${count} ${count === 1 ? 'item' : 'items'}. ` : '';
  const text = `${items}It cannot be undone. To take it off the menu for now, untick Show on menu instead.`;
  if (!(await confirmDelete(`Delete ${category.name}?`, text))) return;
  $('categoryDialog').close();
  await save(() => api('DELETE', `/categories/${category.id}`), `${category.name} deleted`);
});

// ---------- offer, shop, logo, password, QR ----------

const MAX_OFFERS = 10;

const readOffers = () =>
  [...$('offerList').children].map((row) => {
    const [text, price, extra] = row.querySelectorAll('input');
    return { text: text.value, price: price.valueAsNumber, extra: extra.value };
  });

// Nothing here is saved until Save offers is pressed.
function drawOffers(offers) {
  const redraw = (change) => {
    const list = readOffers();
    change(list);
    drawOffers(list);
  };
  $('offerList').replaceChildren(
    ...offers.map((offer, index) => {
      const name = `Offer ${index + 1}`;
      return el(
        'fieldset',
        { className: 'offer-row' },
        el('legend', {}, name),
        el('label', { className: 'field' }, 'What is on offer', el('input', { maxlength: '80', required: true, value: offer.text })),
        el(
          'div',
          { className: 'field-pair' },
          el(
            'label',
            { className: 'field' },
            'Price in rupees',
            el('input', {
              type: 'number', inputmode: 'numeric', min: '0', max: '99999', step: '1', required: true,
              value: Number.isNaN(offer.price) ? '' : String(offer.price),
            }),
            el('small', {}, 'Enter 0 to leave the price out.'),
          ),
          el(
            'label',
            { className: 'field' },
            'Extra note',
            el('input', { maxlength: '20', value: offer.extra }),
            el('small', {}, 'Optional, such as +₹20 Cheese.'),
          ),
        ),
        el(
          'div',
          { className: 'row' },
          orderButtons(name, `offer-${index}`, index, offers.length, (step) => {
            redraw((list) => list.splice(index + step, 0, ...list.splice(index, 1)));
            $('offerList').children[index + step].querySelector('.order-btn:not(:disabled)').focus();
          }),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-danger',
              hidden: offers.length === 1,
              'aria-label': `Remove offer ${index + 1}`,
              onclick: () => {
                redraw((list) => list.splice(index, 1));
                $('addOffer').focus();
              },
            },
            'Remove',
          ),
        ),
      );
    }),
  );
  $('addOffer').hidden = offers.length >= MAX_OFFERS;
}

$('addOffer').addEventListener('click', () => {
  drawOffers([...readOffers(), { text: '', price: NaN, extra: '' }]);
  $('offerList').lastElementChild.querySelector('input').focus();
});

onSubmit($('offerForm'), async (f) => {
  await api('PUT', '/settings', {
    offerEnabled: f.offerEnabled.checked,
    offerLabel: f.offerLabel.value,
    offers: readOffers(),
  });
  toast('Offers saved');
  await refresh();
});

onSubmit($('shopForm'), async (f) => {
  await api('PUT', '/settings', {
    shopName: f.shopName.value,
    phone: f.phone.value,
    openTime: f.openTime.value,
    closeTime: f.closeTime.value,
  });
  toast('Shop details saved');
  await refresh();
});

$('logoFile').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  $('logoError').textContent = '';
  try {
    if (!file.type.startsWith('image/')) throw new ApiError('Choose a JPG, PNG or WebP picture.');
    if (file.size > 3 * 1024 * 1024) throw new ApiError('That file is too big. Use a picture under 3 MB.');
    await api('PUT', '/logo', await shrinkPhoto(file, 1600, '#000'));
    toast('Logo changed');
    await refresh();
  } catch (err) {
    $('logoError').textContent = err.message;
  } finally {
    event.target.value = '';
  }
});
$('logoReset').addEventListener('click', () => save(() => api('DELETE', '/logo'), 'Original logo is back'));

onSubmit($('passwordForm'), async (f) => {
  await api('PUT', '/password', { current: f.current.value, password: f.password.value });
  $('passwordForm').reset();
  toast('Password changed');
});

onSubmit($('urlForm'), async (f) => {
  await api('PUT', '/settings', { publicUrl: f.publicUrl.value });
  toast('Address saved. The QR code is updated.');
  await refresh();
});

$('printCard').addEventListener('click', () => window.print());

// ---------- login and navigation ----------

function showGate(needsSetup) {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  $('app').hidden = true;
  $('gate').hidden = false;
  $('setupForm').hidden = !needsSetup;
  $('loginForm').hidden = needsSetup;
  const code = location.hash.match(/^#setup=(\w+)/)?.[1];
  if (needsSetup && code) $('setupForm').elements.code.value = code;
  (needsSetup ? $('setupForm').elements[code ? 'password' : 'code'] : $('loginForm').elements.password).focus();
}

async function showApp() {
  $('gate').hidden = true;
  $('app').hidden = false;
  showTab();
  await refresh();
  for (const id of ['offerForm', 'shopForm', 'urlForm']) fillForm($(id), data.settings);
  drawOffers(data.settings.offers);
}

function showTab() {
  if ($('app').hidden) return;
  const tab = ['menu', 'shop', 'qr'].find((name) => location.hash === `#${name}`) ?? 'menu';
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== `view-${tab}`;
  for (const link of document.querySelectorAll('.tabs a')) {
    if (link.hash === `#${tab}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  scrollTo(0, 0);
  drawPreview();
}
addEventListener('hashchange', showTab);

onSubmit($('loginForm'), async (f) => {
  await api('POST', '/login', { password: f.password.value });
  $('loginForm').reset();
  await showApp();
});

onSubmit($('setupForm'), async (f) => {
  if (f.password.value !== f.repeat.value) throw new ApiError('The two passwords are not the same.');
  await api('POST', '/setup', { code: f.code.value, password: f.password.value });
  $('setupForm').reset();
  history.replaceState(null, '', '/admin#menu');
  await showApp();
});

$('logout').addEventListener('click', async () => {
  try {
    await api('POST', '/logout');
    showGate(false);
  } catch (err) {
    toast(err.message, true);
  }
});

async function start() {
  $('loadError').hidden = true;
  try {
    const { needsSetup, loggedIn } = await api('GET', '/status');
    if (loggedIn) await showApp();
    else showGate(needsSetup);
  } catch (err) {
    console.error(err);
    $('app').hidden = true;
    $('loadError').hidden = false;
  }
}
$('retry').addEventListener('click', start);
start();
