import {
  BACKUP_KEY, SHOPS, STORAGE_KEY,
  addItem, boughtItems, clearBought, countLabel, editItem, emptyState, groupToBuy,
  parseState, recentItems, removeItem, restoreItem, shareText, suggestNames, toggleItem,
} from './store.js';
import { PRODUCTS } from './products.js';

const TOAST_MS = 7000;
const $ = (id) => document.getElementById(id);

let state = load();
let undoAction = null;
let toastTimer = 0;
let editedId = null;

function warn(text) {
  $('storage-warning').textContent = text;
  $('storage-warning').hidden = false;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = parseState(raw);
    if (parsed) return parsed;
    localStorage.setItem(BACKUP_KEY, raw);
    warn('Nie udało się odczytać poprzedniej listy. Zaczynamy od pustej.');
  } catch (error) {
    console.error('Odczyt listy', error);
    warn('Telefon nie pozwala zapisać listy. Po zamknięciu aplikacji lista zniknie.');
  }
  return emptyState();
}

function update(next) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    $('storage-warning').hidden = true;
  } catch (error) {
    console.error('Zapis listy', error);
    warn('Nie udało się zapisać listy. Po zamknięciu aplikacji ostatnie zmiany znikną.');
  }
  render();
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function itemRow(item) {
  const row = element('li');

  const toggle = element('button', 'toggle');
  toggle.type = 'button';
  toggle.dataset.toggle = item.id;
  toggle.setAttribute('role', 'checkbox');
  toggle.setAttribute('aria-checked', String(item.bought));
  const box = element('span', 'box', item.bought ? '✓' : '');
  box.setAttribute('aria-hidden', 'true');
  const text = element('span', 'text');
  text.append(element('span', 'name', item.name));
  toggle.append(box, text);
  if (item.bought && item.qty) toggle.append(' ', element('span', 'qty', item.qty));

  const remove = element('button', 'remove', '✕');
  remove.type = 'button';
  remove.dataset.remove = item.id;
  remove.setAttribute('aria-label', `Usuń: ${item.name}`);

  row.append(toggle);
  if (!item.bought) {
    const edit = element('button', 'edit');
    edit.type = 'button';
    edit.dataset.edit = item.id;
    edit.setAttribute('aria-label', `Popraw: ${item.name}${item.qty ? `, ${item.qty}` : ''}`);
    edit.append(element('span', item.qty ? 'qty' : 'pencil', item.qty || '✎'));
    row.append(edit);
  }
  row.append(remove);
  return row;
}

function chipButton(text, label, dataset) {
  const chip = element('button', '', text);
  chip.type = 'button';
  chip.setAttribute('aria-label', label);
  Object.assign(chip.dataset, dataset);
  return chip;
}

// Podczas wpisywania podpowiedzi zajmują miejsce „Ostatnio kupowanych”.
function renderHints(text = $('name').value) {
  const hints = suggestNames(state, text, PRODUCTS);
  $('hints').hidden = hints.length === 0;
  $('hints-list').replaceChildren(...hints.map((name) => chipButton(name, `Wpisz: ${name}`, { hint: name })));
  $('recent').hidden = hints.length > 0 || recentItems(state).length === 0;
}

function render() {
  const groups = groupToBuy(state);
  const bought = boughtItems(state);
  const left = state.items.length - bought.length;

  $('to-buy').replaceChildren(...groups.map((group) => {
    const section = element('section', 'group');
    section.dataset.shop = group.id;
    const title = element('h2');
    const icon = element('span', '', group.icon);
    icon.setAttribute('aria-hidden', 'true');
    title.append(icon, group.label);
    const list = element('ul', 'list');
    list.append(...group.items.map(itemRow));
    section.append(title, list);
    return section;
  }));

  $('share').hidden = left === 0;

  $('bought').hidden = bought.length === 0;
  $('bought-title').textContent = `Kupione (${bought.length})`;
  $('bought-list').replaceChildren(...bought.map(itemRow));

  $('recent-list').replaceChildren(...recentItems(state)
    .map(({ name }) => chipButton(`+ ${name}`, `Dodaj: ${name}`, { recent: name })));
  renderHints();

  $('empty').hidden = state.items.length > 0;
  if (left > 0) $('summary').textContent = `Do kupienia: ${left}`;
  else $('summary').textContent = bought.length > 0 ? 'Wszystko kupione!' : 'Nic do kupienia';
}

