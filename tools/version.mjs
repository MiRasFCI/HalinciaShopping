// Wpisuje do sw.js skrót treści plików aplikacji. Nowy skrót powoduje pobranie aktualizacji na telefonie.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const swUrl = new URL('sw.js', root);

export const listAssets = (sw) =>
  [...sw.match(/const ASSETS = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
export const readVersion = (sw) => sw.match(/const VERSION = '([^']+)'/)[1];

export function computeVersion(sw) {
  const hash = createHash('sha256').update(sw.replace(/const VERSION = '[^']+'/, ''));
  for (const file of listAssets(sw)) hash.update(file).update(readFileSync(new URL(file, root)));
  return hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sw = readFileSync(swUrl, 'utf8');
  const version = computeVersion(sw);
  writeFileSync(swUrl, sw.replace(/const VERSION = '[^']+'/, `const VERSION = '${version}'`));
  console.log(`sw.js: ${version}`);
}
