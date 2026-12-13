import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const mappingPath = join(root, 'data/subject-mapping.json');
const write = process.argv.includes('--write');

const mapping = JSON.parse(readFileSync(mappingPath, 'utf-8'));
const rename = new Map(Object.entries(mapping.rename ?? {}));
const dropPatterns = (mapping.dropPatterns ?? []).map((p) => new RegExp(p));
const allowedCommaTerms = new Set(mapping.allowedCommaTerms ?? []);
const recordOverrides = mapping.recordOverrides ?? {};
const subjectOverrides = mapping.subjectOverrides ?? {};

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

const renameHits = new Map();
const dropped = new Map();
const usedRecordOverrides = new Set();
const usedSubjectOverrides = new Set();
const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

function cleanTerm(raw) {
  return String(raw).trim().replace(/\s+/g, ' ').replace(/^-\s*/, '');
}

function normalize(entry) {
  const original = entry.Subject ?? '';
  const idKey = entry.id != null && entry.id !== '' ? String(entry.id) : null;

  if (Array.isArray(original)) {
    if (idKey && Object.hasOwn(recordOverrides, idKey)) usedRecordOverrides.add(idKey);
    for (const [key, value] of Object.entries(subjectOverrides)) {
      if (JSON.stringify(original) === JSON.stringify(value)) usedSubjectOverrides.add(key);
    }
  }
  if (typeof original === 'string' && idKey && Object.hasOwn(recordOverrides, idKey)) {
    usedRecordOverrides.add(idKey);
    return [...recordOverrides[idKey]];
  }
  if (typeof original === 'string' && Object.hasOwn(subjectOverrides, original)) {
    usedSubjectOverrides.add(original);
    return [...subjectOverrides[original]];
  }

  const rawTerms = Array.isArray(original) ? original : original.split(';');
  const out = [];
  const seen = new Set();
  for (const raw of rawTerms) {
    const cleaned = cleanTerm(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();

    if (dropPatterns.some((re) => re.test(key))) {
      bump(dropped, cleaned);
      continue;
    }
    let term = cleaned;
    if (rename.has(key)) {
      const canonical = rename.get(key);
      if (canonical === null) {
        bump(dropped, cleaned);
        continue;
      }
      term = canonical;
      if (canonical !== cleaned) bump(renameHits, `${cleaned} -> ${canonical}`);
    }
    const dedupKey = term.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push(term);
  }
  return out;
}

const beforeStrings = new Set();
const beforeTerms = new Map();
let beforeAssignments = 0;
let beforeEmpty = 0;
for (const entry of data) {
  const s = entry.Subject;
  if (Array.isArray(s)) {
    for (const t of s) {
      bump(beforeTerms, t);
      beforeAssignments++;
    }
    if (s.length === 0) beforeEmpty++;
  } else {
    const str = String(s ?? '');
    if (!str.trim()) beforeEmpty++;
    else beforeStrings.add(str.trim());
    for (const t of str.split(';')) {
      const c = cleanTerm(t);
      if (c) {
        bump(beforeTerms, c);
        beforeAssignments++;
      }
    }
  }
}

const normalized = data.map(normalize);

const errors = [];
const afterTerms = new Map();
let afterAssignments = 0;
normalized.forEach((terms, i) => {
  const id = data[i].id ?? `(index ${i})`;
  const seen = new Set();
  for (const term of terms) {
    afterAssignments++;
    bump(afterTerms, term);
    if (typeof term !== 'string' || !term || term !== term.trim()) errors.push(`id ${id}: bad term ${JSON.stringify(term)}`);
    if (term.startsWith('-')) errors.push(`id ${id}: leading dash remains in "${term}"`);
    if (term.includes(';')) errors.push(`id ${id}: semicolon remains in "${term}"`);
    if (term.includes(',') && !allowedCommaTerms.has(term)) errors.push(`id ${id}: uncurated comma term "${term}"`);
    if (dropPatterns.some((re) => re.test(term.toLowerCase()))) errors.push(`id ${id}: dropped term remains "${term}"`);
    const canon = rename.get(term.toLowerCase());
    if (canon !== undefined && canon !== term) errors.push(`id ${id}: unconverted variant "${term}" (expected "${canon}")`);
    const k = term.toLowerCase();
    if (seen.has(k)) errors.push(`id ${id}: duplicate term "${term}"`);
    seen.add(k);
  }
});

const unusedRecordOverrides = Object.keys(recordOverrides).filter((k) => !usedRecordOverrides.has(k));
const unusedSubjectOverrides = Object.keys(subjectOverrides).filter((k) => !usedSubjectOverrides.has(k));
if (unusedRecordOverrides.length) errors.push(`Unused recordOverrides (bomb records changed?): ${unusedRecordOverrides.join(', ')}`);
if (unusedSubjectOverrides.length) errors.push(`Unused subjectOverrides: ${unusedSubjectOverrides.join(' | ')}`);

const sortedAfter = [...afterTerms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const singletons = sortedAfter.filter(([, c]) => c === 1);

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Empty before: ${beforeEmpty} -> empty after: ${normalized.filter((t) => t.length === 0).length}`);
console.log(`Distinct full strings before: ${beforeStrings.size || '(already arrays)'}`);
console.log(`Distinct terms before (dash-stripped): ${beforeTerms.size} assignments: ${beforeAssignments}`);
console.log(`Distinct terms after: ${afterTerms.size} assignments: ${afterAssignments}`);
console.log(`Singleton terms after: ${singletons.length}`);
console.log(`Overrides used: ${usedRecordOverrides.size}/${Object.keys(recordOverrides).length} by-id, ${usedSubjectOverrides.size}/${Object.keys(subjectOverrides).length} by-string`);
console.log('\nRename hits (changed only):');
for (const [k, c] of [...renameHits.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${c}\t${k}`);
console.log('\nDropped terms:');
for (const [k, c] of [...dropped.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${c}\t${k}`);
console.log('\nTop 30 terms after:');
for (const [t, c] of sortedAfter.slice(0, 30)) console.log(`  ${c}\t${t}`);
console.log('\nTerms with count <= 2 after:');
for (const [t, c] of sortedAfter.filter(([, n]) => n <= 2)) console.log(`  ${c}\t${t}`);

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  data.forEach((entry, i) => {
    entry.Subject = normalized[i];
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
