import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'data/ideas_project_assets.json');
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

const LONG_THRESHOLD = 2000;
const TARGET_FIELDS = ['description', 'Title', 'Source', 'Rights'];

// Curated, unambiguous typo fixes for short descriptions only.
// Proper nouns and transliterations (Minaksi, Sundaresvara, myoo, Taizokai, ...)
// are intentionally absent: they are preserved as-is.
const PHRASE_FIXES = [
  ['divine begins (kami) which traditionally inhabit', 'divine beings (kami) who traditionally inhabit'],
  ['attributing it the', 'attributing it to the'],
  ['is created the natural way', 'is created in the natural way'],
  ['elaborated mount', 'elaborate mount'],
  ['right hand side', 'right side'],
  ['left hand side', 'left side'],
  ['w. arms wrapped', 'with arms wrapped'],
  ['Dainich Nyorai', 'Dainichi Nyorai'],
  ['Cinnasam Bhattar', 'Cinnasami Bhattar'],
  ['sits several statues', 'sit several statues'],
  ['intentional heaped', 'intentionally heaped'],
  ['shuji mandara', 'shuji mandala'],
  ['the the', 'the'],
];
const WORD_FIXES = [
  ['transcentdental', 'transcendental'],
  ['comonly', 'commonly'],
  ['dieties', 'deities'],
  ['reaying', 'relaying'],
  ['seved', 'served'],
  ['laquer', 'lacquer'],
  ['thicl', 'thick'],
  ['accomodate', 'accommodate'],
  ['withing', 'within'],
  ['intercessionary', 'intercessory'],
  ['Kongkokai', 'Kongokai'],
  ['subtererrean', 'subterranean'],
  ['Shangai', 'Shanghai'],
];
// Unambiguous spelling fixes for titles (titles otherwise keep their case
// and wording untouched).
const TITLE_FIXES = [['contermporary', 'contemporary']];
// British -> American spellings for common words only. `centre` is handled
// separately so the proper noun "Hawker Centre" is preserved.
const AMERICAN_SPELLINGS = [
  ['acknowledgement', 'acknowledgment'],
  ['acknowledgements', 'acknowledgments'],
  ['colour', 'color'],
  ['colours', 'colors'],
  ['coloured', 'colored'],
  ['colouring', 'coloring'],
  ['favour', 'favor'],
  ['favours', 'favors'],
  ['favoured', 'favored'],
  ['favourite', 'favorite'],
  ['favourites', 'favorites'],
  ['favourable', 'favorable'],
  ['favourably', 'favorably'],
  ['behaviour', 'behavior'],
  ['behaviours', 'behaviors'],
  ['organised', 'organized'],
  ['organise', 'organize'],
  ['organises', 'organizes'],
  ['organising', 'organizing'],
  ['organisation', 'organization'],
  ['organisations', 'organizations'],
  ['recognised', 'recognized'],
  ['recognise', 'recognize'],
  ['specialised', 'specialized'],
  ['characterised', 'characterized'],
  ['emphasised', 'emphasized'],
  ['utilised', 'utilized'],
  ['centralised', 'centralized'],
  ['finalised', 'finalized'],
  ['defence', 'defense'],
  ['artefact', 'artifact'],
  ['artefacts', 'artifacts'],
];

const stageHits = new Map();
function stage(name, input, fn) {
  const output = fn(input);
  if (output !== input) stageHits.set(name, (stageHits.get(name) ?? 0) + 1);
  return output;
}

function decodeEntities(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

function collapseCaretSeparators(s) {
  // Turn `^^` credit/transcript separators into a sentence break.
  return s.replace(/(\S)\s*\^\^\s*/g, (_, prev) =>
    /[.!?]/.test(prev) ? `${prev} ` : `${prev}. `,
  );
}

function fixDoublePunctuation(s) {
  return s
    .replace(/([.!?]);/g, '$1')
    .replace(/([,;:])\1+/g, '$1')
    // Collapse only exact two-dot runs; never erode 3+ dot ellipses.
    .replace(/(?<!\.)\.\.(?!\.)/g, '.');
}

function fixSpaceBeforePunctuation(s) {
  return s.replace(/\s+([.,;:!?)\]])/g, (m, punct, offset, str) => {
    // Never merge a spaced digit-dot into a decimal ("0 .5" in OCR tables).
    if (punct === '.' && /\d/.test(str[offset - 1] ?? '')) return m;
    return punct;
  });
}

