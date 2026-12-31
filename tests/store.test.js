import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addItem, boughtItems, clearBought, countLabel, emptyState, groupToBuy, guessCategory,
  parseState, recentItems, removeItem, restoreItem, toggleItem,
} from '../store.js';

const build = (...names) => names.reduce((s, name) => addItem(s, { name }, name).state, emptyState());

test('dodaje produkt z ilością i przycina spacje', () => {
  const { state, result } = addItem(emptyState(), { name: '  Mleko   2% ', qty: ' 2 l ' }, 'a');
  assert.equal(result, 'added');
  assert.deepEqual(state.items, [{ id: 'a', name: 'Mleko 2%', qty: '2 l', category: 'nabial', bought: false }]);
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

test('dobiera dział po nazwie', () => {
  const expected = {
    'Pomidory': 'warzywa', 'jabłka': 'warzywa', 'ogórki': 'warzywa', 'Jogurt truskawkowy': 'nabial', 'jajka': 'nabial',
    'Bułki': 'pieczywo', 'Chleb żytni': 'pieczywo', 'Pierś z kurczaka': 'mieso', 'Kiełbasa': 'mieso',
    'Papier toaletowy': 'chemia', 'Płyn do naczyń': 'chemia', 'pasta do zębów': 'chemia', 'Proszek do pieczenia': 'inne',
    'Serwetki': 'inne', 'Żelki': 'inne', 'Sok pomarańczowy': 'inne', 'Koncentrat pomidorowy': 'inne', 'Kawa': 'inne',
  };
  for (const [name, category] of Object.entries(expected)) assert.equal(guessCategory(name), category, name);
});

test('wybrany dział ma pierwszeństwo i jest pamiętany', () => {
  let state = toggleItem(addItem(emptyState(), { name: 'Kawa', category: 'chemia' }, 'k').state, 'k');
  state = addItem(clearBought(state), { name: 'kawa' }, 'k2').state;
  assert.equal(state.items[0].category, 'chemia');
});

test('nieznany dział jest zastępowany dobranym', () => {
  assert.equal(addItem(emptyState(), { name: 'Mleko', category: 'xyz' }, 'a').state.items[0].category, 'nabial');
});

test('zapis i odczyt dają ten sam stan, uszkodzony zapis daje null', () => {
  const state = toggleItem(build('Śmietana', '<b>x</b>'), 'Śmietana');
  assert.deepEqual(parseState(JSON.stringify(state)), state);
  assert.deepEqual(parseState(null), emptyState());
  for (const raw of ['', '{', 'null', '[]', '{"items":[]}', '{"items":[{"name":1}],"history":[]}', '{"items":[null],"history":[]}']) {
    assert.equal(parseState(raw), null, raw);
  }
});

test('polska odmiana liczebników', () => {
  const forms = ['produkt', 'produkty', 'produktów'];
  const got = [1, 2, 5, 12, 21, 22, 112].map((n) => countLabel(n, forms));
  assert.deepEqual(got, ['1 produkt', '2 produkty', '5 produktów', '12 produktów', '21 produktów', '22 produkty', '112 produktów']);
});
