// scripts/normalize-entry-identity.mjs
// Idempotent: ensures all entries have integer ids and valid slugs (slugified from title).
import fs from 'node:fs';
import { join } from 'node:path';

const DATA_DIR = 'data/ideas_project_assets';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugify(title) {
  return (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .replace(/--+/g, '-');
}

function collectIds() {
  const ids = [];
  for (const f of fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json'))) {
    try {
      const raw = JSON.parse(fs.readFileSync(join(DATA_DIR, f), 'utf8'));
      if (raw.id !== undefined) ids.push(Number(raw.id));
    } catch {}
  }
  return ids;
}

function main() {
  const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json'));
  let changes = 0;

  for (const f of files) {
    const filePath = join(DATA_DIR, f);
    let entry;
    try {
      entry = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      continue;
    }

    // Convert id from string to number when it is a numeric string
    if (entry.id !== undefined && typeof entry.id === 'string' && /^\d+$/.test(entry.id)) {
      entry.id = Number(entry.id);
      changes++;
    }

    // Assign a new numeric id if missing
    if (entry.id === undefined || typeof entry.id !== 'number') {
      const ids = collectIds().filter((id) => Number.isInteger(id));
      const next = ids.length ? Math.max(...ids) + 1 : 1;
      entry.id = next;
      changes++;
    }

    // Ensure slug is valid; generate from title if missing/invalid
    if (typeof entry.slug !== 'string' || !SLUG_PATTERN.test(entry.slug)) {
      const slug = entry.title ? slugify(entry.title) : `entry-${f.replace(/\.json$/, '')}`;
      if (typeof entry.slug !== 'string' || !SLUG_PATTERN.test(entry.slug)) {
        entry.slug = slug;
        changes++;
      }
    }

    // Write back only if changed
    const updated = JSON.stringify(entry, null, 2);
    const current = fs.readFileSync(filePath, 'utf8');
    if (updated !== current) {
      fs.writeFileSync(filePath, updated, 'utf8');
      changes++;
    }
  }

  console.log(`🔧 Identity normalization: ${changes} change(s) applied`);
}

main();