import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

// Explicit raw -> canonical mappings. Only values that change need an entry;
// anything not listed falls through to generic cleanup below.
const MAP = new Map([
  // Inverted person names -> "Last, First"
  ['Annie Woudenberg', 'Woudenberg, Annie'],
  ['Brendan Eagan', 'Eagan, Brendan'],
  ['Mike Hayes', 'Hayes, Mike'],
  ['Sarah Withee', 'Withee, Sarah'],
  ['VoonChin Phua', 'Phua, VoonChin'],
  // Typos / approved merges
  ['Eagan, Brandon', 'Eagan, Brendan'],
  ['Thiedeman, Michaal', 'Thiedeman, Michael'],
  ['Woudenberg, Andrea', 'Woudenberg, Annie'],
  // Birth years stripped -> "Last, First"
  ['Gardiner, David L. , 1957-', 'Gardiner, David L.'],
  ['Williams, John R., 1968 -', 'Williams, John R.'],
  // Organization variants unified
  ['College of Wooster. Art Museum', 'College of Wooster Art Museum'],
  ['The Reeves Center', 'Reeves Center'],
  ['Wittenberg College', 'Wittenberg University'],
  ['Nipponia -Tokyo National University for Fine Arts', 'Nipponia - Tokyo National University of Fine Arts'],
  ['Chu-Griffis Art Collection, Charles E. Shain Library. Connecticut College', 'Chu-Griffis Art Collection, Charles E. Shain Library, Connecticut College'],
  ['Special Collections, Charles E. Shain Library. Connecticut College', 'Special Collections, Charles E. Shain Library, Connecticut College'],
  ['The Wriston Art Gallery. Lawrence University', 'The Wriston Art Gallery, Lawrence University'],
  ['Musselman Library Special Collections. Gettysburg College.', 'Musselman Library Special Collections, Gettysburg College'],
  // Location codes -> venue only (case/shelf detail discarded; Institution already set)
  ['Bannow-North Lobby', 'Bannow'],
  ['Canisius 300', 'Canisius'],
  ['Canisius 3 corridor', 'Canisius'],
  ['RC Entry Hall, Wall Shelf 5', 'Reeves Center'],
  ['RC European Room, Adams Secretary, shelf 2', 'Reeves Center'],
  ['RC European Room, Case II, shelf 2', 'Reeves Center'],
  ['RC European Room, Case II, shelf 3', 'Reeves Center'],
  ['RC European Room.Case II, shelf 3', 'Reeves Center'],
  ['RC European Room.Case III, shelf 2', 'Reeves Center'],
  ['RC Gallery.Table, center', 'Reeves Center'],
  ['RC Meissen.Case I, shelf 3', 'Reeves Center'],
  ['RC Orientation Room.Case I, shelf 1', 'Reeves Center'],
  ['Watson Pavilion, Case XIII, shelf 4', 'Watson Pavilion'],
  ['Watson Pavilion.Case VI, shelf 1', 'Watson Pavilion'],
  ['Watson Pavilion.Case X, shelf 1', 'Watson Pavilion'],
  ['Watson Pavilion.Case XVII, shelf 3', 'Watson Pavilion'],
  ['Watson Pavilion.Case XVIII, shelf 4', 'Watson Pavilion'],
  ['Watson Pavillion', 'Watson Pavilion'],
  // City, not a contributor; Institution (Willamette University) already carries it
  ['Salem, Oregon', ''],
]);

// Prefix rules: catch variants whose exact bytes may differ (e.g. garbled
// encoding in the Regina suffix) without enumerating every shelf location.
const RULES = [
  [/^Regina A\. Quick Center for the Arts,/, 'Regina A. Quick Center for the Arts'],
  [/^Watson Pavil+ion/, 'Watson Pavilion'],
  [/^RC\s/, 'Reeves Center'],
];

function generic(value) {
  let v = String(value).trim().replace(/\s+/g, ' ');
  v = v.replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ');
  v = v.replace(/,\s*\d{4}\s*-?\s*$/, '');
  if (/[A-Za-z]{2,}\.$/.test(v)) v = v.slice(0, -1);
  v = v.replace(/,$/, '').trim();
  return v;
}

function normalizeItem(value) {
  const raw = typeof value === 'string' ? value : '';
  if (MAP.has(raw)) return MAP.get(raw);
  for (const [pattern, canonical] of RULES) {
    if (pattern.test(raw)) return canonical;
  }
  return generic(raw);
}

// Contributor is string[]: normalize item-wise ('' results dropped, e.g.
// 'Salem, Oregon' -> []). Scalar strings are wrapped so the script stays
// idempotent whether re-run on pre- or post-array-migration data.
function toArray(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string');
  return typeof value === 'string' && value !== '' ? [value] : [];
}

function normalize(value) {
  return toArray(value).map(normalizeItem).filter((item) => item !== '');
}

const normalized = data.map((entry) => normalize(entry.Contributor));

const errors = [];
const changes = new Map();
const beforeTerms = new Map();
const afterTerms = new Map();
const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
let changed = 0;

normalized.forEach((term, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  const original = toArray(entry.Contributor);

  if (original.length === 0) bump(beforeTerms, '');
  original.forEach((item) => bump(beforeTerms, item));
  if (term.length === 0) bump(afterTerms, '');
  term.forEach((item) => bump(afterTerms, item));

  if (JSON.stringify(term) !== JSON.stringify(original)) {
    changed++;
    const key = JSON.stringify(original);
    if (!changes.has(key)) changes.set(key, { from: original, to: term, count: 0, ids: [] });
    const change = changes.get(key);
    change.count++;
    if (change.ids.length < 3) change.ids.push(id);
  }

  term.forEach((item) => {
    if (typeof item !== 'string' || item !== item.trim()) errors.push(`id ${id}: untrimmed term ${JSON.stringify(item)}`);
    if (/  /.test(item)) errors.push(`id ${id}: double space in "${item}"`);
    if (/\?\?\?/.test(item)) errors.push(`id ${id}: garbled encoding remains in "${item}"`);
    if (/,\s*\d{4}\s*-?\s*$/.test(item)) errors.push(`id ${id}: birth year remains in "${item}"`);
    if (/[A-Za-z]{2,}\.$/.test(item)) errors.push(`id ${id}: trailing period remains in "${item}"`);
    if (/Pavillion/.test(item)) errors.push(`id ${id}: misspelling remains in "${item}"`);
  });

  const { Contributor: _orig, ...restOriginal } = entry;
  const { Contributor: _next, ...restNormalized } = { ...entry, Contributor: term };
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNormalized)) {
    errors.push(`id ${id}: fields other than Contributor changed`);
  }
});

const sortedChanges = [...changes.values()].sort((a, b) => b.count - a.count || JSON.stringify(a.from).localeCompare(JSON.stringify(b.from)));
const sortedAfter = [...afterTerms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Changed: ${changed}`);
console.log(`Distinct before: ${beforeTerms.size} after: ${afterTerms.size}`);
console.log('\nChanges (value -> canonical):');
for (const c of sortedChanges) {
  console.log(`  ${c.count}\t${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}  (e.g. id ${c.ids.join(', ')})`);
}
console.log('\nTerms after:');
for (const [t, c] of sortedAfter) console.log(`  ${c}\t${t === '' ? '(empty)' : t}`);

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  data.forEach((entry, i) => {
    entry.Contributor = normalized[i];
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
