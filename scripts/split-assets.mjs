import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const dataPath = resolve(__dirname, '../data/ideas_project_assets.json');
const outDir = resolve(__dirname, '../data/ideas_project_assets');
fs.mkdirSync(outDir, { recursive: true });

async function main() {
  const raw = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  if (!Array.isArray(raw)) {
    throw new Error('Expected top-level array in ideas_project_assets.json');
  }
  for (const entry of raw) {
    const id = String(entry.id);
    const filePath = join(outDir, `${id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(entry, null, 2) + '\n');
  }
  console.log(`✅ Split ${raw.length} items into ${outDir}`);
}

main().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
