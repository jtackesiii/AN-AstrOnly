// scripts/check-duplicates.mjs
// Safety check run at build time: fail on duplicate ids, duplicate slugs,
// non-integer ids, or slugs that don't match the expected pattern.
import fs from 'node:fs';
import { join } from 'node:path';

const DATA_DIR = 'data/ideas_project_assets';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function readEntries() {
  const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json'));
  return files.map((f) => ({ file: f, raw: JSON.parse(fs.readFileSync(join(DATA_DIR, f), 'utf8')) }));
}

function main() {
  const entries = readEntries();
  const problems = [];

  const idCounts = new Map();
  const slugCounts = new Map();

  for (const { file, raw } of entries) {
    // id must be an integer
    if (typeof raw.id !== 'number') {
      problems.push(`${file}: id "${raw.id}" is not an integer`);
    } else {
      idCounts.set(raw.id, (idCounts.get(raw.id) ?? 0) + 1);
    }
    // slug must exist and match the pattern
    if (typeof raw.slug !== 'string') {
      problems.push(`${file}: missing or non-string slug`);
    } else if (!SLUG_PATTERN.test(raw.slug)) {
      problems.push(`${file}: slug "${raw.slug}" does not match ${SLUG_PATTERN}`);
    } else {
      slugCounts.set(raw.slug, (slugCounts.get(raw.slug) ?? 0) + 1);
    }
  }

  for (const [id, count] of idCounts) {
    if (count > 1) problems.push(`Duplicate id: ${id} (count ${count})`);
  }
  for (const [slug, count] of slugCounts) {
    if (count > 1) problems.push(`Duplicate slug: ${slug} (count ${count})`);
  }

  if (problems.length > 0) {
    console.log('❌ Duplicate check failed:');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
  }
  console.log(`✅ Duplicate check passed: ${entries.length} entries, no duplicate ids or slugs.`);
  process.exit(0);
}

main();
