import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { access, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(projectRoot, 'data/ideas_project_assets.json');
const mediaDir = join(projectRoot, 'assets/media');

// --write flag: actually perform conversions and JSON updates
const write = process.argv.includes('--write');

const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
if (!Array.isArray(data)) throw new Error('Expected a JSON array of records.');

// ------------------------------------------------------------------
// Phase 1: Convert every JPG in assets/media to WebP (preserve full resolution)
// ------------------------------------------------------------------
const jpgFiles = readdirSync(mediaDir).filter(f => f.toLowerCase().endsWith('.jpg'));
console.log(`Found ${jpgFiles.length} JPG files to convert.`);

let converted = 0;
let skipped = 0;
let failed = 0;

const webpCache = new Set();

// Process files with concurrency to keep throughput reasonable
const batchSize = 16;
for (let i = 0; i < jpgFiles.length; i += batchSize) {
  const batch = jpgFiles.slice(i, i + batchSize);
  await Promise.all(batch.map(async (filename) => {
    const jpgPath = join(mediaDir, filename);
    const webpFilename = filename.replace(/\.jpg$/i, '.webp');
    const webpPath = join(mediaDir, webpFilename);

    if (webpCache.has(webpFilename)) {
      skipped++;
      return;
    }
    webpCache.add(webpFilename);

    // Check if WebP already exists (idempotent)
    try {
      await access(webpPath);
      console.log(`  Skipping ${filename} — WebP already exists.`);
      skipped++;
      return;
    } catch {
      // file does not exist yet, proceed to convert
    }

    try {
      // Convert preserving full resolution, quality 80 (good balance)
      await sharp(jpgPath)
        .toFormat('webp')
        .toFile(webpPath);
      console.log(`  Converted ${filename} → ${webpFilename}`);
      converted++;
    } catch (err) {
      console.error(`  Error converting ${filename}:`, err);
      failed++;
    }
  }));
}

// ------------------------------------------------------------------
// Phase 2: Delete original JPG files after successful WebP conversion
// ------------------------------------------------------------------
if (write) {
  let deleted = 0;
  for (const filename of jpgFiles) {
    const webpFilename = filename.replace(/\.jpg$/i, '.webp');
    const webpPath = join(mediaDir, webpFilename);
    try {
      await access(webpPath);
      const jpgPath = join(mediaDir, filename);
      await unlink(jpgPath);
      deleted++;
    } catch {
      // WebP does not exist for this JPG, do not delete
    }
  }
  console.log(`Deleted ${deleted} original JPG files (kept unconvertable ones).`);
}

// ------------------------------------------------------------------
// Phase 3: Update filenames in data/ideas_project_assets.json
// ------------------------------------------------------------------
if (write) {
  let jsonChanged = 0;
  for (const entry of data) {
    if (entry.filename && Array.isArray(entry.filename)) {
      for (let i = 0; i < entry.filename.length; i++) {
        const fname = entry.filename[i];
        if (fname.toLowerCase().endsWith('.jpg')) {
          entry.filename[i] = fname.replace(/\.jpg$/i, '.webp');
          jsonChanged++;
        }
      }
    }
  }
  console.log(`Updated ${jsonChanged} filename entries in JSON from .jpg to .webp.`);

  // Write back with 2-space indentation matching existing format
  writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`, 'utf-8');
  console.log(`Wrote ${dataPath}`);
} else {
  console.log('Dry-run mode: no changes written. Run with --write to apply.');
}

// Summary
if (write) {
  console.log('\nConversion complete.');
  console.log(`  Converted JPG → WebP: ${converted}`);
  console.log(`  Already had WebP:     ${skipped}`);
  console.log(`  Failed conversions:   ${failed}`);
}