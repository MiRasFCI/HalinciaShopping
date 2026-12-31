// Logika listy zakupów bez dostępu do DOM. Funkcje nie zmieniają przekazanego stanu, tylko zwracają nowy.

export const STORAGE_KEY = 'halincia-shopping/v1';
export const BACKUP_KEY = 'halincia-shopping/uszkodzone';
export const MAX_NAME = 60;
export const MAX_QTY = 20;
const MAX_HISTORY = 30;
const MAX_RECENT = 10;

export const CATEGORIES = [
  { id: 'warzywa', icon: '🥕', label: 'Warzywa i owoce' },
  { id: 'nabial', icon: '🥛', label: 'Nabiał' },
  { id: 'pieczywo', icon: '🍞', label: 'Pieczywo' },
  { id: 'mieso', icon: '🥩', label: 'Mięso i ryby' },
  { id: 'chemia', icon: '🧼', label: 'Chemia' },
  { id: 'inne', icon: '🛒', label: 'Inne' },
];
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));

// Kolejność ma znaczenie: „jogurt truskawkowy” to nabiał, a „sok jabłkowy” to nie owoce.
// Wzorce działają na tekście bez polskich znaków (patrz normalize).
const RULES = [
  ['chemia', /\b(papier toalet\w*|recznik\w* papier\w*|chustecz\w*|mydl\w*|szampon\w*|plyn\w*|prosz\w* do prania|past\w* do zebow|szczotecz\w*|dezodorant\w*|work\w* na smieci|gabk\w*|kapsulk\w*|tabletk\w* do zmywarki|odzywk\w*|zel|zele|krem\w* do|podpask\w*|mleczko|wybielacz\w*|odplamiacz\w*|domestos)\b/],
  ['inne', /^(sok|soki|dzem\w*|nektar\w*|herbat\w*|koncentrat\w*|przecier\w*|kompot\w*|chips\w*|zup\w*|przypraw\w*|ocet|olej\w*)\b/],
  ['nabial', /\b(mlek\w*|ser|sera|sery|serek|serki|twarog\w*|twaroz\w*|jogurt\w*|kefir\w*|smietan\w*|maslo|masla|maslank\w*|margaryn\w*|jajk\w*|jajek|jaja|mozzarell\w*|feta|fety)\b/],
  ['mieso', /\b(mies\w*|kurcz\w*|wolowin\w*|wieprzowin\w*|schab\w*|szynk\w*|kielbas\w*|parowk\w*|indyk\w*|boczek|boczku|filet\w*|kabanos\w*|pasztet\w*|salami|poledwic\w*|karkowk\w*|zeberk\w*|wedlin\w*|ryb|ryba|ryby|losos\w*|sledz\w*)\b/],
  ['pieczywo', /\b(chleb\w*|bulk\w*|bulek|buleczk\w*|bagietk\w*|rogal\w*|drozdzowk\w*|kajzerk\w*|tortill\w*|tost\w*|ciabatt\w*|pieczywo)\b/],
  ['warzywa', /\b(pomidor\w*|ogor\w*|ziemniak\w*|marchew\w*|cebul\w*|czosn\w*|salat\w*|kapust\w*|papryk\w*|burak\w*|por|pory|seler\w*|pietruszk\w*|koper\w*|brokul\w*|kalafior\w*|rzodkiew\w*|cukini\w*|szpinak\w*|fasol\w*|pieczark\w*|wloszczyzn\w*|dyni\w*|baklazan\w*|jabl\w*|banan\w*|gruszk\w*|sliwk\w*|winogron\w*|truskaw\w*|malin\w*|borowk\w*|cytryn\w*|pomarancz\w*|mandaryn\w*|arbuz\w*|kiwi|awokado|brzoskwin\w*|nektaryn\w*|ananas\w*|czeresni\w*|wisni\w*|owoc\w*|warzyw\w*)\b/],
];

export const emptyState = () => ({ items: [], history: [] });

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

/** Klucz do porównywania nazw: małe litery, bez polskich znaków. */
function normalize(text) {
  return clean(text).toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
}

