import {
  BACKUP_KEY, CATEGORIES, STORAGE_KEY,
  addItem, boughtItems, clearBought, countLabel, emptyState, groupToBuy,
  parseState, recentItems, removeItem, restoreItem, toggleItem,
} from './store.js';

const TOAST_MS = 7000;
const RECENT_OPEN_KEY = 'halincia-shopping/ostatnie-otwarte';
const $ = (id) => document.getElementById(id);

let state = load();
let undoAction = null;
let toastTimer = 0;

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
  if (item.qty) text.append(' ', element('span', 'qty', item.qty));
  toggle.append(box, text);

  const remove = element('button', 'remove', '✕');
  remove.type = 'button';
  remove.dataset.remove = item.id;
  remove.setAttribute('aria-label', `Usuń: ${item.name}`);

  row.append(toggle, remove);
  return row;
}

function render() {
  const groups = groupToBuy(state);
  const bought = boughtItems(state);
  const recent = recentItems(state);
  const left = state.items.length - bought.length;

  $('to-buy').replaceChildren(...groups.map((group) => {
    const section = element('section', 'group');
    section.dataset.category = group.id;
    const list = element('ul');
    list.append(...group.items.map(itemRow));
    section.append(element('h2', '', group.label), list);
    return section;
  }));

  $('bought').hidden = bought.length === 0;
  $('bought-title').textContent = `Kupione (${bought.length})`;
  $('bought-list').replaceChildren(...bought.map(itemRow));

  $('recent').hidden = recent.length === 0;
  $('recent-list').replaceChildren(...recent.map(({ name }) => {
    const chip = element('button', '', `+ ${name}`);
    chip.type = 'button';
    chip.dataset.recent = name;
    chip.setAttribute('aria-label', `Dodaj: ${name}`);
    return chip;
  }));

  $('empty').hidden = state.items.length > 0;
  if (left > 0) $('summary').textContent = `Do kupienia: ${countLabel(left, ['produkt', 'produkty', 'produktów'])}`;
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

function onListClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const { toggle, remove } = button.dataset;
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
  }
}

$('category').append(new Option('Dobierz za mnie', ''), ...CATEGORIES.map((c) => new Option(c.label, c.id)));

$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const product = { name: $('name').value, qty: $('qty').value, category: $('category').value };
  if (add(product)) event.target.reset();
  $('name').focus();
});

$('recent-list').addEventListener('click', (event) => {
  const name = event.target.closest('button')?.dataset.recent;
  if (name) add({ name });
});

$('to-buy').addEventListener('click', onListClick);
$('bought-list').addEventListener('click', onListClick);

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

try {
  $('recent').open = localStorage.getItem(RECENT_OPEN_KEY) !== 'nie';
  $('recent').addEventListener('toggle', () => {
    localStorage.setItem(RECENT_OPEN_KEY, $('recent').open ? 'tak' : 'nie');
  });
} catch (error) {
  console.error('Ustawienie sekcji ostatnich', error);
}

render();

navigator.storage?.persist?.().catch((error) => console.warn('Trwały zapis', error));
navigator.serviceWorker?.register('sw.js').catch((error) => console.error('Tryb offline', error));
