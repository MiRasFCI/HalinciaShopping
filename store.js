// Logika listy zakupów bez dostępu do DOM. Funkcje nie zmieniają przekazanego stanu, tylko zwracają nowy.

export const STORAGE_KEY = 'halincia-shopping/v1';
export const BACKUP_KEY = 'halincia-shopping/uszkodzone';
export const MAX_NAME = 60;
export const MAX_QTY = 20;
const MAX_HISTORY = 30;
const MAX_RECENT = 10;
const MAX_HINTS = 6;

// Listę sklepów zmienia się tutaj. Id jest zapisane w telefonie, więc istniejących nie zmieniamy.
// flyer: oficjalna strona sklepu ze wszystkimi aktualnymi gazetkami (stały adres, nie pojedyncza gazetka).
export const ANY_SHOP = 'dowolny';
export const SHOPS = [
  { id: 'biedronka', icon: '🐞', label: 'Biedronka', flyer: 'https://www.biedronka.pl/pl/gazetki' },
  { id: 'lidl', icon: '🛒', label: 'Lidl', flyer: 'https://www.lidl.pl/c/nasze-gazetki/s10008614' },
  { id: 'kaufland', icon: '🏬', label: 'Kaufland', flyer: 'https://sklep.kaufland.pl/gazeta-reklamowa.html' },
  { id: 'dino', icon: '🦖', label: 'Dino', flyer: 'https://marketdino.pl/gazetki/lista/standard' },
  { id: 'zabka', icon: '🐸', label: 'Żabka', flyer: 'https://www.zabka.pl/gazetka-promocyjna/' },
  { id: 'kupiec', icon: '🧺', label: 'Kupiec', flyer: 'https://www.pgzkupiec.pl/oferty' },
  { id: 'rossmann', icon: '🧴', label: 'Rossmann', flyer: 'https://www.rossmann.pl/gazetka' },
  { id: 'targ', icon: '🥕', label: 'Targ' },
  { id: ANY_SHOP, icon: '🛍️', label: 'Dowolny sklep' },
];
const SHOP_IDS = new Set(SHOPS.map((s) => s.id));

export const emptyState = () => ({ items: [], history: [] });

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

// Porównanie nazw zachowuje polskie znaki, żeby „sól” i „sol” nie zlały się w jeden produkt.
const sameName = (a, b) => clean(a).toLocaleLowerCase('pl') === clean(b).toLocaleLowerCase('pl');

/** Sklep, w którym ostatnio kupiono ten produkt, albo dowolny. */
const lastShop = (name, history) => history.find((h) => sameName(h.name, name))?.shop ?? ANY_SHOP;

/**
 * Dodaje produkt. Ta sama nazwa nie tworzy duplikatu: kupiony wraca na listę, a niekupiony dostaje nową ilość lub sklep.
 * @returns {{state: object, result: 'added'|'restored'|'updated'|'exists'|'invalid'}}
 */
export function addItem(state, { name, qty = '', shop = '' }, id) {
  const newName = clean(name);
  const newQty = clean(qty);
  if (!newName || newName.length > MAX_NAME || newQty.length > MAX_QTY) return { state, result: 'invalid' };
  const chosen = SHOP_IDS.has(shop) ? shop : '';

  const old = state.items.find((i) => sameName(i.name, newName));
  if (!old) {
    const item = { id, name: newName, qty: newQty, shop: chosen || lastShop(newName, state.history), bought: false };
    return { state: { ...state, items: [...state.items, item] }, result: 'added' };
  }
  if (old.bought) {
    const item = { ...old, qty: newQty, shop: chosen || old.shop, bought: false };
    return { state: { ...state, items: [...state.items.filter((i) => i !== old), item] }, result: 'restored' };
  }
  const item = { ...old, qty: newQty || old.qty, shop: chosen || old.shop };
  if (item.qty === old.qty && item.shop === old.shop) return { state, result: 'exists' };
  return { state: { ...state, items: state.items.map((i) => (i === old ? item : i)) }, result: 'updated' };
}

/**
 * Poprawia niekupiony produkt. Pusta ilość ją usuwa.
 * @returns {{state: object, result: 'updated'|'duplicate'|'invalid'|'missing'}}
 */
export function editItem(state, id, { name, qty, shop }) {
  const old = state.items.find((i) => i.id === id);
  if (!old) return { state, result: 'missing' };
  const item = { ...old, name: clean(name), qty: clean(qty), shop: SHOP_IDS.has(shop) ? shop : old.shop };
  if (!item.name || item.name.length > MAX_NAME || item.qty.length > MAX_QTY) return { state, result: 'invalid' };
  const twin = state.items.find((i) => i !== old && sameName(i.name, item.name));
  if (twin && !twin.bought) return { state, result: 'duplicate' };
  // Kupiony wcześniej produkt o tej nazwie ustępuje miejsca poprawionemu.
  const items = state.items.filter((i) => i !== twin).map((i) => (i === old ? item : i));
  return { state: { ...state, items }, result: 'updated' };
}

