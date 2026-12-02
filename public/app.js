const $ = (selector, root = document) => root.querySelector(selector);
const main = $('#main');
const modal = $('#modal');
modal.className = 'dialog';
const route = location.pathname;
const params = new URLSearchParams(location.search);
const statuses = {
  received: 'Order received', preparing: 'Preparing', ready: 'Ready to serve',
  served: 'Served', cancelled: 'Cancelled',
};
const kitchenStages = ['received', 'preparing', 'ready'];
const nextAction = { received: ['preparing', 'Start preparing'], preparing: ['ready', 'Mark ready'], ready: ['served', 'Mark served'] };
const demoPasswords = { owner: 'SaffronOwner24!', staff: 'EmberKitchen24!' };
const photos = { '': 'No photo', paneer: 'Paneer tikka', pizza: 'Mushroom pizza', latte: 'Spanish latte', brownie: 'Chocolate brownie' };
const iconPaths = {
  cutlery: '<path d="M4 3v5a2 2 0 0 0 4 0V3M6 10v11m12-18c-2 2-3 4-3 7h4m0-7v18"/>',
  bag: '<path d="M5 8h14l1 12H4L5 8Zm3 2V7a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.1"/><path d="m16 16 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  table: '<path d="M3 11h18M5 11v8m14-8v8M6 8h12l2 3H4l2-3Z"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  cup: '<path d="M4 7h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V7Zm13 1h2a2 2 0 1 1 0 4h-2M3 21h17M8 3v1m5-1v1"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="m10 3-.5 2.4-2.2 1.2L5 5.9 3 9.4l1.7 1.6v2L3 14.6 5 18l2.3-.6 2.2 1.2.5 2.4h4l.5-2.4 2.2-1.2 2.3.6 2-3.4-1.7-1.6v-2l1.7-1.6-2-3.5-2.3.7-2.2-1.2L14 3z"/>',
  qr: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zm7 0v3m-7 4h3m4-1v1"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name] ?? iconPaths.cutlery}</svg>`;
const escapeMap = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => escapeMap[character]);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const inr = value => money.format(value / 100);
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const labeledTable = label => /^table\b/i.test(label) ? label : `Table ${label}`;
const markupStatus = status => `<span class="status ${status}">${statuses[status] ?? status}</span>`;
const selected = (condition, attribute = 'selected') => condition ? attribute : '';
const getStored = key => { try { return localStorage.getItem(key); } catch { return null; } };
const setStored = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ } };
const parseStored = (key, fallback) => { try { return JSON.parse(getStored(key)) ?? fallback; } catch { return fallback; } };
const hrefFor = id => id ? `/?table=${encodeURIComponent(id)}` : '/';
const trackingHref = id => `/track?order=${encodeURIComponent(id)}`;
const st = {
  brand: 'Saffron & Ember', food: [], venue: null, table: null, demo: false,
  category: 'all', search: '', cart: {}, note: '', key: '', ordering: false, role: null, adminTab: 'overview',
  online: true, admin: null, kitchen: null,
};

let toastTimer;
function toast(message) {
  const target = $('#toast');
  target.textContent = message;
  target.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => target.hidePopover(), 3400);
}

async function api(path, method = 'GET', data) {
  const response = await fetch(`/api${path}`, { method, cache: 'no-store',
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'The connection is unavailable. Try again.'), { status: response.status });
  return result;
}

function chrome() {
  document.title = `${st.brand} · ${({'/admin':'Owner dashboard', '/staff':'Kitchen', '/track':'Order tracking'})[route] ?? 'Digital Menu'}`;
  const guestLink = hrefFor(st.table?.id || getStored('yw-last-table'));
  const customer = route === '/';
  const team = route === '/admin' || route === '/staff';
  const current = path => route === path ? 'aria-current="page"' : '';
  const tracking = getStored('yw-recent');
  $('#header').innerHTML = `<div class="shell header-inner">
    <a class="brand" href="${esc(guestLink)}"><span class="brand-icon"><img src="/assets/flame.svg" alt=""></span><span>${esc(st.brand)}</span></a>
    <nav class="header-nav" aria-label="Main navigation">
      <a href="${esc(guestLink)}" ${current('/')} class="optional">Menu</a>
      ${tracking ? `<a href="${trackingHref(tracking)}" aria-label="Track order" ${current('/track')}>${icon('receipt')} <span class="optional">Track order</span></a>` : ''}
      ${team ? `<a href="/staff" ${current('/staff')}>Kitchen</a><a href="/admin" ${current('/admin')}>Owner</a>
        ${st.role ? '<button class="text-button" data-action="logout">Sign out</button>' : ''}` : ''}
      ${customer && st.table ? `<span class="divider"></span><span class="dining-tag">${icon('table')} ${esc(labeledTable(st.table.label))}</span>` : ''}
    </nav>
  </div>`;
  $('#footer').innerHTML = `<div class="shell footer-inner">
    <p><strong>${esc(st.brand)}</strong>${st.venue?.location ? ` · ${esc(st.venue.location)}` : ''}</p>
    <div class="footer-links"><a href="/staff">Staff access</a><a href="/admin">Owner access</a></div>
    <p>Powered by <strong>YourWeb</strong></p>
  </div>`;
}

