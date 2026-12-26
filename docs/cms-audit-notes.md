# CMS Preflight Audit Notes — @Plan-A.md

## Phase 0 — Findings (historical baseline — pre-migration)

### 0.1 Loader shape (src/content.config.ts)
- `itemsDir = join(__dirname, '../data/ideas_project_assets')`
- `readdirSync(itemsDir).filter((f) => f.endsWith('.json'))` → parses each file individually.
- **Decision: Option B (folder collection)** — the loader reads the *directory* `data/ideas_project_assets/`, not the monolith `data/ideas_project_assets.json`.
- Note: there is also a stray `undefined.json` in the dir; it will produce an entry with `id: "undefined"`. **Resolved: see Phase 2** — `undefined.json` now holds integer id `4592` and slug `kerman-southern-persia-rug-baby-detail-1`.

### 0.2 Zod schemas (primary `assets` collection, `defineCollection` in src/content.config.ts)

**Primary (`assets`) — fields & optionality:**

| Field | Zod rule | Required? | Type |
|---|---|---|---|
| id | `z.string()` | yes | string |
| Title | `z.string()` | yes | string |
| Creator | `z.array(z.string()).default([])` | no (array) | array |
| Contributor | `z.array(z.string()).default([])` | no | array |
| Institution | `z.array(z.string()).default([])` | no | array |
| Source | `z.string().optional()` | no | string |
| Rights | `z.string().optional()` | no | string |
| Subject | `z.array(z.string()).default([])` | no (array) | array |
| Language | `z.array(z.string()).default([])` | no | array |
| Country | `z.array(z.string()).default([])` | no | array |
| Region | `z.string().optional()` | no | string |
| Latitude | `z.string().optional()` | no | string ← **NOT float** |
| Longitude | `z.string().optional()` | no | string ← **NOT float** |
| Date | `z.string().optional()` | no | string ← **DD/MM/YYYY format** |
| Coverage | `z.array(z.string()).default([])` | no | array |
| Type | `z.string().optional()` | no | string |
| Dimensions | `z.string().optional()` | no | string |
| Collection | `z.string().optional()` | no | string |
| id | `z.string()` | yes | string |
| filename | `z.array(z.string()).optional()` | no | array |
| description | `z.string().optional()` | no | string |
| slug | `z.string()` | yes | string |
| Creator / Contributor / Institution / Source / Rights / Language / Country / Region / Discipline / etc. | arrays defaulting to `[]` | no | arrays |

**Key deviations from expected:**
- `Latitude`/`Longitude` are defined as `z.string()` (not numbers).
- `Date` is `z.string()` (not `datetime`).
- `Subject` is `z.array(...)` (not string).
- `id` is `z.string()` (not number).

> **Astro constraint (Phase 2):** Astro's `loaderReturnSchema` requires the entry `id` to be a **string**, so the schema kept `id: z.string()` and the loader maps `id: String(raw.id)` at read time. Integer ids live in the JSON data files only; no Zod schema change was required for the CMS except reverting to `z.string()`.

### 0.3 Secondary (`secondary`) collection — fields & optionality

From `src/content/config.ts`:
```ts
const secondaryCollection = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/secondary' }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    type: z.string(),
    contributor: z.array(z.string()).default([]),
    institution: z.array(z.string()).default([]),
    region: z.string(),
    discipline: z.array(z.string()).default([]),
    'course-level': z.union([z.string(), z.number()]).optional(),
    excerpt: z.string().optional(),
    youtubeId: z.string().optional(),
  }),
});
```
- `contributor`, `institution`, `discipline` are arrays with defaults.
- `course-level` union `string | number`, optional.
- `youtubeId` optional string.

