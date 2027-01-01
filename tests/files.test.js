import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SHOPS } from '../store.js';
import { computeVersion, listAssets, readVersion } from '../tools/version.mjs';

const url = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(url(path), 'utf8');

test('wersja w sw.js odpowiada treści plików (npm run stamp)', () => {
  const sw = read('sw.js');
  assert.equal(readVersion(sw), computeVersion(sw));
});

test('pliki z index.html i manifest.json istnieją i są zapisywane offline', () => {
  const assets = new Set(listAssets(read('sw.js')));
  const linked = [...read('index.html').matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  const icons = JSON.parse(read('manifest.json')).icons.map((i) => i.src);
  for (const path of [...linked, ...icons, ...assets]) {
    assert.ok(existsSync(url(path)), `brak pliku ${path}`);
    assert.ok(assets.has(path), `${path} nie jest w ASSETS`);
  }
});

test('ikony mają zadeklarowany rozmiar', () => {
  const size = (path) => readFileSync(url(path)).readUInt32BE(16);
  for (const icon of JSON.parse(read('manifest.json')).icons) assert.equal(`${size(icon.src)}x${size(icon.src)}`, icon.sizes);
  assert.equal(size('icons/apple-touch-icon.png'), 180);
});

test('gazetki prowadzą do oficjalnych stron sklepów', () => {
  const hosts = Object.fromEntries(SHOPS.filter((s) => s.flyer).map((s) => [s.id, new URL(s.flyer)]));
  for (const { protocol } of Object.values(hosts)) assert.equal(protocol, 'https:');
  assert.deepEqual(Object.fromEntries(Object.entries(hosts).map(([id, { hostname }]) => [id, hostname])), {
    biedronka: 'www.biedronka.pl',
    lidl: 'www.lidl.pl',
    kaufland: 'sklep.kaufland.pl',
    dino: 'marketdino.pl',
    zabka: 'www.zabka.pl',
    kupiec: 'www.pgzkupiec.pl',
    rossmann: 'www.rossmann.pl',
  });
});
