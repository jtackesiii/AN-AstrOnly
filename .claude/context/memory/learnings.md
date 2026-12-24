# Astro Expert Learnings

## Astro content layer fundamentals (v7.5.1)

- Astro content loader entries **must** have a **string** `id` (the entry identifier). The `loaderReturnSchema` (in `node_modules/astro/dist/content/utils.js`) enforces `z.string()` for entry `id`.
- The Zod schema for entry **data** is separate from the loader entry id. In a custom loader, map the JSON file's numeric `id` to the entry id via `String(raw.id)`, while the schema keeps `id: z.string()`.
- `astro check` must pass before `astro build` (build = `astro check && astro build`).

## Sveltia CMS config notes

- Collection `slug` option accepts a template string or an object `{ template, editable, auto_increment, hint, pattern }`.
- Number fields support `auto_increment: true` (assigns next integer = highest existing +1 on save).
- Predefined template tags (`{{slug}}`, `{{fields.*}}`) — for field values that collide with predefined tags, prefix with `{{fields.`; `{{slug}}` = slugified identifier field.
- Date fields: `widget: datetime, type: date, format: 'DD/MM/YYYY'` produces DD/MM/YYYY input.
- Number fields for latitude/longitude: `widget: number, value_type: float`.

## Environment quirks

- Shell tool (PowerShell on win32) rejects shell metacharacters: `&&`, `||`, `|`, `2>&1`, `2>/dev/null`, `ls`/`grep`. Use single commands only; `node -e` with `require('fs')` for file inspection.
- Dev server quirk: Vite `server.watch.ignored` excludes `**/assets/media/**` and `**/data/**` — data/media edits won't trigger HMR.
- Node >= 22.23.4 required.

## Project conventions

- Primary assets: per-entry JSON files in `data/ideas_project_assets/`, loader reads the directory (Option B).
- Build pipeline: `npm run build` = `astro check && node scripts/check-duplicates.mjs && npm run build:search-index && astro build`.
- Duplicate safety check: `node scripts/check-duplicates.mjs` validates integer ids, slug pattern `^[a-z0-9]+(?:-[a-z0-9]+)*$`, and uniqueness of ids and slugs.
- Id normalization script: `node scripts/normalize-entry-identity.mjs` converts string ids to integers and generates missing/invalid slugs from titles; idempotent.
- CMS admin shell stays at `public/admin/index.html`; in dev use `/admin/index.html`.
- Never edit Zod schemas or `src/content.config.ts` to accommodate the CMS — except where the user explicitly requests (id → integer was such a case, but Astro's loader still requires string entry ids).
