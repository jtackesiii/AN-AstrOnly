import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const itemsDir = resolve(__dirname, '../data/ideas_project_assets');
const outDir = resolve(__dirname, '../public');

async function main() {
  const files = fs.readdirSync(itemsDir).filter((f) => f.endsWith('.json')).sort((a, b) => a.localeCompare(b));
  
  const index = [];
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(join(itemsDir, file), 'utf-8'));
    index.push({
      id: raw.id,
      Title: raw.Title,
      Collection: raw.Collection,
      Region: raw.Region,
      Type: raw.Type,
      Date: raw.Date,
      Slug: raw.slug,
      Image: raw.filename?.[0],
    });
  }

  const hash = Date.now().toString(36);
  const indexPath = resolve(outDir, 'search-index.json');
  const hashPath = resolve(outDir, 'search-index-hash.txt');

  fs.writeFileSync(indexPath, JSON.stringify(index));
  fs.writeFileSync(hashPath, hash);
  console.log(`✅ Search index written (${index.length} items) – hash ${hash}`);
}

main().catch((err) => {
  console.error('❌ Index generation failed:', err);
  process.exit(1);
});
