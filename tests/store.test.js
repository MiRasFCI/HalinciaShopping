import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addItem, boughtItems, clearBought, countLabel, editItem, emptyState, groupToBuy,
  parseState, recentItems, removeItem, restoreItem, shareText, suggestNames, toggleItem,
} from '../store.js';
import { PRODUCTS } from '../products.js';

const build = (...names) => names.reduce((s, name) => addItem(s, { name }, name).state, emptyState());

test('dodaje produkt z ilością i przycina spacje', () => {
  const { state, result } = addItem(emptyState(), { name: '  Mleko   2% ', qty: ' 2 l ' }, 'a');
  assert.equal(result, 'added');
  assert.deepEqual(state.items, [{ id: 'a', name: 'Mleko 2%', qty: '2 l', shop: 'dowolny', bought: false }]);
});

test('odrzuca pustą i za długą nazwę oraz za długą ilość', () => {
  for (const product of [{ name: '' }, { name: '   ' }, { name: 'a'.repeat(61) }, { name: 'a', qty: '1'.repeat(21) }]) {
    assert.equal(addItem(emptyState(), product, 'a').result, 'invalid');
  }
});

test('ta sama nazwa nie tworzy duplikatu', () => {
  const start = build('Żółty ser');
  assert.equal(addItem(start, { name: 'żółty SER' }, 'x').result, 'exists');
  const { state, result } = addItem(start, { name: 'żółty ser', qty: '20 dag' }, 'x');
  assert.equal(result, 'updated');
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].qty, '20 dag');
});

test('kupiony produkt dodany ponownie wraca na listę', () => {
  const { state, result } = addItem(toggleItem(build('Chleb'), 'Chleb'), { name: 'chleb' }, 'x');
  assert.equal(result, 'restored');
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].bought, false);
});

test('odhaczony trafia do kupionych, najnowszy na górze, i można go przywrócić', () => {
  const state = toggleItem(toggleItem(build('A', 'B', 'C'), 'A'), 'B');
  assert.deepEqual(boughtItems(state).map((i) => i.name), ['B', 'A']);
  assert.deepEqual(groupToBuy(state).flatMap((g) => g.items.map((i) => i.name)), ['C']);
  assert.equal(boughtItems(toggleItem(state, 'A')).length, 1);
});

test('czyszczenie usuwa tylko kupione i zachowuje ostatnie', () => {
  const state = clearBought(toggleItem(build('A', 'B'), 'A'));
  assert.deepEqual(state.items.map((i) => i.name), ['B']);
  assert.deepEqual(recentItems(state).map((h) => h.name), ['A']);
});

test('ostatnie: bez duplikatów, bez rzeczy z listy, z limitem', () => {
  let state = emptyState();
  for (let n = 0; n < 40; n += 1) state = toggleItem(addItem(state, { name: `P${n}` }, `P${n}`).state, `P${n}`);
  assert.equal(state.history.length, 30);
  assert.equal(recentItems(state).length, 10);
  state = addItem(state, { name: 'P39' }, 'x').state;
  assert.equal(recentItems(state)[0].name, 'P38');
});

test('usunięcie można cofnąć na to samo miejsce, bez duplikatu', () => {
  const start = build('A', 'B', 'C');
  const removed = removeItem(start, 'B');
  assert.deepEqual(removed.items.map((i) => i.name), ['A', 'C']);
  assert.deepEqual(restoreItem(removed, start.items[1], 1), start);
  const again = addItem(removed, { name: 'b' }, 'x').state;
  assert.equal(restoreItem(again, start.items[1], 1), again);
});

test('grupuje według wybranych sklepów, w stałej kolejności', () => {
  let state = build('Kawa');
  state = addItem(state, { name: 'Mydło', shop: 'rossmann' }, 'm').state;
  state = addItem(state, { name: 'Mleko', shop: 'biedronka' }, 'l').state;
  assert.deepEqual(groupToBuy(state).map((g) => [g.id, g.items[0].name]), [['biedronka', 'Mleko'], ['rossmann', 'Mydło'], ['dowolny', 'Kawa']]);
});

test('zmienia sklep produktu, który już jest na liście', () => {
  const { state, result } = addItem(build('Mleko'), { name: 'mleko', shop: 'lidl' }, 'x');
  assert.equal(result, 'updated');
  assert.deepEqual(state.items.map((i) => i.shop), ['lidl']);
});

test('pamięta sklep ostatniego zakupu, a wybrany ma pierwszeństwo', () => {
  const bought = clearBought(toggleItem(addItem(emptyState(), { name: 'Kawa', shop: 'lidl' }, 'k').state, 'k'));
  assert.equal(addItem(bought, { name: 'kawa' }, 'x').state.items[0].shop, 'lidl');
  assert.equal(addItem(bought, { name: 'kawa', shop: 'dowolny' }, 'x').state.items[0].shop, 'dowolny');
});

test('nieznany sklep jest zastępowany dowolnym', () => {
  assert.equal(addItem(emptyState(), { name: 'Mleko', shop: 'xyz' }, 'a').state.items[0].shop, 'dowolny');
});

