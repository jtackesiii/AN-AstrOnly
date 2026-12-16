## AGENTS.md — ASIANetwork Digital Resource Hub

This file captures repo-specific facts that help an OpenCode session avoid mistakes and ramp up quickly. Anything generic or obvious is excluded.

### Developer commands

| Command | Action |
|---|---|
| `npm run dev` | Start Astro dev server (`astro dev`). Vite ignores `**/assets/media/**` and `**/data/**` — changes to those won't trigger HMR. |
| `npm run build` | Runs `astro check && astro build`. **Check must pass first** — build won't run if typecheck fails. |
| `npm run preview` | Preview production build locally. |
| `npm run lint` | `eslint src --ext .astro,.ts,.js` — only lint source files, not `dist/`. |
| `npm run check` | Run `astro check` only (separate from build). |

### Content collections — two sources

- **Primary assets**: loaded from `data/ideas_project_assets.json` via `src/content.config.ts`. Each entry gets a route `/primary/{slug}` generated from `src/pages/primary/[slug].astro`. Must have `entry.data.slug` and `entry.data.filename[0]` for the page to work.
- **Secondary resources**: Markdown files in `src/content/secondary/*.md` loaded via `glob({ pattern: '**/*.md', base: './src/content/secondary' })`. Each gets a route `/secondary/{id}`. Frontmatter schema defined in `content.config.ts`.

Adding new content:
- Primary: add entry to `data/ideas_project_assets.json` with `slug` and `filename[0]`.
- Secondary: add `.md` file in `src/content/secondary/` with frontmatter matching the schema (title, date, type, contributor, institution, region, discipline, 'course-level', tags, excerpt).

### Image resolution

Images are resolved via `import.meta.glob<ImageMetadata>('../../assets/media/*.{jpg,jpeg,png,gif,webp}')`. The glob pattern lives in `src/lib/search-assets.ts` and `src/pages/primary/[slug].astro`. When adding a new primary asset image, ensure the filename matches one of the globbed patterns; otherwise the image will be `null` and show "Image not available".

### Search

Unified search is powered by `src/lib/search-assets.ts`:
- `getUnifiedSearchAssets()` — all assets with images resolved.
- `getSearchAssetsByMetadata(...filters)` — filter by any metadata key/value (case-insensitive, array fields match any element).
- `getSearchAssetsByDateRange(start, end)` — filter by ISO date range, sorted newest first.

### Normalization scripts

Scripts in `scripts/normalize-*.mjs` process `data/ideas_project_assets.json` to fix descriptions, titles, sources, and rights. They apply curated typo/grammar fixes, American spellings, sentence capitalization, and terminal periods. Use `--write` flag to apply changes. These scripts enforce invariants (email/URL/ellipsis/decimal counts must be preserved) and idempotency.

### Dev server quirk

`astro dev` watches for file changes, but `vite.server.watch.ignored` explicitly excludes `**/assets/media/**` and `**/data/**`. If you edit assets or data files, the dev server won't HMR-refresh — you may need to restart or the change may not appear until a full rebuild.

### Build pipeline

`npm run build` = `astro check && astro build`. The `astro check` step type-checks the project. If it fails, `astro build` will not run. Common failure: mismatched types from Astro content collections or invalid frontmatter.

### Folder ownership (key directories)

- `src/pages/` — page routes (Astro file-based routing). Also `src/pages/primary/[slug].astro` and `src/pages/secondary/[slug].astro`.
- `src/components/` — Astro/React components: SearchBar.astro, NavBar.astro, Footer.astro, AssetCarousel.astro, AssetCard.astro.
- `src/lib/` — utility modules: search-assets.ts (the main search/entrypoint logic).
- `src/layouts/` — BaseLayout.astro (wraps pages with NavBar/Footer).
- `data/` — `ideas_project_assets.json` (primary asset data).
- `src/content/secondary/` — secondary resource Markdown files.
- `public/` — static assets not processed by Astro (favicons, etc.).
- `assets/media/` — images referenced by primary asset filenames.

### Framework/toolchain quirks

- Project uses Astro v7.5.1 with `@astrojs/check` for typechecking.
- `tsconfig.json` extends `astro/tsconfigs/strict` and includes `.astro/types.d.ts` and all `**/*`.
- `astro.config.mjs` sets `compressHTML: true`, `inlineStylesheets: 'auto'`, and Vite `server.watch.ignored` for media/data.
- ESLint runs on `.astro`, `.ts`, `.js` under `src/`.
- Node engine requirement: `>=22.23.4`.