const menuPath = () => `/menu${params.has('table') ? `?table=${encodeURIComponent(params.get('table'))}` : ''}`;
const cartStore = () => `yw-cart:${st.table?.id ?? 'browse'}`;
const menuIndex = () => new Map(st.food.map(item => [item.id, item]));
const canOrder = () => Boolean(st.venue?.accepting && st.table?.active);
const lastItemSeen = new Map();

function recoverCart() {
  const saved = parseStored(cartStore(), {});
  st.cart = saved.items && typeof saved.items === 'object' && !Array.isArray(saved.items) ? saved.items : {};
  st.note = typeof saved.note === 'string' ? saved.note : '';
  st.key = typeof saved.key === 'string' ? saved.key : '';
}

function persistCart() {
  setStored(cartStore(), JSON.stringify({ items: st.cart, note: st.note, key: st.key }));
}

function hydrateMenu(response) {
  st.venue = response.venue;
  st.brand = response.venue.name;
  st.table = response.table;
  st.demo = response.demo;
  st.food = response.items;
  if (st.table?.active) setStored('yw-last-table', st.table.id);
}

function cartItems() {
  const indexed = menuIndex();
  return Object.entries(st.cart).flatMap(([id, quantity]) => indexed.has(id) && Number.isInteger(quantity) && quantity > 0 ? [{ ...indexed.get(id), quantity }] : []);
}

function recount() {
  let changed = false;
  for (const id of Object.keys(st.cart)) {
    const item = st.food.find(entry => entry.id === id);
    if (!item?.available) {
      delete st.cart[id];
      changed = true;
    }
  }
  if (changed) {
    st.key = '';
    persistCart();
  }
  return changed;
}

function buildCustomer() {
  const [head, ...tail] = st.venue.hero_title.split('\n');
  main.innerHTML = `<section class="hero" aria-labelledby="hero-title"><div class="hero-inner">
    ${st.venue.location ? `<p class="hero-kicker">${esc(st.venue.location)}</p>` : ''}
    <h1 id="hero-title">${esc(head)}${tail.length ? `<br><em>${esc(tail.join('\n'))}</em>` : ''}</h1>
    ${st.venue.intro ? `<p class="hero-description">${esc(st.venue.intro)}</p>` : ''}
  </div></section>
  <div class="workspace">
    <section aria-labelledby="menu-title">
      <div class="menu-heading"><div><h2 class="title" id="menu-title">Explore the menu</h2>
        <p>${canOrder() ? 'Pick your favourites and order straight to your table.' : 'Browse dishes, descriptions and prices.'}</p></div>
        <label class="search">${icon('search')}<input type="search" id="search" autocomplete="off" placeholder="Search the menu" aria-label="Search the menu" value="${esc(st.search)}"></label>
      </div>
      <div class="filters" id="filters" aria-label="Filter by category"></div>
      <div id="menu-feedback"></div>
      <div id="dish-list"></div>
    </section>
    <aside class="cart panel" id="cart" tabindex="-1" aria-labelledby="cart-title"></aside>
  </div>`;
  renderMenu();
  renderCart();
}

function renderMenu() {
  const categories = [...new Set(st.food.map(item => item.category))];
  if (!categories.includes(st.category)) st.category = 'all';
  const filters = [['all','All items','grid'], ...categories.map(category => [category, category, category.toLowerCase().includes('coffee') ? 'cup' : 'cutlery'])];
  const filterHtml = filters.map(([value, label, symbol]) => `<button class="filter" type="button" data-action="filter" data-id="${esc(value)}" aria-pressed="${st.category === value}">${icon(symbol)}${esc(label)}</button>`).join('');
  const filterRegion = $('#filters');
  if (filterRegion.innerHTML !== filterHtml && !filterRegion.contains(document.activeElement)) filterRegion.innerHTML = filterHtml;
  else for (const button of filterRegion.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.id === st.category));

  const filter = st.search.toLowerCase().trim();
  const visible = st.food.filter(item => (st.category === 'all' || st.category === item.category) &&
    [item.name, item.category, item.description].join(' ').toLowerCase().includes(filter));
  $('#menu-feedback').innerHTML = canOrder() ? '' : `<p class="notice">${!st.venue.accepting ? 'Ordering is paused. Please speak to a member of staff.' : st.table ? 'This table is inactive. Ask staff for a current table QR.' : params.has('table') ? 'This table QR is unavailable. Ask staff for a current QR.' : 'Scan the QR on your table to place an order.'}</p>`;
  $('#dish-list').innerHTML = visible.length ? `<div class="dish-grid">${visible.map(dishCard).join('')}</div>` : `<p class="empty-results">${filter ? 'No dishes match that search.' : 'No menu items yet.'}</p>`;
}