test('lista z poprzedniej wersji (z działami) nie ginie', () => {
  const old = { items: [{ id: 'a', name: 'Mleko', qty: '2 l', category: 'nabial', bought: false }], history: [{ name: 'Chleb', category: 'pieczywo' }] };
  assert.deepEqual(parseState(JSON.stringify(old)), {
    items: [{ id: 'a', name: 'Mleko', qty: '2 l', bought: false, shop: 'dowolny' }],
    history: [{ name: 'Chleb', shop: 'dowolny' }],
  });
});

test('zapis i odczyt dają ten sam stan, uszkodzony zapis daje null', () => {
  const state = toggleItem(build('Śmietana', '<b>x</b>'), 'Śmietana');
  assert.deepEqual(parseState(JSON.stringify(state)), state);
  assert.deepEqual(parseState(null), emptyState());
  for (const raw of ['', '{', 'null', '[]', '{"items":[]}', '{"items":[{"name":1}],"history":[]}', '{"items":[null],"history":[]}']) {
    assert.equal(parseState(raw), null, raw);
  }
});

test('poprawia nazwę, ilość i sklep bez zmiany kolejności', () => {
  const { state, result } = editItem(build('A', 'Mlko', 'C'), 'Mlko', { name: ' Mleko ', qty: '', shop: 'lidl' });
  assert.equal(result, 'updated');
  assert.deepEqual(state.items[1], { id: 'Mlko', name: 'Mleko', qty: '', shop: 'lidl', bought: false });
  assert.equal(state.items.length, 3);
});

test('poprawianie odrzuca pustą nazwę, duplikat i nieistniejący produkt', () => {
  const start = build('A', 'B');
  const cases = [['A', { name: ' ', qty: '' }, 'invalid'], ['A', { name: 'b', qty: '' }, 'duplicate'], ['x', { name: 'C', qty: '' }, 'missing']];
  for (const [id, change, expected] of cases) assert.deepEqual(editItem(start, id, change), { state: start, result: expected });
});

test('poprawiona nazwa zastępuje taki sam produkt z kupionych', () => {
  const start = toggleItem(build('Mleko', 'Mlko'), 'Mleko');
  const { state, result } = editItem(start, 'Mlko', { name: 'Mleko', qty: '' });
  assert.equal(result, 'updated');
  assert.deepEqual(state.items.map((i) => [i.id, i.bought]), [['Mlko', false]]);
});

test('tekst do wysłania zawiera tylko rzeczy do kupienia, według sklepów', () => {
  let state = toggleItem(build('Kawa', 'Chleb'), 'Chleb');
  state = addItem(state, { name: 'Mleko', qty: '2 l', shop: 'lidl' }, 'm').state;
  assert.equal(shareText(state), 'Lista zakupów\n\nLidl:\n- Mleko (2 l)\n\nDowolny sklep:\n- Kawa');
});

test('polska odmiana liczebników', () => {
  const forms = ['produkt', 'produkty', 'produktów'];
  const got = [1, 2, 5, 12, 21, 22, 112].map((n) => countLabel(n, forms));
  assert.deepEqual(got, ['1 produkt', '2 produkty', '5 produktów', '12 produktów', '21 produktów', '22 produkty', '112 produktów']);
});

const typing = {
  items: [
    { id: '1', name: 'Mleko', qty: '', shop: 'lidl', bought: false },
    { id: '2', name: 'Masło', qty: '', shop: 'lidl', bought: true },
  ],
  history: [{ name: 'Masło', shop: 'lidl' }, { name: 'Mazurek', shop: 'lidl' }],
};

test('podpowiedzi: najpierw wcześniejsze zakupy, bez powtórek i rzeczy czekających na kupienie', () => {
  assert.deepEqual(suggestNames(typing, 'm', ['Mąka', 'masło', 'Mleko', 'Ser']), ['Masło', 'Mazurek', 'Mąka']);
});

test('podpowiedzi działają bez polskich znaków i od początku dowolnego słowa', () => {
  const products = ['Filet z łososia', 'Łosoś', 'Żółty ser', 'Kolosy'];
  assert.deepEqual(suggestNames(emptyState(), ' LOSOS', products), ['Łosoś', 'Filet z łososia']);
  assert.deepEqual(suggestNames(emptyState(), 'żół', products), ['Żółty ser']);
  assert.deepEqual(suggestNames(emptyState(), 'zolty s', products), ['Żółty ser']);
});

test('podpowiedzi: pusty tekst, pełna nazwa, znaki specjalne i limit', () => {
  assert.deepEqual(suggestNames(typing, '  ', ['Mąka']), []);
  assert.deepEqual(suggestNames(emptyState(), 'mąka', ['Mąka']), []);
  assert.deepEqual(suggestNames(emptyState(), '.*(', ['Mąka']), []);
  assert.equal(suggestNames(emptyState(), 'p', PRODUCTS).length, 6);
});

test('wbudowane produkty są poprawne i bez powtórek', () => {
  assert.equal(new Set(PRODUCTS.map((p) => p.toLocaleLowerCase('pl'))).size, PRODUCTS.length);
  for (const name of PRODUCTS) assert.equal(addItem(emptyState(), { name }, 'x').result, 'added');
});
