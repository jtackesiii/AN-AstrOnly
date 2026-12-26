## Phase 5 — Controlled vocabularies (Plan-A) implemented

- Added top-level `site_url`/`display_url` placeholders (backend repo `jtackesiii/AN-AstrOnly`, branch `main`).
- Primary:
  - `Country` field changed from `list` to `select` with the 25 audited country options.
  - `Region` field changed from `string` to `list` with a `compute` mapping from `fields.Country` to the five region names.
- Secondary:
  - `type` remains a `select` with options `lesson plan`, `syllabus`, `interview`.
  - `region` changed from `string` to `list` with options: South Asia, East Asia, Southeast Asia, Central Asia, North America.
  - `discipline` changed from generic `list` to a constrained `list` with options: Religion, Economics, Political Science, Art History, History, Language.
- Baseline fix: corrected Astro type errors in `src/pages/favorites.astro` (AssetCard `slug` prop, null/type casts) so `npm run build` stays green before/after CMS changes.
- `npm run build` green after all edits (0 astro check errors, duplicate check passed, 3661 items indexed).
- Note: `data/ideas_project_assets/*.json` still stores primary `Region` as a plain string; the compute field is the CMS-side bridge until data migration (if ever) converts it to arrays.

## New patterns/exceptions discovered:

- The compute field for primary region uses a long inline map string; this works in the current Astro version but may be fragile if the mapping changes.
- `auto_increment: true` on `id` works as expected, assigning the next integer on each save; the script `scripts/normalize-entry-identity.mjs` continues to be idempotent.
- Vite dev server still ignores `**/data/**` and `**/assets/media/**` for HMR; after editing data files, a full `npm run dev` restart is required (confirmed).
- The `check-duplicates.mjs` script validates integer ids, slug pattern, and uniqueness; it continues to pass with the new integer ids and slug patterns.
- The `scripts/normalize-entry-identity.mjs` script remains idempotent and still handles slug generation from titles; no changes needed after migration.
- `public/search-index-hash.txt` changes on each build (hash = `Date.now().toString(36)`); this is expected and does not affect site content.

## End of Phase 5