### 0.4 Image loaders (`src/lib/image-loaders.ts`)
- `imageLoaders` built once via `import.meta.glob<ImageMetadata>('../../assets/media/**/*.{jpg,jpeg,png,gif,webp}')`.
- `loaderByFilename` map keyed by **bare filename** (line 15: `path.split('/').pop()`).
- `resolveImage(filename)` looks up directly in the map — **no normalization** of `assets/media/<path>/...` paths to basenames.
- **Result:** If CMS writes image filenames as `public_folder + filename` (e.g. `/assets/media/4591-yali-vehicle-with-minaksi.webp`), lookup fails → "Image not available".
- **Fix (Phase 3a):** basename-normalize both sides (already partially present in map construction, but `resolveImage` doesn't use it).

### 0.5 Search index generator (`scripts/generate-search-index.mjs`)
- Reads `itemsDir = resolve(__dirname, '../data/ideas_project_assets')` via `fs.readdirSync(itemsDir).filter(f.endsWith('.json'))`.
- Matches the loader source → consistent.
- Copies `raw.id` directly into the search index (now an integer after migration).
- Writes `public/search-index-hash.txt` (`Date.now().toString(36)`) — hash changes each build by design.

### 0.6 Data audit (node scripts/audit-cms-readiness.mjs equivalent)

Ran manual checks on `data/ideas_project_assets.json` (3660 entries):

- **Entry count:** 3660
- **id type:** string
- **Subject:** array (not string)
- **Latitude / Longitude:** string (not number)
- **Date values:** ALL conform to `DD/MM/YYYY` (0 outliers)
- **Duplicate slugs:** none
- **Missing slug:** none
- **Missing filename[0]:** 0
- **filename[0] with no matching file in assets/media:** 0
- **Distinct Type values:** `["Still Image", "Text", "Pamphlet"]`
- **Distinct Region:** 5 values (`South Asia`, `East Asia`, `Southeast Asia`, `Central Asia`, `Middle East`)
- **Distinct Country:** 25 values
- **Media files in assets/media:** 3681 (count differs slightly from 3,679 due to subfolders; all filenames exist for the 3660 entries)

### 0.7 Git & Node
- `git rev-parse --is-inside-work-tree`: success
- `node --version`: v26.12.1 (≥ 22.23.4 ✓)

### 0.8 Decision Gate
- Loader reads directory → **Option B (folder collection)**. No data migration needed.

### 0.9 Options A vs B
- Option A (single-file): would require reformatting all 3660 entries into one JSON file — **not applicable**.
- Option B (folder): already in place; existing per-entry `.json` files stay untouched.

### 0.10 Stray files
- `data/ideas_project_assets.json.bak` (4.96 MB)
- `data/ideas_project_assets_with_slugs.json` (5.15 MB)

---

## Phase 2 — Data migration (completed)

- Ran `scripts/normalize-entry-identity.mjs` (idempotent):
  - Converted all `"id": "..."` strings to integers across `data/ideas_project_assets/` (e.g. `1000.json` → `"id": 1000`).
  - Assigned id `4592` (max+1) to `undefined.json`; preserved its slug `kerman-southern-persia-rug-baby-detail-1`; title "Kerman (Southern Persia) Rug (baby detail)".
  - Generated missing/invalid slugs from titles via `slugify()` (lowercase, non-alphanumeric → `-`).
  - Re-running the script applies 0 changes (idempotent).
- Verified `node scripts/check-duplicates.mjs`: **3661 entries, no duplicate ids or slugs**, all ids integers, slugs match `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
- No test-entry filenames exist in `data/ideas_project_assets/` (no filename contains "test"); no test data committed.

## Phase 3 — CMS integration (`public/admin/config.yml`)

- Collection `slug: '{{fields.id}}'` — matches the `{id}.json` filename convention.
- `id` field: `widget: number, auto_increment: true` → next integer = highest existing +1 on save.
- `slug` field: `compute: '{{fields.title | slugify}}'`, `editable: false` → **readonly**, derives from Title via Sveltia's `| slugify` string transformation; hint warns "Never change after publishing."
- `Latitude`/`Longitude`: `widget: number, value_type: float`.
- `Date`: `widget: datetime, type: date, format: 'DD/MM/YYYY'`.
- Filename template: `{{fields.id}}-{{fields.slug}}`; media library slugify + WebP q85 ≤ 2048px.
- CMS admin shell stays at `public/admin/index.html`; dev uses `/admin/index.html`.

## Phase 4 — Build-time duplicate safety valve

- `scripts/check-duplicates.mjs` validates integer ids, slug pattern, and uniqueness; exits non-zero on any problem.
- Wired into `package.json`:
  `"build": "astro check && node scripts/check-duplicates.mjs && npm run build:search-index && astro build"`
- Search index automation: `npm run build:search-index` runs `scripts/generate-search-index.mjs` (3661 items).

## Build status

`npm run build` is green at every phase boundary:
- `astro check`: 0 errors
- `check-duplicates`: passes
- `build:search-index`: written (3661 items)
- `astro build`: **3668 pages built, 0 errors**

## Commit history
- `fc9f511` feat(cms): automated id/slug generation + build-time duplicate check + search index automation (migration + scripts + config)
- `c612394` feat(cms): Sveltia compute field on slug derives from title via slugify (editable: false)
- `b70977a` chore: regenerate search index hash from build

## Stray files (still present — intentionally left untouched)
- `data/ideas_project_assets.json.bak` (4.96 MB)
- `data/ideas_project_assets_with_slugs.json` (5.15 MB)
- `data/ideas_project_assets/undefined.json` (now integer id `4592`)

## Commit (this doc update)
`docs: update CMS audit notes with post-migration status`

## Phase 5 — Controlled vocabularies (Plan-A)

- Added top-level `site_url`/`display_url` placeholders (backend repo `jtackesiii/AN-AstrOnly`, branch `main`).
- Primary:
  - `Country` changed from `list` to `select` with the 25 audited country options.
  - `Region` changed from `string` to `list` with a `compute` mapping from `fields.Country` to the five region names.
- Secondary:
  - `type` remains a `select` with options `lesson plan`, `syllabus`, `interview`.
  - `region` changed from `string` to `list` with options: South Asia, East Asia, Southeast Asia, Central Asia, North America.
  - `discipline` changed from generic `list` to a constrained `list` with options: Religion, Economics, Political Science, Art History, History, Language.
- Baseline fix: corrected Astro type errors in `src/pages/favorites.astro` (AssetCard `slug` prop, null/type casts) so `npm run build` stays green before/after CMS changes.
- `npm run build` green after all edits (0 astro check errors, duplicate check passed, 3661 items indexed).
- Note: `data/ideas_project_assets/*.json` still stores primary `Region` as a plain string; the compute field is the CMS-side bridge until data migration (if ever) converts it to arrays.