function dishCard(item) {
  const unavailable = !item.available;
  const source = item.image.startsWith('https://') ? item.image : `/assets/${item.image}.webp`;
  return `<article class="dish">
    <div class="dish-visual">
      ${item.image ? `<img src="${esc(source)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('cutlery')}
      ${unavailable || item.popular ? `<span class="badge">${unavailable ? 'Sold out' : 'Popular'}</span>` : ''}
    </div>
    <div class="dish-body">
      <h3 class="dish-name"><span class="diet ${item.vegetarian ? '' : 'meat'}" role="img" aria-label="${item.vegetarian ? 'Vegetarian' : 'Non-vegetarian'}"></span>${esc(item.name)}</h3>
      <p>${esc(item.description)}</p>
      <div class="dish-bottom"><strong class="price">${inr(item.price)}</strong>
        <button class="btn soft compact" type="button" data-action="add" data-id="${esc(item.id)}" aria-label="Add ${esc(item.name)}" ${selected(unavailable || !canOrder(), 'disabled')}>${icon('plus')} Add</button>
      </div>
    </div>
  </article>`;
}

function renderCart(focusControl) {
  const items = cartItems();
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  $('#cart').innerHTML = `<div class="cart-head">${icon('bag')}<h2 id="cart-title">Your order</h2>
    ${st.table ? `<span class="dining-tag">${esc(labeledTable(st.table.label))}</span>` : ''}</div>
    ${items.length ? `<div class="cart-rows">${items.map(item => `<div class="cart-row">
      <div><strong>${esc(item.name)}</strong><small>${inr(item.price * item.quantity)}</small></div>
      <div class="stepper"><button type="button" data-action="minus" data-id="${esc(item.id)}" aria-label="Remove one ${esc(item.name)}">${icon('minus')}</button>
      <span>${item.quantity}</span><button type="button" data-action="plus" data-id="${esc(item.id)}" aria-label="Add one ${esc(item.name)}" ${selected(item.quantity >= 20,'disabled')}>${icon('plus')}</button></div>
    </div>`).join('')}</div>
    <div class="cart-note"><label for="order-note">Kitchen note (optional)
      <textarea id="order-note" maxlength="250" rows="2" placeholder="For example, no onions">${esc(st.note)}</textarea></label></div>`
    : `<div class="cart-empty"><span class="empty-icon">${icon('bag')}</span><strong>Your order is empty</strong><p>Add something from the menu to get started.</p></div>`}
    <div class="total"><strong>Total</strong><strong>${inr(total)}</strong></div>
    <button class="btn block" type="button" data-action="order" ${selected(!count || !canOrder() || st.ordering,'disabled')}>${st.ordering ? 'Sending your order…' : 'Place order'}</button>
    <p class="cart-caption">${icon('cutlery')} Pay at the restaurant.</p>`;
  $('#mobile-cart').innerHTML = count ? `<a class="btn" href="#cart">${icon('bag')} View order · ${count} ${count === 1 ? 'item' : 'items'} <strong>${inr(total)}</strong></a>` : '';
  if (focusControl) {
    const replacement = [...$('#cart').querySelectorAll('[data-action]')].find(button => button.dataset.action === focusControl.action && button.dataset.id === focusControl.id);
    replacement?.focus();
  }
}

function updateCart(id, delta, action) {
  if (st.ordering) return;
  const item = menuIndex().get(id);
  if (delta > 0 && (!item?.available || !canOrder())) return;
  if (delta > 0 && Object.keys(st.cart).length >= 24 && !st.cart[id]) return toast('Place this order before adding more dishes.');
  const amount = Math.max(0, Math.min(20, (st.cart[id] || 0) + delta));
  if (amount) st.cart[id] = amount;
  else delete st.cart[id];
  st.key = '';
  persistCart();
  renderCart(action === 'add' ? null : { action, id });
  if (action === 'add') toast(`${item.name} added`);
}

function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

async function submitOrder() {
  if (st.ordering || !canOrder() || !cartItems().length) return;
  st.key ||= uuid();
  persistCart();
  st.ordering = true;
  const note = $('#order-note');
  if (note) note.disabled = true;
  renderCart();
  try {
    const result = await api('/orders', 'POST', { table: st.table.id, request_key: st.key,
      items: cartItems().map(({id,quantity,revision}) => ({ id, quantity, revision })), note: st.note });
    setStored('yw-recent', result.token);
    st.cart = {}; st.key = ''; st.note = ''; persistCart();
    location.assign(trackingHref(result.token));
  } catch (error) {
    toast(error.message);
    if (error.status === 409) {
      st.key = '';
      persistCart();
      await checkMenu(true);
    }
  } finally {
    st.ordering = false;
    renderCart();
  }
}

let menuLock = false;
async function checkMenu(force = false) {
  if (menuLock || (!force && (document.hidden || st.ordering))) return;
  menuLock = true;
  try {
    const fresh = await api(menuPath());
    const change = JSON.stringify([st.food, st.venue, st.table]) !== JSON.stringify([fresh.items, fresh.venue, fresh.table]);
    if ((!change || st.ordering) && !force) return;
    const recentState = JSON.stringify([st.venue.name, st.venue.location, st.venue.hero_title, st.venue.intro, st.venue.accepting, st.table?.label, st.table?.active]);
    for (const id of Object.keys(st.cart)) lastItemSeen.set(id, st.food.find(item => item.id === id));
    hydrateMenu(fresh);
    const removed = recount();
    const priceChanged = cartItems().some(item => lastItemSeen.get(item.id)?.price !== item.price);
    lastItemSeen.clear();
    const nextState = JSON.stringify([st.venue.name, st.venue.location, st.venue.hero_title, st.venue.intro, st.venue.accepting, st.table?.label, st.table?.active]);
    if (recentState !== nextState) { chrome(); buildCustomer(); }
    else {
      renderMenu();
      if (removed || priceChanged || force) renderCart();
    }
    if (removed || priceChanged) toast('The menu changed. Review your updated order.');
  } catch {
    if (force) toast('Menu refresh failed. Try again shortly.');
  } finally {
    menuLock = false;
  }
}

function renderLogin() {
  const role = route === '/admin' ? 'owner' : 'staff';
  main.innerHTML = `<div class="page"><section class="login panel">
    <h1 class="title">${role === 'owner' ? 'Owner sign-in' : 'Kitchen sign-in'}</h1>
    <p class="muted">${st.role ? 'Sign in as the owner to manage this restaurant.' : 'Enter your restaurant password to continue.'}</p>
    <form id="login-form" class="form-grid" data-role="${role}">
      <label>${role === 'owner' ? 'Owner' : 'Staff'} password<input type="password" name="password" maxlength="256" required autocomplete="current-password"></label>
      <p class="form-error" role="alert"></p><button class="btn block">Sign in</button>
    </form>
    ${st.demo ? `<div class="demo-access"><p><strong>Demo access</strong> · <code>${demoPasswords[role]}</code></p><button class="btn secondary compact" data-action="demo-login">Use demo password</button></div>` : ''}
  </section></div>`;
}

function pageHeading(title, description, side = '') {
  return `<div class="page-heading"><div><h1 class="title">${title}</h1><p>${description}</p></div>${side}</div>`;
}

const live = () => `<span class="live ${st.online ? '' : 'disconnected'}" id="live">${st.online ? 'Live updates' : 'Reconnecting…'}</span>`;
function setConnection(online) {
  if (st.online === online) return;
  st.online = online;
  const status = $('#live');
  if (status) {
    status.textContent = online ? 'Live updates' : 'Reconnecting…';
    status.classList.toggle('disconnected', !online);
  }
}

const orderLines = (items, showPrice) => `<ul class="order-lines">${items.map(item => `<li><span><b>${item.quantity}×</b> ${esc(item.name)}</span>${showPrice ? `<span>${inr(item.price * item.quantity)}</span>` : ''}</li>`).join('')}</ul>`;
const orderCode = order => '#' + order.id.slice(0,6).toUpperCase();
function ticket(order) {
  const [action, label] = nextAction[order.status];
  return `<article class="panel ticket">
    <div class="ticket-meta"><h3>${esc(labeledTable(order.table_label))}</h3><span>${orderCode(order)}</span></div>
    <p class="order-time">${time.format(order.created_at)}</p>
    ${orderLines(order.items, false)}
    ${order.note ? `<p class="ticket-note"><strong>Note</strong> · ${esc(order.note)}</p>` : ''}
    <div class="ticket-actions"><button class="btn" data-action="status" data-id="${order.id}" data-from="${order.status}" data-next="${action}">${label}</button>
      <button class="text-button danger" data-action="cancel" data-id="${order.id}" data-from="${order.status}">Cancel</button></div>
  </article>`;
}

function orderTable(orders) {
  if (!orders.length) return '<p class="empty-results">No orders yet.</p>';
  return `<div class="panel scroll-table"><table class="data-table"><thead><tr><th scope="col">Order</th><th scope="col">Table</th><th scope="col">Placed</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead><tbody>
    ${orders.map(order => `<tr><td><button class="text-button" data-action="order-detail" data-id="${order.id}">${orderCode(order)}</button></td><td>${esc(labeledTable(order.table_label))}</td>
      <td>${time.format(order.created_at)}</td><td>${inr(order.total)}</td><td>${markupStatus(order.status)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function renderKitchen() {
  const { tickets, closed } = st.kitchen;
  main.innerHTML = `<div class="page">${pageHeading('Kitchen display', 'Manage incoming orders from the dining room.', live())}
    <section class="kitchen" aria-label="Active kitchen tickets">
    ${kitchenStages.map((stage, index) => {
      const group = tickets.filter(order => order.status === stage);
      return `<section class="lane"><h2 class="lane-title">${['New orders','Preparing','Ready'][index]} <span>${group.length}</span></h2>
        ${group.length ? group.map(ticket).join('') : '<p class="lane-empty">No tickets here.</p>'}</section>`;
    }).join('')}</section>
    <section class="section"><h2 class="section-title">Recently closed</h2>${orderTable(closed)}</section>
  </div>`;
}

function renderTracker(order) {
  const position = [...kitchenStages, 'served'].indexOf(order.status);
  main.innerHTML = `<div class="page"><section class="tracking panel">
    <div class="track-head"><span class="dining-tag">${icon('table')} ${esc(labeledTable(order.table_label))}</span>${['served','cancelled'].includes(order.status) ? markupStatus(order.status) : live()}</div>
    <h1 class="title">Order ${orderCode(order)}</h1>
    <p class="muted">Placed at ${time.format(order.created_at)}</p>
    ${order.status === 'cancelled' ? '<p class="notice section">The restaurant cancelled this order. Please speak to staff for help.</p>' :
      `<ol class="progress" aria-label="Order progress">${[...kitchenStages, 'served'].map((stage, index) => `<li class="${index < position ? 'complete' : index === position ? 'current' : ''}" ${index === position ? 'aria-current="step"' : ''}>
        <span>${index < position ? icon('check') : index + 1}</span>${statuses[stage]}</li>`).join('')}</ol>`}
    <div class="track-summary"><h2 class="section-title">Order summary</h2>${orderLines(order.items, true)}
      ${order.note ? `<p class="ticket-note"><strong>Note</strong> · ${esc(order.note)}</p>` : ''}
      <div class="total"><strong>Total</strong><strong>${inr(order.total)}</strong></div>
      <a class="btn secondary block" href="${esc(hrefFor(getStored('yw-last-table')))}">Back to menu</a></div>
  </section></div>`;
}

function renderAdmin() {
  const { stats, items, tables, venue, recent } = st.admin;
  const tabs = [['overview','Overview'], ['menu','Menu items'], ['tables','Table QRs'], ['venue','Restaurant settings']];
  const metric = (label, number, description) => `<div class="panel stat"><span>${label}</span><b>${number}</b><span>${description}</span></div>`;
  const dashboard = `<div class="stats">
    ${metric('Orders today', stats.today, 'Placed today · IST')}${metric('Active tickets', stats.active, 'In the kitchen queue')}
    ${metric('Served order value', inr(stats.served_total), 'Orders placed today')}${metric('Active tables', tables.filter(table => table.active).length, 'Ready for QR orders')}
    </div><section class="section"><h2 class="section-title">Recent orders</h2>${orderTable(recent)}</section>`;
  const menu = `<div class="bar"><h2 class="section-title">Manage menu</h2><button class="btn" data-action="edit-item">${icon('plus')} Add menu item</button></div>
    ${items.length ? `<div class="panel scroll-table"><table class="data-table"><thead><tr><th scope="col">Dish</th><th scope="col">Category</th><th scope="col">Price</th><th scope="col">Availability</th><th scope="col">Actions</th></tr></thead><tbody>
    ${items.map(item => `<tr><td><strong>${esc(item.name)}</strong></td><td>${esc(item.category)}</td><td>${inr(item.price)}</td><td>${markupStatus(item.available ? 'Available' : 'Sold out')}</td>
      <td><button class="btn secondary compact" data-action="toggle-item" data-id="${esc(item.id)}">${item.available ? 'Mark sold out' : 'Make available'}</button><button class="btn secondary compact" data-action="edit-item" data-id="${esc(item.id)}">Edit</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty-results">Add your first dish to publish the menu.</p>'}`;
  const tableCards = `<div class="bar"><h2 class="section-title">Table QR codes</h2><button class="btn" data-action="edit-table">${icon('plus')} Add table</button></div>
    ${tables.length ? `<div class="table-grid">${tables.map(table => `<article class="panel table-card"><h3 class="section-title">${esc(labeledTable(table.label))}</h3>
    <span class="status ${table.active ? 'open' : 'paused'}">${table.active ? 'Active' : 'Inactive'}</span><div class="ticket-actions">
    <button class="btn secondary compact" data-action="show-qr" data-id="${table.id}">${icon('qr')} QR code</button><button class="btn secondary compact" data-action="edit-table" data-id="${table.id}">Edit</button></div></article>`).join('')}</div>` : '<p class="empty-results">Add a table to generate its ordering QR code.</p>'}`;
  const settings = `<div class="panel venue-card"><h2 class="section-title">Restaurant profile</h2>
    <p class="muted">${esc(venue.name)}${venue.location ? ` · ${esc(venue.location)}` : ''}</p>
    <div class="dialog-actions"><button class="btn secondary" data-action="edit-venue">${icon('gear')} Edit profile</button></div>
    </div>`;
  main.innerHTML = `<div class="page">
    ${pageHeading('Owner dashboard', 'Manage your restaurant, menu and table ordering.', `<button class="btn ${venue.accepting ? 'secondary' : ''}" data-action="pause-orders">${venue.accepting ? 'Pause orders' : 'Open ordering'}</button>`)}
    <div class="bar"><span class="status ${venue.accepting ? 'open' : 'paused'}">${venue.accepting ? 'Accepting orders' : 'Ordering paused'}</span>${live()}</div>
    <nav class="admin-tabs" aria-label="Dashboard views">${tabs.map(([id,label]) => `<button class="tab" data-action="admin-tab" data-id="${id}" aria-pressed="${st.adminTab === id}">${label}</button>`).join('')}</nav>
    ${({ overview: dashboard, menu, tables: tableCards, venue: settings })[st.adminTab]}
  </div>`;
}

let onModalSubmit;
function openDialog(title, content, handler) {
  onModalSubmit = handler;
  modal.innerHTML = `<div class="dialog-head"><h2 id="dialog-title" class="section-title">${esc(title)}</h2>
    <button class="btn secondary compact" type="button" aria-label="Close dialog" data-action="close-modal">${icon('close')}</button></div>${content}`;
  modal.showModal();
}
const formButtons = label => `<p class="form-error" role="alert"></p><div class="dialog-actions">
  <button class="btn secondary" type="button" data-action="close-modal">Back</button><button class="btn" type="submit">${label}</button></div>`;
const checkbox = (name, label, checked) => `<label><input type="checkbox" name="${name}" ${selected(checked, 'checked')}> ${label}</label>`;

function editItem(id) {
  const item = st.admin.items.find(entry => entry.id === id);
  const editors = [...new Set(st.admin.items.map(entry => entry.category))];
  openDialog(item ? 'Edit menu item' : 'Add menu item', `<form class="form-grid" id="modal-form">
    <label>Dish name<input name="name" maxlength="65" value="${esc(item?.name)}" required></label>
    <label>Category<input name="category" list="categories" maxlength="32" value="${esc(item?.category)}" required></label>
    <datalist id="categories">${editors.map(category => `<option value="${esc(category)}"></option>`).join('')}</datalist>
    <label>Description<textarea name="description" rows="2" maxlength="180">${esc(item?.description)}</textarea></label>
    <label>Price (₹)<input name="price" type="number" step="0.01" min="0.01" max="10000" value="${item ? item.price / 100 : ''}" required></label>
    <label>Menu photo<select name="image">${Object.entries(photos).map(([path, label]) => `<option value="${path}" ${selected(item?.image === path)}>${label}</option>`).join('')}</select></label>
    <label>Custom photo URL (optional)<input type="url" name="photoUrl" maxlength="400" placeholder="https://…" value="${item?.image.startsWith('https://') ? esc(item.image) : ''}"></label>
    <div class="checks">${checkbox('vegetarian','Vegetarian',item?.vegetarian ?? true)}${checkbox('popular','Popular',item?.popular)}${checkbox('available','Available',item?.available ?? true)}</div>
    ${formButtons('Save item')}
    ${item ? '<button class="text-button danger" type="button" data-action="remove-item">Remove item</button>' : ''}
  </form>`, async form => {
    await api(item ? `/admin/menu/${item.id}` : '/admin/menu', item ? 'PATCH' : 'POST', {
      ...Object.fromEntries(form), image: form.get('photoUrl').trim() || form.get('image'), price: Math.round(Number(form.get('price')) * 100),
      vegetarian: form.has('vegetarian'), popular: form.has('popular'), available: form.has('available'), revision: item?.revision,
    });
    toast('Menu saved');
    await refreshWorkspace(true);
  });
  if (item) $('[data-action="remove-item"]', modal).dataset.id = item.id;
}

function editTable(id) {
  const table = st.admin.tables.find(entry => entry.id === id);
  openDialog(table ? 'Edit table' : 'Add table', `<form class="form-grid" id="modal-form">
    <label>Table name or number<input name="label" maxlength="24" value="${esc(table?.label)}" required></label>
    <div class="checks">${checkbox('active','Accept orders on this table',table?.active ?? true)}</div>
    ${formButtons('Save table')}</form>`, async form => {
    await api(table ? `/admin/tables/${table.id}` : '/admin/tables', table ? 'PATCH' : 'POST', { label: form.get('label'), active: form.has('active') });
    toast('Table saved');
    await refreshWorkspace(true);
  });
}

function editVenue() {
  const venue = st.admin.venue;
  openDialog('Edit restaurant profile', `<form id="modal-form" class="form-grid">
    <label>Restaurant name<input name="name" maxlength="50" value="${esc(venue.name)}" required></label>
    <label>Location<input name="location" maxlength="50" value="${esc(venue.location)}"></label>
    <label>Menu headline<textarea name="hero_title" maxlength="70" rows="2" required>${esc(venue.hero_title)}</textarea></label>
    <label>Welcome message<textarea name="intro" maxlength="180" rows="2">${esc(venue.intro)}</textarea></label>
    ${formButtons('Save profile')}</form>`, async form => {
    await api('/admin/venue', 'PATCH', Object.fromEntries(form));
    toast('Restaurant profile saved');
    await refreshWorkspace(true);
  });
}

function showQr(id) {
  const table = st.admin.tables.find(entry => entry.id === id);
  if (!table) return;
  const qr = `/api/admin/qr/${id}`;
  const url = new URL(hrefFor(id), location.origin);
  openDialog(`${labeledTable(table.label)} QR code`, `<img src="${qr}" class="qr" alt="Scan to open the dining menu at ${esc(labeledTable(table.label))}">
    <a href="${esc(url.href)}" target="_blank" rel="noreferrer" class="qr-url">${esc(url.href)}</a>
    <div class="dialog-actions"><button class="btn secondary" data-action="print-qr">Print</button><a class="btn" href="${qr}" download="table-${esc(table.label)}.svg">Download QR</a></div>`);
}

function showOrder(id) {
  const order = (st.admin?.recent ?? st.kitchen?.closed ?? []).find(entry => entry.id === id);
  if (!order) return;
  openDialog(`Order ${orderCode(order)}`, `<p>${esc(labeledTable(order.table_label))} · ${time.format(order.created_at)}</p>
    ${markupStatus(order.status)}${orderLines(order.items, true)}${order.note ? `<p class="ticket-note">${esc(order.note)}</p>` : ''}
    <div class="total"><strong>Total</strong><strong>${inr(order.total)}</strong></div>`);
}

function confirmDialog(title, message, label, handler) {
  if (modal.open) modal.close();
  openDialog(title, `<form id="modal-form"><p>${esc(message)}</p>${formButtons(label)}</form>`, handler);
}

let workspaceRequest = 0;
async function refreshWorkspace(force = false) {
  if (!force && (document.hidden || modal.open)) return;
  const seq = ++workspaceRequest;
  const owner = route === '/admin';
  try {
    const data = await api(owner ? '/admin' : '/kitchen');
    if (seq !== workspaceRequest) return;
    const previous = owner ? st.admin : st.kitchen;
    setConnection(true);
    if (!force && JSON.stringify(previous) === JSON.stringify(data)) return;
    if (!force && main.contains(document.activeElement) && document.activeElement !== main) {
      const tag = document.activeElement.tagName;
      if (['BUTTON','A','INPUT','TEXTAREA','SELECT'].includes(tag)) return;
    }
    if (owner) {
      st.admin = data;
      if (st.brand !== data.venue.name) {
        st.venue = data.venue;
        st.brand = data.venue.name;
        chrome();
      }
      renderAdmin();
    } else {
      st.kitchen = data;
      renderKitchen();
    }
  } catch (error) {
    if (seq !== workspaceRequest) return;
    setConnection(false);
    if (error.status === 401 || error.status === 403) {
      if (error.status === 401) st.role = null;
      if (modal.open) modal.close();
      chrome();
      renderLogin();
    } else if (force) {
      if (!st.admin && !st.kitchen) renderError(error.message);
      else toast(error.message);
    }
  }
}

async function moveTicket(button, next) {
  button.disabled = true;
  try {
    await api(`/orders/${button.dataset.id}`, 'PATCH', { status: next, from: button.dataset.from });
    toast(next === 'cancelled' ? 'Order cancelled' : statuses[next]);
  } catch (error) {
    toast(error.message);
    if (next === 'cancelled' && error.status !== 409) throw error;
  } finally {
    button.disabled = false;
    await refreshWorkspace(true);
  }
}

function renderError(message) {
  main.innerHTML = `<div class="page"><section class="panel login"><h1 class="section-title">Unable to load this page</h1>
    <p class="muted">${esc(message)}</p><div class="dialog-actions"><button class="btn secondary" data-action="reload">Try again</button><a class="btn" href="/">Menu</a></div></section></div>`;
}

let trackBusy = false;
let lastTrack = null;
async function pollTrack() {
  if (trackBusy || document.hidden) return;
  const tracking = params.get('order');
  if (!/^[a-f0-9]{32}$/.test(tracking ?? '')) return renderError('Open your order confirmation link to track its progress.');
  trackBusy = true;
  try {
    const result = await api(`/track/${tracking}`);
    setConnection(true);
    if (!lastTrack || lastTrack.updated_at !== result.updated_at || lastTrack.status !== result.status) {
      lastTrack = result;
      renderTracker(result);
    }
  } catch (error) {
    setConnection(false);
    if (!lastTrack) renderError(error.message);
  } finally {
    trackBusy = false;
  }
}

document.addEventListener('input', event => {
  const target = event.target;
  if (route === '/' && target.id === 'search') {
    st.search = target.value;
    renderMenu();
  }
  if (route === '/' && target.id === 'order-note') {
    st.note = target.value;
    st.key = '';
    persistCart();
  }
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'login-form' && form.id !== 'modal-form') return;
  event.preventDefault();
  const button = $('button[type="submit"]', form) ?? $('button:not([type])', form);
  if (button?.disabled) return;
  if (button) button.disabled = true;
  const errorRegion = $('.form-error', form);
  errorRegion.textContent = '';
  try {
    const data = new FormData(form);
    if (form.id === 'login-form') {
      await api('/login', 'POST', { role: form.dataset.role, password: data.get('password') });
      location.reload();
    } else if (onModalSubmit) {
      await onModalSubmit(data);
      if (modal.open) modal.close();
    }
  } catch (error) {
    errorRegion.textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
});

document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const { action, id } = button.dataset;
  try {
    switch (action) {
      case 'reload': location.reload(); break;
      case 'filter':
        st.category = id;
        renderMenu();
        break;
      case 'add':
      case 'plus':
      case 'minus': updateCart(id, action === 'minus' ? -1 : 1, action); break;
      case 'order': await submitOrder(); break;
      case 'demo-login':
        $('#login-form input').value = demoPasswords[$('#login-form').dataset.role];
        $('#login-form').requestSubmit();
        break;
      case 'logout':
        await api('/logout', 'POST');
        location.reload();
        break;
      case 'status': await moveTicket(button, button.dataset.next); break;
      case 'cancel':
        confirmDialog('Cancel this order?', 'The customer will see the cancellation on the tracking page.', 'Cancel order', () => moveTicket(button, 'cancelled'));
        break;
      case 'order-detail': showOrder(id); break;
      case 'admin-tab': st.adminTab = id; renderAdmin(); break;
      case 'edit-item': editItem(id); break;
      case 'toggle-item': {
        const item = st.admin.items.find(entry => entry.id === id);
        button.disabled = true;
        await api(`/admin/menu/${id}`, 'PATCH', { ...item, available: !item.available });
        toast('Menu availability updated');
        await refreshWorkspace(true);
        break;
      }
      case 'remove-item': {
        const item = st.admin.items.find(entry => entry.id === id);
        confirmDialog('Remove menu item?', 'It will be removed from the published menu. Past order summaries will keep their original details.', 'Remove item', async () => {
          await api(`/admin/menu/${id}`, 'DELETE', { revision: item.revision });
          toast('Menu item removed');
          await refreshWorkspace(true);
        });
        break;
      }
      case 'edit-table': editTable(id); break;
      case 'show-qr': showQr(id); break;
      case 'print-qr': window.print(); break;
      case 'edit-venue': editVenue(); break;
      case 'pause-orders':
        button.disabled = true;
        await api('/admin/venue', 'PATCH', { accepting: !st.admin.venue.accepting });
        await refreshWorkspace(true);
        break;
      case 'close-modal': modal.close(); break;
    }
  } catch (error) {
    toast(error.message);
    if (error.status === 409 && route === '/admin') await refreshWorkspace(true);
  } finally {
    if (action === 'toggle-item' || action === 'pause-orders') button.disabled = false;
  }
});

async function start() {
  chrome();
  try {
    if (route === '/') {
      hydrateMenu(await api(menuPath()));
      recoverCart();
      recount();
      chrome();
      buildCustomer();
      setInterval(checkMenu, 7000);
      document.addEventListener('visibilitychange', () => checkMenu());
      return;
    }
    const [config, session] = await Promise.all([api('/menu'), api('/session')]);
    st.venue = config.venue;
    st.brand = config.venue.name;
    st.demo = session.demo;
    st.role = session.role;
    if (route === '/track' && /^[a-f0-9]{32}$/.test(params.get('order') ?? '')) setStored('yw-recent', params.get('order'));
    chrome();
    if (route === '/track') {
      await pollTrack();
      setInterval(() => {
        if (!lastTrack || !['served','cancelled'].includes(lastTrack.status)) pollTrack();
      }, 3000);
      document.addEventListener('visibilitychange', () => {
        if (!lastTrack || !['served','cancelled'].includes(lastTrack.status)) pollTrack();
      });
    } else if (st.role && (route === '/staff' || st.role === 'owner')) {
      await refreshWorkspace(true);
      setInterval(refreshWorkspace, route === '/staff' ? 3000 : 7000);
      document.addEventListener('visibilitychange', () => refreshWorkspace());
    } else renderLogin();
  } catch (error) {
    renderError(error.message);
  }
}

start();
