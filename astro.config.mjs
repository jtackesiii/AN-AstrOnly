// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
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
  },
});