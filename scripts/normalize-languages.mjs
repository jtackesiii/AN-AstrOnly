import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

function normalize(value) {
  const rawTerms = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/\s*,\s*/)
      : [];
  const out = [];
  const seen = new Set();
  for (const raw of rawTerms) {
    const term = String(raw).trim().replace(/\s+/g, ' ');
    if (!term) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(term);
  }
  return out;
}

const normalized = data.map((entry) => normalize(entry.Language));

const errors = [];
let emptyBefore = 0;
let singleBefore = 0;
const splits = [];
let alreadyArray = 0;
const afterTerms = new Map();
let afterAssignments = 0;

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

normalized.forEach((terms, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  const original = entry.Language;

  if (Array.isArray(original)) alreadyArray++;
  else if (typeof original === 'string' && original.trim()) {
    if (terms.length > 1) splits.push({ id, from: original, to: terms });
    else singleBefore++;
  } else emptyBefore++;

  const seen = new Set();
  for (const term of terms) {
    afterAssignments++;
    bump(afterTerms, term);
    if (typeof term !== 'string' || !term || term !== term.trim()) errors.push(`id ${id}: bad term ${JSON.stringify(term)}`);
    if (term.includes(',')) errors.push(`id ${id}: comma remains in term "${term}"`);
    const key = term.toLowerCase();
    if (seen.has(key)) errors.push(`id ${id}: duplicate term "${term}"`);
    seen.add(key);
  }

  const { Language: _orig, ...restOriginal } = entry;
  const { Language: _next, ...restNormalized } = { ...entry, Language: terms };
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNormalized)) {
    errors.push(`id ${id}: fields other than Language changed`);
  }
});

const changed = normalized.filter((terms, i) => JSON.stringify(terms) !== JSON.stringify(data[i].Language)).length;
const sortedAfter = [...afterTerms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Empty -> []: ${emptyBefore}`);
console.log(`Single term -> 1-element: ${singleBefore}`);
console.log(`Already arrays: ${alreadyArray}`);
console.log(`Changed: ${changed}`);
console.log(`Distinct terms after: ${afterTerms.size} assignments: ${afterAssignments}`);
console.log('\nMulti-value splits:');
for (const s of splits) console.log(`  id ${s.id}: ${JSON.stringify(s.from)} -> ${JSON.stringify(s.to)}`);
console.log('\nTerms after:');
for (const [t, c] of sortedAfter) console.log(`  ${c}\t${t}`);

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  data.forEach((entry, i) => {
    entry.Language = normalized[i];
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