function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  undoAction = null;
}

function showToast(text, undo = null) {
  clearTimeout(toastTimer);
  undoAction = undo;
  $('toast-text').textContent = text;
  $('live').textContent = text;
  $('undo').hidden = !undo;
  $('toast').hidden = false;
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

const ADD_MESSAGES = {
  added: (name) => `Dodano: ${name}`,
  restored: (name) => `Wraca na listę: ${name}`,
  updated: (name) => `Zmieniono: ${name}`,
  exists: (name) => `Już jest na liście: ${name}`,
};

function add(product) {
  const { state: next, result } = addItem(state, product, crypto.randomUUID());
  if (result === 'invalid') {
    showToast('Najpierw wpisz, co kupić.');
    return false;
  }
  update(next);
  showToast(ADD_MESSAGES[result](product.name.trim()));
  return true;
}

function openEdit(id) {
  const item = state.items.find((i) => i.id === id);
  if (!item) return;
  hideToast();
  editedId = id;
  $('edit-name').value = item.name;
  $('edit-qty').value = item.qty;
  $('edit-shop').value = item.shop;
  $('edit-error').hidden = true;
  $('edit').showModal();
  // Fokus na nagłówku, żeby klawiatura nie zasłoniła okna, zanim mama wybierze pole.
  $('edit-title').focus();
}

const EDIT_ERRORS = {
  invalid: 'Wpisz nazwę produktu.',
  duplicate: 'Taki produkt już jest na liście.',
};

function saveEdit(event) {
  event.preventDefault();
  const { state: next, result } = editItem(state, editedId, {
    name: $('edit-name').value, qty: $('edit-qty').value, shop: $('edit-shop').value,
  });
  if (EDIT_ERRORS[result]) {
    $('edit-error').textContent = EDIT_ERRORS[result];
    $('edit-error').hidden = false;
    return;
  }
  $('edit').close();
  if (result === 'missing') return;
  update(next);
  document.querySelector(`[data-edit="${CSS.escape(editedId)}"]`)?.focus({ preventScroll: true });
  showToast(`Zmieniono: ${$('edit-name').value.trim()}`);
}

async function shareList() {
  const text = shareText(state);
  try {
    if (navigator.share) {
      await navigator.share({ text });
    } else {
      await navigator.clipboard.writeText(text);
      showToast('Skopiowano listę. Wklej ją w wiadomości.');
    }
  } catch (error) {
    if (error.name === 'AbortError') return; // zamknięcie okna wysyłania to nie błąd
    console.error('Wysyłanie listy', error);
    showToast('Nie udało się wysłać listy. Spróbuj jeszcze raz.');
  }
}

function onListClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const { toggle, remove, edit } = button.dataset;
  if (toggle) {
    hideToast();
    update(toggleItem(state, toggle));
    // Lista jest rysowana od nowa, więc fokus wraca na ten sam produkt.
    document.querySelector(`[data-toggle="${CSS.escape(toggle)}"]`)?.focus({ preventScroll: true });
  } else if (remove) {
    const index = state.items.findIndex((i) => i.id === remove);
    if (index < 0) return;
    const item = state.items[index];
    update(removeItem(state, remove));
    showToast(`Usunięto: ${item.name}`, () => update(restoreItem(state, item, index)));
  } else if (edit) {
    openEdit(edit);
  }
}

const shopOptions = () => SHOPS.map((s) => new Option(`${s.icon} ${s.label}`, s.id));
$('shop').append(new Option('W jakim sklepie?', ''), ...shopOptions());
$('edit-shop').append(...shopOptions());