/** Odhacza lub przywraca produkt. Odhaczony trafia też do ostatnio kupowanych. */
export function toggleItem(state, id) {
  const old = state.items.find((i) => i.id === id);
  if (!old) return state;
  const item = { ...old, bought: !old.bought };
  const items = [...state.items.filter((i) => i !== old), item];
  if (!item.bought) return { ...state, items };
  const history = [
    { name: item.name, shop: item.shop },
    ...state.history.filter((h) => !sameName(h.name, item.name)),
  ].slice(0, MAX_HISTORY);
  return { items, history };
}

export const removeItem = (state, id) => ({ ...state, items: state.items.filter((i) => i.id !== id) });

/** Cofa usunięcie: wstawia produkt na dawne miejsce, o ile nie dodano go w międzyczasie ponownie. */
export function restoreItem(state, item, index) {
  if (state.items.some((i) => i.id === item.id || sameName(i.name, item.name))) return state;
  return { ...state, items: [...state.items.slice(0, index), item, ...state.items.slice(index)] };
}

export const clearBought = (state) => ({ ...state, items: state.items.filter((i) => !i.bought) });

/** Niekupione produkty pogrupowane według sklepów, bez pustych sklepów. */
export function groupToBuy(state) {
  return SHOPS
    .map((s) => ({ ...s, items: state.items.filter((i) => !i.bought && i.shop === s.id) }))
    .filter((g) => g.items.length > 0);
}

/** Tekst listy do wysłania: tylko rzeczy do kupienia, podzielone na sklepy. */
export function shareText(state) {
  const groups = groupToBuy(state).map((g) => {
    const lines = g.items.map((i) => (i.qty ? `- ${i.name} (${i.qty})` : `- ${i.name}`));
    return [`${g.label}:`, ...lines].join('\n');
  });
  return ['Lista zakupów', ...groups].join('\n\n');
}

/** Kupione produkty, ostatnio odhaczone na górze. */
export const boughtItems = (state) => state.items.filter((i) => i.bought).reverse();

/** Ostatnio kupowane, których nie ma teraz wśród rzeczy do kupienia. */
export function recentItems(state) {
  return state.history
    .filter((h) => !state.items.some((i) => !i.bought && sameName(i.name, h.name)))
    .slice(0, MAX_RECENT);
}

// „maslo” ma znaleźć „Masło”. Litera ł nie rozkłada się w NFD, więc zamieniamy ją osobno.
const fold = (text) => clean(text).toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

/**
 * Podpowiedzi do wpisywanej nazwy: dopasowanie od początku dowolnego słowa, bez rzeczy już czekających na kupienie.
 * Najpierw nazwy zaczynające się od tekstu, a wśród nich najpierw kupowane wcześniej.
 * @returns {string[]}
 */
export function suggestNames(state, text, products) {
  const query = fold(text);
  if (!query) return [];
  const taken = state.items.filter((i) => !i.bought).map((i) => i.name);
  const found = [];
  for (const name of [...state.history.map((h) => h.name), ...products]) {
    if (!` ${fold(name)}`.includes(` ${query}`) || sameName(name, text)) continue;
    if (![...taken, ...found].some((other) => sameName(other, name))) found.push(name);
  }
  const starts = (name) => fold(name).startsWith(query);
  return [...found.filter(starts), ...found.filter((name) => !starts(name))].slice(0, MAX_HINTS);
}

/** Polska odmiana: 1 produkt, 2 produkty, 5 produktów. */
export function countLabel(n, [one, few, many]) {
  const tens = n % 100;
  const units = n % 10;
  if (n === 1) return `${n} ${one}`;
  return `${n} ${units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many}`;
}

const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isEntry = (e) => Boolean(e) && isText(e.name, MAX_NAME) && clean(e.name) !== '' && SHOP_IDS.has(e.shop);
const isItem = (i) => isEntry(i) && typeof i.id === 'string' && isText(i.qty, MAX_QTY) && typeof i.bought === 'boolean';

// Pierwsza wersja zapisywała dział zamiast sklepu; brak lub nieznany sklep nie może skasować listy mamy.
function withShop(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  const { category, ...rest } = entry;
  return { ...rest, shop: SHOP_IDS.has(rest.shop) ? rest.shop : ANY_SHOP };
}

/** Odczytuje zapisany stan. Zwraca null, gdy zapis jest uszkodzony. */
export function parseState(raw) {
  if (raw === null) return emptyState();
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.items) || !Array.isArray(data?.history)) return null;
    const items = data.items.map(withShop);
    const history = data.history.map(withShop);
    return items.every(isItem) && history.every(isEntry) ? { items, history } : null;
  } catch {
    return null;
  }
}
