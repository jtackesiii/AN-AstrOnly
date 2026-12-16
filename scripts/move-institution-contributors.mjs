import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

// Whole college/university names that belong in Institution, not Contributor.
// Explicit allowlist (not a regex) so sub-units such as
// "Bowdoin College Museum of Art", "College of Wooster Art Museum",
// "Mills College Art Museum", "Special Collections, Charles E. Shain
// Library, Connecticut College" and "Colby College Museum of Art"
// are left untouched in Contributor.
const COLLEGES = new Set([
  // Institution blank in the source records (427 entries expected)
  'Wittenberg University',
  'St. Olaf College',
  'Carleton College',
  'Luther College',
  'Eckerd College',
  'Swarthmore College',
  'Lake Forest College',
  'Berea College',
  'DePauw University',
  'Earlham College',
  'Lewis and Clark College',
  'Fairfield University',
  'Washington and Lee University',
  // Institution already exactly equals Contributor (35 entries expected);
  // Contributor is cleared and Institution kept as-is.
  'Union College',
  'Marietta College',
  'Guilford College',
  'Ohio Wesleyan University',
]);

const errors = [];
const changes = new Map();
let changed = 0;
let blankMoved = 0;
let exactCleared = 0;

const bump = (name, id) => {
  if (!changes.has(name)) changes.set(name, { count: 0, ids: [] });
  const c = changes.get(name);
  c.count++;
  if (c.ids.length < 3) c.ids.push(id);
};

// Contributor/Institution are string[]: read item-wise (scalar strings are
// wrapped so the script stays idempotent on pre-array-migration data too).
// The allowlist move only applies when Contributor is exactly [college], as
// the original scalar script assumed.
function toArray(value) {
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean);
  return typeof value === 'string' && value.trim() !== '' ? [value.trim()] : [];
}

const transformed = data.map((entry, i) => {
  const id = entry.id ?? `(index ${i})`;
  const contributors = toArray(entry.Contributor);
  const institutions = toArray(entry.Institution);
  const c = contributors.length === 1 ? contributors[0] : '';
  const inst = institutions.length === 1 ? institutions[0] : '';

  const next = { ...entry };
  if (COLLEGES.has(c) && (institutions.length === 0 || inst === c)) {
    if (institutions.length === 0) blankMoved++;
    else exactCleared++;
    changed++;
    bump(c, id);
    next.Institution = [c];
    next.Contributor = [];
  }

  // Assertions: no cleared Contributor outside the allowlist, and no
  // Institution overwritten with a different non-empty value.
  if (JSON.stringify(next.Contributor ?? []) !== JSON.stringify(toArray(entry.Contributor)) && !COLLEGES.has(c)) {
    errors.push(`id ${id}: cleared non-allowlisted Contributor ${JSON.stringify(entry.Contributor)}`);
  }
  if (institutions.length > 0 && inst !== c && JSON.stringify(next.Institution ?? []) !== JSON.stringify(toArray(entry.Institution))) {
    errors.push(`id ${id}: overwrote Institution ${JSON.stringify(entry.Institution)} with ${JSON.stringify(next.Institution)}`);
  }

  // Assertions: fields other than Contributor/Institution unchanged.
  const { Contributor: _c1, Institution: _i1, ...restOriginal } = entry;
  const { Contributor: _c2, Institution: _i2, ...restNext } = next;
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNext)) {
    errors.push(`id ${id}: fields other than Contributor/Institution changed`);
  }

  // Assertions: no allowlisted Contributor remains with blank/matching Institution.
  const nextContributors = toArray(next.Contributor);
  const nextInstitutions = toArray(next.Institution);
  nextContributors.forEach((nc) => {
    if (COLLEGES.has(nc) && (nextInstitutions.length === 0 || (nextInstitutions.length === 1 && nextInstitutions[0] === nc))) {
      errors.push(`id ${id}: allowlisted Contributor ${JSON.stringify(nc)} remains after transform`);
    }
  });

  return next;
});

if (transformed.length !== data.length) {
  errors.push(`record count changed: ${data.length} -> ${transformed.length}`);
}

const sortedChanges = [...changes.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Changed: ${changed} (blank Institution moved: ${blankMoved}, exact-match cleared: ${exactCleared})`);
console.log('\nChanges (college/university: count, e.g. ids):');
for (const [name, c] of sortedChanges) {
  console.log(`  ${c.count}\t${name}  (e.g. id ${c.ids.join(', ')})`);
}

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  writeFileSync(dataPath, `${JSON.stringify(transformed, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