// Porównanie nazw zachowuje polskie znaki, żeby „sól” i „sol” nie zlały się w jeden produkt.
const sameName = (a, b) => clean(a).toLocaleLowerCase('pl') === clean(b).toLocaleLowerCase('pl');

/** Dział produktu: najpierw ostatnio użyty dla tej nazwy, potem dobrany po słowach. */
export function guessCategory(name, history = []) {
  const known = history.find((h) => sameName(h.name, name));
  if (known) return known.category;
  const text = normalize(name);
  return RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? 'inne';
}

/**
 * Dodaje produkt. Ta sama nazwa nie tworzy duplikatu: kupiony wraca na listę, a niekupiony dostaje nową ilość lub dział.
 * @returns {{state: object, result: 'added'|'restored'|'updated'|'exists'|'invalid'}}
 */
export function addItem(state, { name, qty = '', category = '' }, id) {
  const newName = clean(name);
  const newQty = clean(qty);
  if (!newName || newName.length > MAX_NAME || newQty.length > MAX_QTY) return { state, result: 'invalid' };
  const chosen = CATEGORY_IDS.has(category) ? category : '';

  const old = state.items.find((i) => sameName(i.name, newName));
  if (!old) {
    const item = { id, name: newName, qty: newQty, category: chosen || guessCategory(newName, state.history), bought: false };
    return { state: { ...state, items: [...state.items, item] }, result: 'added' };
  }
  if (old.bought) {
    const item = { ...old, qty: newQty, category: chosen || old.category, bought: false };
    return { state: { ...state, items: [...state.items.filter((i) => i !== old), item] }, result: 'restored' };
  }
  const item = { ...old, qty: newQty || old.qty, category: chosen || old.category };
  if (item.qty === old.qty && item.category === old.category) return { state, result: 'exists' };
  return { state: { ...state, items: state.items.map((i) => (i === old ? item : i)) }, result: 'updated' };
}

/** Odhacza lub przywraca produkt. Odhaczony trafia też do ostatnio kupowanych. */
export function toggleItem(state, id) {
  const old = state.items.find((i) => i.id === id);
  if (!old) return state;
  const item = { ...old, bought: !old.bought };
  const items = [...state.items.filter((i) => i !== old), item];
  if (!item.bought) return { ...state, items };
  const history = [
    { name: item.name, category: item.category },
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

/** Niekupione produkty pogrupowane w kolejności działów, bez pustych działów. */
export function groupToBuy(state) {
  return CATEGORIES
    .map((c) => ({ ...c, items: state.items.filter((i) => !i.bought && i.category === c.id) }))
    .filter((g) => g.items.length > 0);
}

/** Kupione produkty, ostatnio odhaczone na górze. */
export const boughtItems = (state) => state.items.filter((i) => i.bought).reverse();

/** Ostatnio kupowane, których nie ma teraz wśród rzeczy do kupienia. */
export function recentItems(state) {
  return state.history
    .filter((h) => !state.items.some((i) => !i.bought && sameName(i.name, h.name)))
    .slice(0, MAX_RECENT);
}

/** Polska odmiana: 1 produkt, 2 produkty, 5 produktów. */
export function countLabel(n, [one, few, many]) {
  const tens = n % 100;
  const units = n % 10;
  if (n === 1) return `${n} ${one}`;
  return `${n} ${units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many}`;
}

const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isEntry = (e) => Boolean(e) && isText(e.name, MAX_NAME) && clean(e.name) !== '' && CATEGORY_IDS.has(e.category);
const isItem = (i) => isEntry(i) && typeof i.id === 'string' && isText(i.qty, MAX_QTY) && typeof i.bought === 'boolean';

/** Odczytuje zapisany stan. Zwraca null, gdy zapis jest uszkodzony. */
export function parseState(raw) {
  if (raw === null) return emptyState();
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.items) || !Array.isArray(data?.history)) return null;
    if (!data.items.every(isItem) || !data.history.every(isEntry)) return null;
    return { items: data.items, history: data.history };
  } catch {
    return null;
  }
}
