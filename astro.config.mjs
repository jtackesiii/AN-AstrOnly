// @ts-check
import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read the search-index hash for cache-busting at build time
const searchIndexHash = readFileSync(
  join(__dirname, 'public/search-index-hash.txt'),
  'utf-8'
).trim();

export default defineConfig({
  site: 'https://your-domain.netlify.app',
  compressHTML: true,
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    server: {
      watch: {
        ignored: ['**/assets/media/**', '**/data/**'],
      },
    },
    define: {
      'process.env.SEARCH_INDEX_HASH': JSON.stringify(searchIndexHash),
    },
  },
});