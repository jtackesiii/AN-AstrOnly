import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

const FIELDS = ['Contributor', 'Institution'];

// Returns the field as string[]: already-array values pass through item-wise
// (trimmed, empties dropped) so the script is idempotent; a non-empty string
// becomes a single-element array; ''/null/missing becomes [].
// Values are never split: commas are "Last, First" name order, and multi-word
// institution names ("Washington and Lee University") are single values.
function normalize(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : item))
      .filter((item) => typeof item === 'string' && item !== '');
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? [] : [trimmed];
  }
  return [];
}

const normalized = data.map((entry) =>
  Object.fromEntries(FIELDS.map((field) => [field, normalize(entry[field])])),
);

const errors = [];
const changes = new Map();
const bumpChange = (field, from, to, id) => {
  const mapKey = `${field}\0${JSON.stringify(from)}`;
  if (!changes.has(mapKey)) changes.set(mapKey, { field, from, to, count: 0, ids: [] });
  const change = changes.get(mapKey);
  change.count++;
  if (change.ids.length < 3) change.ids.push(id);
};

let changed = 0;
const stats = Object.fromEntries(
  FIELDS.map((field) => [field, { assignments: 0, empty: 0, multi: 0 }]),
);

normalized.forEach((terms, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  let recordChanged = false;

  for (const field of FIELDS) {
    const original = entry[field];
    const term = terms[field];
    const stat = stats[field];

    stat.assignments += term.length;
    if (term.length === 0) stat.empty++;
    if (term.length > 1) stat.multi++;

    if (JSON.stringify(term) !== JSON.stringify(original ?? [])) {
      recordChanged = true;
      bumpChange(field, original ?? [], term, id);
    }

    if (original != null && typeof original !== 'string' && !Array.isArray(original)) {
      errors.push(`id ${id}: ${field} has unexpected type ${typeof original}`);
    }
    const seen = new Set();
    term.forEach((item) => {
      if (typeof item !== 'string' || item !== item.trim() || item === '') {
        errors.push(`id ${id}: ${field} bad item ${JSON.stringify(item)}`);
      }
      if (typeof item === 'string') {
        const key = item.toLowerCase();
        if (seen.has(key)) errors.push(`id ${id}: ${field} duplicate item "${item}"`);
        seen.add(key);
      }
    });
  }

  if (recordChanged) changed++;

  const { Contributor: _c1, Institution: _i1, ...restOriginal } = entry;
  const { Contributor: _c2, Institution: _i2, ...restNormalized } = { ...entry, ...terms };
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNormalized)) {
    errors.push(`id ${id}: fields other than Contributor/Institution changed`);
  }
});

const sortedChanges = [...changes.values()].sort(
  (a, b) =>
    a.field.localeCompare(b.field) ||
    b.count - a.count ||
    JSON.stringify(a.from).localeCompare(JSON.stringify(b.from)),
);

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Changed: ${changed}`);
for (const field of FIELDS) {
  const { assignments, empty, multi } = stats[field];
  console.log(`${field}: ${assignments} assignments after, ${empty} empty [], ${multi} multi-item`);
}
console.log('\nChanges (value -> canonical):');
for (const c of sortedChanges) {
  console.log(`  ${c.count}\t${c.field}: ${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}  (e.g. id ${c.ids.join(', ')})`);
}

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 80)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  data.forEach((entry, i) => {
    for (const field of FIELDS) entry[field] = normalized[i][field];
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