$('flyers').append(...SHOPS.filter((s) => s.flyer).map((shop) => {
  const row = element('li');
  const link = element('a');
  link.href = shop.flyer;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.dataset.shop = shop.id;
  const icon = element('span', 'icon', shop.icon);
  const arrow = element('span', 'arrow', '›');
  icon.setAttribute('aria-hidden', 'true');
  arrow.setAttribute('aria-hidden', 'true');
  link.append(icon, element('span', 'text', `Gazetka ${shop.label}`), arrow);
  row.append(link);
  return row;
}));

const VIEW_TITLES = { list: 'Lista zakupów', promo: 'Promocje' };

function showView(view) {
  for (const id of Object.keys(VIEW_TITLES)) $(`view-${id}`).hidden = id !== view;
  for (const tab of document.querySelectorAll('[data-view]')) {
    if (tab.dataset.view === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  $('title').textContent = VIEW_TITLES[view];
  $('summary').hidden = view !== 'list';
  window.scrollTo(0, 0);
}

document.querySelector('.tabs').addEventListener('click', (event) => {
  const view = event.target.closest('button')?.dataset.view;
  if (view) showView(view);
});

$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const product = { name: $('name').value, qty: $('qty').value, shop: $('shop').value };
  if (add(product)) {
    event.target.reset();
    // Zwykle dopisuje się kilka rzeczy do tego samego sklepu.
    $('shop').value = product.shop;
    renderHints();
  }
  $('name').focus();
});

$('name').addEventListener('input', () => renderHints());

$('hints-list').addEventListener('click', (event) => {
  const name = event.target.closest('button')?.dataset.hint;
  if (!name) return;
  $('name').value = name;
  renderHints('');
  // Klawiatura zostaje, więc można od razu zatwierdzić albo dopisać ilość.
  $('name').focus();
});

$('recent-list').addEventListener('click', (event) => {
  const name = event.target.closest('button')?.dataset.recent;
  if (name) add({ name });
});

$('to-buy').addEventListener('click', onListClick);
$('bought-list').addEventListener('click', onListClick);

$('edit-form').addEventListener('submit', saveEdit);
$('edit-cancel').addEventListener('click', () => $('edit').close());
$('share').addEventListener('click', shareList);

$('undo').addEventListener('click', () => {
  const action = undoAction;
  hideToast();
  action?.();
});

$('clear').addEventListener('click', () => {
  const count = countLabel(boughtItems(state).length, ['kupiony produkt', 'kupione produkty', 'kupionych produktów']);
  $('confirm-text').textContent = `Usunąć z listy ${count}?`;
  $('confirm').showModal();
});
$('confirm-no').addEventListener('click', () => $('confirm').close());
$('confirm-yes').addEventListener('click', () => {
  $('confirm').close();
  update(clearBought(state));
  showToast('Wyczyszczono kupione');
});

// Zmiana w drugiej karcie: wczytaj ją, żeby kolejny zapis jej nie nadpisał.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  state = parseState(event.newValue) ?? state;
  render();
});

render();

navigator.storage?.persist?.().catch((error) => console.warn('Trwały zapis', error));

// iPhone zwykle wznawia aplikację bez ponownego ładowania, więc nowej wersji szukamy przy każdym powrocie do niej.
async function setUpUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let controlled = Boolean(sw.controller);
  let updateReady = false;

  function reloadWhenIdle() {
    const busy = $('name').value || $('qty').value || undoAction
      || document.querySelector('dialog[open]') || !$('storage-warning').hidden;
    if (updateReady && !busy) location.reload();
  }

  sw.addEventListener('controllerchange', () => {
    // Pierwsza instalacja to nie aktualizacja.
    updateReady = controlled;
    controlled = true;
    reloadWhenIdle();
  });
  const registration = await sw.register('sw.js');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    reloadWhenIdle();
    registration.update().catch((error) => console.warn('Szukanie nowej wersji', error));
  });
}

setUpUpdates().catch((error) => console.error('Tryb offline', error));
