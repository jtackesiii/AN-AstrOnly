// Preflight audit for the Sveltia CMS integration. Read-only; safe to re-run.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const MONO = 'data/ideas_project_assets.json';
const DIR = 'data/ideas_project_assets';
const MEDIA = 'assets/media';

const hasMono = existsSync(MONO);
const hasDir = existsSync(DIR);
console.log('== Source shape ==', { monolith: hasMono, directory: hasDir });

let entries = [];
if (hasMono) entries = JSON.parse(readFileSync(MONO, 'utf8'));
else if (hasDir)
  entries = readdirSync(DIR).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')));
console.log('entries:', entries.length);

console.log('== Field types (first entry) ==');
const e0 = entries[0] ?? {};
for (const k of ['id', 'Title', 'slug', 'filename', 'Subject', 'Latitude', 'Longitude', 'Date', 'description']) {
  const v = e0[k];
  console.log(k, Array.isArray(v) ? 'array' : typeof v, JSON.stringify(v)?.slice(0, 80));
}

const dateRe = /^\d{2}\/\d{2}\/\d{4}$/;
const badDates = entries.filter((e) => e.Date && !dateRe.test(String(e.Date)));
console.log('== Dates NOT DD/MM/YYYY ==', badDates.length, badDates.slice(0, 5).map((e) => e.Date));

const slugs = entries.map((e) => e.slug);
const dupes = [...new Set(slugs.filter((s, i) => s && slugs.indexOf(s) !== i))];
console.log('== Duplicate slugs ==', dupes.slice(0, 10));
console.log('== Missing slug or filename[0] ==', entries.filter((e) => !e.slug || !e.filename?.[0]).length);

const media = new Set(
  existsSync(MEDIA) ? readdirSync(MEDIA, { recursive: true }).map((p) => basename(String(p))) : []
);
const missing = entries.filter((e) => e.filename?.[0] && !media.has(basename(e.filename[0])));
console.log('== filename[0] with no file in assets/media ==', missing.length,
  missing.slice(0, 5).map((e) => e.filename[0]));

const distinct = (k) => [...new Set(entries.flatMap((e) => (Array.isArray(e[k]) ? e[k] : [e[k]])).filter(Boolean))];
console.log('== Distinct Type ==', distinct('Type'));
console.log('== Distinct Country (count) ==', distinct('Country').length);

console.log('== Secondary frontmatter (heuristic) ==');
const SEC = 'src/content/secondary';
if (existsSync(SEC)) {
  for (const f of readdirSync(SEC).filter((f) => f.endsWith('.md'))) {
    const content = readFileSync(join(SEC, f), 'utf8');
    const fm = content.split('---')[1] ?? '';
    const pick = (k) => (fm.match(new RegExp(`^${k}.*$`, 'm')) ?? ['(missing)'])[0];
    console.log(f, '|', pick('type'), '|', pick('date'), '|', pick('course-level'));
  }
}
console.log('\nNEXT: read src/content.config.ts (loader + Zod optionality),',
  'src/lib/image-loaders.ts (map keys), scripts/generate-search-index.mjs (data source).');