const DOMAIN_SEGMENTS = new Set([
  'edu', 'com', 'org', 'net', 'gov', 'mil', 'int', 'co', 'io',
  'html', 'htm', 'jpg', 'jpeg', 'png', 'gif', 'pdf',
]);

function tokenBefore(str, offset) {
  return str.slice(0, offset).match(/\S+$/)?.[0] ?? '';
}

function fixPunctuationSpacing(s) {
  // Add a space after sentence punctuation directly followed by a letter,
  // but never inside a whitespace-free token: emails ("a@b.edu"), URLs
  // ("http://x.example.com/page.html", "www.example.com"), file names, and
  // compact initialisms ("C.M.S.", "U.S.A.") are preserved verbatim.
  let out = s.replace(/([.!?])([A-Za-z])/g, (m, punct, next, offset, str) => {
    const beforeWord = str.slice(0, offset).match(/([A-Za-z]+)$/)?.[1] ?? '';
    if (punct === '.' && beforeWord.length === 1) return m; // initialism / abbreviation
    const forwardRaw = str.slice(offset + 1).match(/^[A-Za-z]+/)?.[0] ?? '';
    // Compact all-caps initialism chains ("ID.BG.PT") stay compact.
    if (punct === '.' && /^[A-Z]+$/.test(beforeWord) && /^[A-Z]{1,3}$/.test(forwardRaw)) return m;
    const token = tokenBefore(str, offset);
    if (token.includes('@') || token.includes('/') || token.includes('.')) return m;
    if (/(^|\W)www$/i.test(token)) return m;
    if (DOMAIN_SEGMENTS.has(forwardRaw.toLowerCase())) return m;
    return `${punct} ${next}`;
  });
  // Page/plate abbreviations: "p.217" -> "p. 217", but keep decimals ("16.25").
  out = out.replace(/(\.)(\d)/g, (m, dot, digit, offset, str) => {
    if (/\d/.test(str[offset - 1] ?? '')) return m;
    if (tokenBefore(str, offset).includes('@')) return m;
    return `${dot} ${digit}`;
  });
  // Commas/colons/semicolons: guard thousands separators ("1,200"),
  // times/ratios ("12:30"), URLs ("http://"), and query/email tokens.
  out = out.replace(/([,;:])([A-Za-z0-9])/g, (m, punct, next, offset, str) => {
    const prev = str[offset - 1] ?? '';
    if (punct === ',' && /\d/.test(prev) && /\d/.test(next)) return m;
    if (punct === ':' && (prev === '/' || /\d/.test(prev))) return m;
    const token = tokenBefore(str, offset);
    if (token.includes('@') || token.includes('://') || token.includes('?') || token.includes('=')) return m;
    return `${punct} ${next}`;
  });
  return out;
}

function capitaliseFirst(s) {
  return s.replace(/^[a-z]/, (c) => c.toUpperCase());
}

const SENTENCE_ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'st', 'prof', 'sr', 'jr', 'vs', 'etc', 'approx',
  'dept', 'fig', 'figs', 'pp', 'no', 'vol', 'ed', 'al', 'ca', 'inc', 'corp', 'ltd', 'co', 'lbs', 'exh',
]);

function capitaliseSentences(s) {
  return s.replace(/([.!?]\s+)([a-z])([A-Za-z0-9]*)/g, (m, punct, letter, rest, offset, str) => {
    // Skip abbreviations/initials ("e.g. the", "U.S. troops", "Mr. and Mrs."):
    // a single letter or known abbreviation before the period is not a
    // sentence end.
    const before = str.slice(0, offset).match(/([A-Za-z]+)$/);
    if (before && (before[1].length === 1 || SENTENCE_ABBREVIATIONS.has(before[1].toLowerCase()))) return m;
    // Skip single-letter words ("... . x 5 ...") and ID codes
    // ("ecasia000573") that happen to follow a period.
    if (rest === '' || /^\d/.test(rest)) return m;
    return `${punct}${letter.toUpperCase()}${rest}`;
  });
}

