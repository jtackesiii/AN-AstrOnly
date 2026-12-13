import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

const PERIOD_ORDER = [
  'Han',
  'Tang',
  'Song',
  'Yuan',
  'Ming',
  'Qing',
  'Unified Silla',
  'Choson',
  'Ayutthaya',
  'Sukhothai',
  'Kadiri',
  'Edo-Tokugawa',
  'Meiji period',
];
const PERIODS = new Set(PERIOD_ORDER);
const SYNONYMS = new Map([
  ['Edo period', 'Edo-Tokugawa'],
  ['Choson dynasty', 'Choson'],
]);

function ordinalSuffix(n) {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'th';
  return { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th';
}

function centuryToken(n) {
  return `${n}${ordinalSuffix(n)} century`;
}

function parseCentury(term) {
  const match = /^(\d+)(?:st|nd|rd|th) century$/.exec(term);
  return match ? Number(match[1]) : null;
}

function parseRange(term) {
  const match = /^(\d{3,4})-(\d{3,4})$/.exec(term);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function centuriesSpanned(start, end) {
  const first = Math.floor((start - 1) / 100) + 1;
  const last = Math.floor((end - 1) / 100) + 1;
  const out = [];
  for (let c = first; c <= last; c++) out.push(c);
  return out;
}

function normalize(entry) {
  const original = entry.Coverage;
  const rawTerms = Array.isArray(original)
    ? original
    : typeof original === 'string' && original.trim()
      ? original.split(/\s*,\s*/)
      : [];
  const terms = rawTerms
    .map((raw) => String(raw).trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  if (terms.length === 0) return { terms: [], flagged: null, rangeActions: [] };

  const statedCenturies = new Set();
  const periods = new Set();
  const ranges = [];
  const unknown = [];
  for (const term of terms) {
    const century = parseCentury(term);
    const range = parseRange(term);
    const canonical = SYNONYMS.get(term) ?? term;
    if (century !== null) statedCenturies.add(century);
    else if (range) ranges.push({ raw: term, start: range[0], end: range[1] });
    else if (PERIODS.has(canonical)) periods.add(canonical);
    else unknown.push(term);
  }

  const reasons = [];
  if (unknown.length) reasons.push(`unknown token(s): ${unknown.join(', ')}`);
  if (periods.size > 1) reasons.push(`multiple periods: ${[...periods].join(', ')}`);

  const rangeActions = [];
  for (const range of ranges) {
    if (range.start > range.end) {
      reasons.push(`reversed range: ${range.raw}`);
      continue;
    }
    const spanned = centuriesSpanned(range.start, range.end);
    if (statedCenturies.size > 0 && !spanned.some((c) => statedCenturies.has(c))) {
      reasons.push(`range ${range.raw} contradicts stated century`);
      continue;
    }
    if (spanned.length >= 3) {
      if (periods.size === 1 && statedCenturies.size === 0) {
        rangeActions.push({ range: range.raw, action: 'dropped (period lifespan)' });
      } else {
        reasons.push(`range ${range.raw} spans ${spanned.length} centuries`);
      }
      continue;
    }
    rangeActions.push({ range: range.raw, action: spanned.map(centuryToken).join(', ') });
    for (const c of spanned) statedCenturies.add(c);
  }

  if (reasons.length) {
    return { terms: [terms.join(', ')], flagged: reasons.join('; '), rangeActions: [] };
  }

  const out = [...statedCenturies].sort((a, b) => a - b).map(centuryToken);
  for (const period of PERIOD_ORDER) {
    if (periods.has(period)) out.push(period);
  }
  return { terms: out, flagged: null, rangeActions };
}

const results = data.map(normalize);

const errors = [];
let emptyBefore = 0;
let alreadyArray = 0;
const flagged = [];
const afterTerms = new Map();
let afterAssignments = 0;
const rangeActionCounts = new Map();

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

results.forEach((result, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  const original = entry.Coverage;

  if (Array.isArray(original)) alreadyArray++;
  else if (!(typeof original === 'string' && original.trim())) emptyBefore++;

  if (result.flagged) {
    flagged.push({ id, from: original, reason: result.flagged });
  } else {
    for (const action of result.rangeActions) {
      bump(rangeActionCounts, `${action.range} -> ${action.action}`);
    }
  }

  if (!result.flagged) {
    const seen = new Set();
    for (const term of result.terms) {
      afterAssignments++;
      bump(afterTerms, term);
      if (typeof term !== 'string' || !term || term !== term.trim()) errors.push(`id ${id}: bad term ${JSON.stringify(term)}`);
      if (term.includes(',')) errors.push(`id ${id}: comma remains in term "${term}"`);
      if (parseRange(term)) errors.push(`id ${id}: unbucketed range remains "${term}"`);
      const century = parseCentury(term);
      if (century !== null && term !== centuryToken(century)) errors.push(`id ${id}: bad ordinal "${term}"`);
      if (century === null && !PERIODS.has(term)) errors.push(`id ${id}: non-canonical term "${term}"`);
      const key = term.toLowerCase();
      if (seen.has(key)) errors.push(`id ${id}: duplicate term "${term}"`);
      seen.add(key);
    }
  }

  const { Coverage: _orig, ...restOriginal } = entry;
  const { Coverage: _next, ...restNormalized } = { ...entry, Coverage: result.terms };
  if (JSON.stringify(restOriginal) !== JSON.stringify(restNormalized)) {
    errors.push(`id ${id}: fields other than Coverage changed`);
  }
});

const changed = results.filter((result, i) => JSON.stringify(result.terms) !== JSON.stringify(data[i].Coverage)).length;
const sortedAfter = [...afterTerms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const sortedRangeActions = [...rangeActionCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Empty -> []: ${emptyBefore}`);
console.log(`Already arrays: ${alreadyArray}`);
console.log(`Changed: ${changed}`);
console.log(`Flagged (left unchanged): ${flagged.length}`);
console.log(`Distinct terms after: ${afterTerms.size} assignments: ${afterAssignments}`);
console.log('\nFlagged records:');
for (const f of flagged) console.log(`  id ${f.id}: ${JSON.stringify(f.from)} (${f.reason})`);
console.log('\nRange bucketing:');
for (const [action, count] of sortedRangeActions) console.log(`  ${count}\t${action}`);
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
    entry.Coverage = results[i].terms;
  });
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
