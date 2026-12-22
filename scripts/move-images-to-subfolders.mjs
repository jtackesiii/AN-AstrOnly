import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const mediaDir = resolve(__dirname, '../assets/media');
const primaryDir = resolve(mediaDir, 'primary');
const secondaryDir = resolve(mediaDir, 'secondary');

async function main() {
  // Create subdirectories
  fs.mkdirSync(primaryDir, { recursive: true });
  fs.mkdirSync(secondaryDir, { recursive: true });

  // Read the per-item JSON to know which collection each ID belongs to
  const itemsDir = resolve(__dirname, '../data/ideas_project_assets');
  const itemFiles = fs.readdirSync(itemsDir).filter(f => f.endsWith('.json'));
  
  const idToCollection = new Map();
  for (const file of itemFiles) {
    const raw = JSON.parse(fs.readFileSync(join(itemsDir, file), 'utf-8'));
    if (raw.id && raw.Collection) {
      // Primary assets have Collection field; secondary don't
      idToCollection.set(String(raw.id), raw.Collection ? 'primary' : 'secondary');
    }
  }

  // Also check secondary collection markdown files for IDs
  const secondaryContentDir = resolve(__dirname, '../src/content/secondary');
  if (fs.existsSync(secondaryContentDir)) {
    const mdFiles = fs.readdirSync(secondaryContentDir).filter(f => f.endsWith('.md'));
    for (const file of mdFiles) {
      const content = fs.readFileSync(join(secondaryContentDir, file), 'utf-8');
      // Extract ID from frontmatter or filename
      const idMatch = content.match(/^id:\s*["']?(\d+)["']?/m);
      if (idMatch) {
        idToCollection.set(idMatch[1], 'secondary');
      }
    }
  }

  // Move images
  const imageFiles = fs.readdirSync(mediaDir).filter(f => 
    /\.(webp|jpg|jpeg|png|gif)$/i.test(f)
  );
  
  let moved = 0;
  let skipped = 0;
  
  for (const file of imageFiles) {
    // Extract ID from filename (format: <id>-<slug>.<ext>)
    const idMatch = file.match(/^(\d+)-/);
    if (!idMatch) {
      console.warn(`⚠️  Skipping ${file}: no ID prefix found`);
      skipped++;
      continue;
    }
    
    const id = idMatch[1];
    const collection = idToCollection.get(id) || 'primary'; // default to primary
    const destDir = collection === 'primary' ? primaryDir : secondaryDir;
    const destPath = join(destDir, file);
    
    if (fs.existsSync(destPath)) {
      // Already moved
      skipped++;
      continue;
    }
    
    const srcPath = join(mediaDir, file);
    fs.renameSync(srcPath, destPath);
    moved++;
  }
  
  console.log(`✅ Moved ${moved} images to subfolders (primary/ or secondary/)`);
  console.log(`   Skipped: ${skipped} (already moved or no ID match)`);
}

main().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});