function addTerminalPeriod(s) {
  return /[A-Za-z0-9]$/.test(s) ? `${s}.` : s;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function applyWordMap(s, pairs) {
  let out = s;
  for (const [from, to] of pairs) {
    const lower = new RegExp(`\\b${escapeRegExp(from)}\\b`, 'g');
    out = out.replace(lower, to);
    const capFrom = from.charAt(0).toUpperCase() + from.slice(1);
    const capTo = to.charAt(0).toUpperCase() + to.slice(1);
    if (capFrom !== from) {
      const cap = new RegExp(`\\b${escapeRegExp(capFrom)}\\b`, 'g');
      out = out.replace(cap, capTo);
    }
  }
  return out;
}

function applyPhraseMap(s, pairs) {
  // Word-boundary regex, NOT substring replacement: "the the" must not
  // match inside "together these" or "the theme".
  let out = s;
  for (const [from, to] of pairs) {
    const pattern = new RegExp(
      `\\b${from.trim().split(/\s+/).map(escapeRegExp).join('\\s+')}\\b`,
      'g',
    );
    out = out.replace(pattern, (m) =>
      /^[A-Z]/.test(m) ? to.charAt(0).toUpperCase() + to.slice(1) : to,
    );
  }
  return out;
}

function bump(map, key, n = 1) {
  map.set(key, (map.get(key) ?? 0) + n);
}

function americanise(s) {
  let out = applyWordMap(s, AMERICAN_SPELLINGS);
  // centre -> center, preserving the proper noun "Hawker Centre".
  out = out.replace(/\bcentre\b/g, (m, offset, str) =>
    str.slice(Math.max(0, offset - 20), offset).includes('Hawker ') ? m : 'center',
  );
  out = out.replace(/\bCentre\b/g, (m, offset, str) =>
    str.slice(Math.max(0, offset - 20), offset).includes('Hawker ') ? m : 'Center',
  );
  out = out.replace(/\bcentres\b/g, 'centers');
  return out;
}

function mechanical(s, { preserveNewlines = false } = {}) {
  let out = stage('decode entities', s, decodeEntities);
  out = stage('^^ separators', out, collapseCaretSeparators);
  out = stage('collapse whitespace', out, (v) =>
    preserveNewlines
      ? v.replace(/[ \t]+/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n').trim()
      : v.replace(/\s+/g, ' ').trim(),
  );
  // Order matters for idempotency: removing space-before-punctuation can
  // manufacture doubled punctuation (", ," -> ",,"), so it must run BEFORE
  // the double-punctuation collapse; spacing runs last and creates neither.
  out = stage('space before punctuation', out, fixSpaceBeforePunctuation);
  out = stage('.; and ;Keywords: fixes', out, (v) =>
    fixDoublePunctuation(v).replace(/;\s*Keywords:/g, '. Keywords:'),
  );
  out = stage('punctuation spacing', out, fixPunctuationSpacing);
  out = stage('-- spacing', out, (v) => v.replace(/--(?=[A-Za-z])/g, '-- '));
  return out;
}

function normalizeDescription(value, isLongOverride) {
  if (typeof value !== 'string' || !value.trim()) return value;
  const isLong = isLongOverride ?? value.length > LONG_THRESHOLD;
  let out = mechanical(value, { preserveNewlines: isLong });
  if (!isLong) {
    out = stage('curated phrase fixes', out, (v) => applyPhraseMap(v, PHRASE_FIXES));
    out = stage('curated word fixes', out, (v) => applyWordMap(v, WORD_FIXES));
    out = stage('American spellings (description)', out, americanise);
    out = stage('sentence capitalisation', out, capitaliseSentences);
    out = stage('terminal period', out, addTerminalPeriod);
    out = capitaliseFirst(out);
  }
  return out;
}

function normalizeTitle(value) {
  if (typeof value !== 'string' || !value.trim()) return value;
  let out = stage('decode entities (Title)', value, decodeEntities);
  out = stage('collapse whitespace (Title)', out, (v) => v.replace(/\s+/g, ' ').trim());
  out = stage('space before punctuation (Title)', out, fixSpaceBeforePunctuation);
  out = stage('curated word fixes (Title)', out, (v) => applyWordMap(v, TITLE_FIXES));
  return out;
}

function normalizeRights(value) {
  if (typeof value !== 'string' || !value.trim()) return value;
  let out = mechanical(value);
  out = stage('American spellings (Rights)', out, americanise);
  out = stage('sentence capitalisation (Rights)', out, capitaliseSentences);
  return out;
}

function normalizeSource(value) {
  if (typeof value !== 'string' || !value.trim()) return value;
  let out = mechanical(value);
  out = stage('initial capitalisation (Source)', out, capitaliseFirst);
  out = stage('terminal period (Source)', out, addTerminalPeriod);
  return out;
}

const FIELD_NORMALIZERS = {
  description: normalizeDescription,
  Title: normalizeTitle,
  Source: normalizeSource,
  Rights: normalizeRights,
};

const normalized = data.map((entry) => {
  const next = { ...entry };
  for (const field of TARGET_FIELDS) {
    if (field in entry) next[field] = FIELD_NORMALIZERS[field](entry[field]);
  }
  return next;
});

// ---- validation ----
const errors = [];
const changedByField = Object.fromEntries(TARGET_FIELDS.map((f) => [f, 0]));
const longDescriptions = data.filter(
  (e) => typeof e.description === 'string' && e.description.length > LONG_THRESHOLD,
).length;
const flaggedSources = [];

normalized.forEach((next, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  if (String(next.id) !== String(entry.id) || String(next.slug) !== String(entry.slug)) {
    errors.push(`id ${id}: id/slug changed`);
  }
  for (const key of Object.keys(entry)) {
    if (TARGET_FIELDS.includes(key)) continue;
    if (JSON.stringify(next[key]) !== JSON.stringify(entry[key])) {
      errors.push(`id ${id}: non-target field "${key}" changed`);
    }
  }
  for (const field of TARGET_FIELDS) {
    if (JSON.stringify(next[field]) !== JSON.stringify(entry[field])) changedByField[field]++;
    const v = next[field];
    if (typeof v !== 'string') continue;
    if (/  +/.test(v)) errors.push(`id ${id}: ${field} still contains double spaces`);
    if (v.includes('^^')) errors.push(`id ${id}: ${field} still contains ^^`);
    if (v.includes('.;')) errors.push(`id ${id}: ${field} still contains .;`);
    if (/;\s*Keywords:/.test(v)) errors.push(`id ${id}: ${field} still contains "; Keywords:"`);
    // Digit-space-dot ("0 .5" OCR leaders) is deliberately preserved by
    // fixSpaceBeforePunctuation, so exclude it from this surface check.
    if (/\s+[.,;:!?]/.test(v.replace(/(\d)\s+\./g, '$1.'))) {
      errors.push(`id ${id}: ${field} still has space before punctuation`);
    }
  }
  const src = next.Source;
  if (typeof src === 'string' && /&/.test(src) && !/Thames & Hudson|& Hudson/.test(src)) {
    flaggedSources.push({ id, source: src });
  }
});

// ---- content-preservation gates ----
// Surface checks above only verify tidiness. These gates verify we did not
// destroy content: invariant counts (emails/URLs/ellipses/decimals) must be
// unchanged, the alphanumeric token multiset may differ only by the declared
// typo/American maps, and a second normalization pass must be a no-op.
const CENTRE_PAIRS = [
  ['centre', 'center'],
  ['centres', 'centers'],
];
const AUDIT_PAIRS_BY_FIELD = {
  description: [...PHRASE_FIXES, ...WORD_FIXES, ...AMERICAN_SPELLINGS, ...CENTRE_PAIRS],
  Title: TITLE_FIXES,
  Rights: [...AMERICAN_SPELLINGS, ...CENTRE_PAIRS],
  Source: [],
};

function invariantCounts(s) {
  return {
    emails: s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)?.length ?? 0,
    urls: s.match(/https?:\/\/[^\s"'<>]+/g)?.length ?? 0,
    ellipses: s.match(/\.(?:\s*\.){2,}/g)?.length ?? 0,
    decimals: s.match(/\d+\.\d+/g)?.length ?? 0,
  };
}

function tokenize(s) {
  return decodeEntities(s).replace(/['’]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function tokensOf(term) {
  return term.replace(/['’]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function excessTokens(a, b) {
  const counts = new Map();
  for (const t of a) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const t of b) counts.set(t, (counts.get(t) ?? 0) - 1);
  return [...counts.entries()].filter(([, n]) => n > 0);
}

function allowedTokenDiffs(before, pairs) {
  const allowedRemoved = new Map();
  const allowedAdded = new Map();
  const collapsed = decodeEntities(before).replace(/\s+/g, ' ');
  for (const [from, to] of pairs) {
    const re = new RegExp(`\\b${escapeRegExp(from)}\\b`, 'gi');
    const hits = [...collapsed.matchAll(re)].length;
    if (!hits) continue;
    for (const t of tokensOf(from)) bump(allowedRemoved, t, hits);
    for (const t of tokensOf(to)) bump(allowedAdded, t, hits);
  }
  return { allowedRemoved, allowedAdded };
}

normalized.forEach((next, i) => {
  const entry = data[i];
  const id = entry.id ?? `(index ${i})`;
  for (const field of TARGET_FIELDS) {
    const before = entry[field];
    const after = next[field];
    if (typeof before !== 'string' || typeof after !== 'string') continue;

    const invBefore = invariantCounts(before);
    const invAfter = invariantCounts(after);
    for (const key of Object.keys(invBefore)) {
      if (invBefore[key] !== invAfter[key]) {
        errors.push(`id ${id}: ${field} invariant "${key}" changed (${invBefore[key]} -> ${invAfter[key]})`);
      }
    }

    const isLongDesc = field === 'description' && before.length > LONG_THRESHOLD;
    const pairs = isLongDesc ? [] : AUDIT_PAIRS_BY_FIELD[field];
    const { allowedRemoved, allowedAdded } = allowedTokenDiffs(before, pairs);
    const beforeTokens = tokenize(before);
    const afterTokens = tokenize(after);
    for (const [tok, n] of excessTokens(beforeTokens, afterTokens)) {
      if (n > (allowedRemoved.get(tok) ?? 0)) {
        errors.push(`id ${id}: ${field} unexpected token loss "${tok}" x${n}`);
      }
    }
    for (const [tok, n] of excessTokens(afterTokens, beforeTokens)) {
      if (n > (allowedAdded.get(tok) ?? 0)) {
        errors.push(`id ${id}: ${field} unexpected token gain "${tok}" x${n}`);
      }
    }
  }

  // Idempotency: re-normalizing the output (classifying long descriptions
  // by their ORIGINAL length) must change nothing.
  const again = { ...next };
  for (const field of TARGET_FIELDS) {
    if (!(field in next)) continue;
    again[field] =
      field === 'description'
        ? normalizeDescription(
            next[field],
            typeof entry.description === 'string' && entry.description.length > LONG_THRESHOLD,
          )
        : FIELD_NORMALIZERS[field](next[field]);
    if (JSON.stringify(again[field]) !== JSON.stringify(next[field])) {
      errors.push(`id ${id}: ${field} is not idempotent`);
    }
  }
});

function capitalisationSamples(limit = 15) {
  const found = [];
  const seen = new Set();
  normalized.forEach((next, i) => {
    const before = data[i].description;
    const after = next.description;
    if (typeof before !== 'string' || typeof after !== 'string' || before.length > LONG_THRESHOLD) return;
    for (const m of before.matchAll(/([A-Za-z]{2,}[.!?]\s+)([a-z][A-Za-z]*)/g)) {
      const afterChar = before[m.index + m[0].length] ?? '';
      if (/\d/.test(afterChar)) continue; // ID code such as ecasia000573
      const candidate = `${m[1].replace(/\s+/g, ' ')}${m[2].charAt(0).toUpperCase()}${m[2].slice(1)}`;
      if (seen.has(candidate)) continue; // e.g. the repeated "USA. Email" credit block
      seen.add(candidate);
      if (after.includes(candidate)) found.push(candidate.trim());
    }
  });
  if (found.length <= limit) return found;
  const picks = [];
  const step = found.length / limit;
  for (let k = 0; k < limit; k++) picks.push(found[Math.floor(k * step)]);
  return picks;
}

// Re-derive substitution totals from the before/after diff (case-insensitive
// occurrences of each source term), for the report only.
function totalSubstitutions(pairs, field) {
  let total = 0;
  const perKey = new Map();
  const patterns = pairs.map(([from]) => new RegExp(`\\b${escapeRegExp(from)}\\b`, 'gi'));
  normalized.forEach((next, i) => {
    const before = data[i][field];
    const after = next[field];
    if (typeof before !== 'string' || typeof after !== 'string') return;
    if (before.length > LONG_THRESHOLD && field === 'description') return;
    pairs.forEach(([from], idx) => {
      const re = patterns[idx];
      const b = [...before.matchAll(re)].length;
      const a = [...after.matchAll(re)].length;
      if (b > a) {
        bump(perKey, from, b - a);
        total += b - a;
      }
    });
  });
  return { total, perKey };
}

const typoTotals = totalSubstitutions([...PHRASE_FIXES, ...WORD_FIXES], 'description');
const americanTotals = {
  description: totalSubstitutions(AMERICAN_SPELLINGS, 'description'),
  Rights: totalSubstitutions(AMERICAN_SPELLINGS, 'Rights'),
};
const trunc = (s, n = 220) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n)}…` : s);

console.log(`Mode: ${write ? 'WRITE' : 'DRY-RUN (pass --write to apply)'}`);
console.log(`Records: ${data.length}`);
console.log(`Long descriptions (mechanical only): ${longDescriptions}`);
console.log(`Changed by field: ${JSON.stringify(changedByField)}`);
console.log(`Curated typo/grammar substitutions (description): ${typoTotals.total}`);
for (const [k, c] of [...typoTotals.perKey.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${c}\t${k}`);
}
console.log(
  `American spelling substitutions: description=${americanTotals.description.total} Rights=${americanTotals.Rights.total}`,
);
console.log('\nStage hits (records affected):');
for (const [k, c] of [...stageHits.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${c}\t${k}`);
console.log(`\nFlagged Source values needing manual repair (${flaggedSources.length}):`);
for (const f of flaggedSources) console.log(`  id ${f.id}: ${trunc(f.source, 180)}`);
console.log('\nSentence-capitalisation samples (evenly spaced):');
for (const s of capitalisationSamples()) console.log(`  ...${s}`);

for (const field of TARGET_FIELDS) {
  const samples = [];
  normalized.forEach((next, i) => {
    if (samples.length >= 5) return;
    if (JSON.stringify(next[field]) !== JSON.stringify(data[i][field])) {
      samples.push({ id: data[i].id, from: data[i][field], to: next[field] });
    }
  });
  console.log(`\nSample ${field} changes (first ${samples.length}):`);
  for (const s of samples) {
    console.log(`  id ${s.id}\n    - ${trunc(s.from)}\n    + ${trunc(s.to)}`);
  }
}

if (errors.length) {
  console.error(`\nVALIDATION ERRORS (${errors.length}):`);
  for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
  process.exit(1);
}
console.log('\nValidation: OK');

if (write) {
  writeFileSync(dataPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
}
