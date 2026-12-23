# CMS Preflight Audit Notes — @Plan-A.md

## Phase 0 — Findings

### 0.1 Loader shape (src/content.config.ts)
- `itemsDir = join(__dirname, '../data/ideas_project_assets')`
- `readdirSync(itemsDir).filter((f) => f.endsWith('.json'))` → parses each file individually.
- **Decision: Option B (folder collection)** — the loader reads the *directory* `data/ideas_project_assets/`, not the monolith `data/ideas_project_assets.json`.
- Note: there is also a stray `undefined.json` in the dir; it will produce an entry with `id: "undefined"`. Flagged below.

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

### 0.6 Data audit (node scripts/audit-cms-readiness.mjs equivalent)

Ran manual checks on `data/ideas_project_assets.json` (3660 entries):

- **Entry count:** 3660
- **id type:** string
- **Subject:** array (not string)
- **Latitude / Longitude:** string (not number)
- **Date values:** ALL conform to `DD/MM/YYYY` (0 outliers)
- **Duplicate slugs:** none
- **Missing slug:** 1 entry — id `2181` ("revision needed 2181")
- **Missing filename[0]:** 0
- **filename[0] with no matching file in assets/media:** 0
- **Distinct Type values:** `["Still Image", "Still Image; Text", "Text", "Still Image;", "Pamphlet"]`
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
- `data/ideas_project_assets/847 undefined.json`

---

## Commit (Phase 0)
`docs: CMS preflight audit notes + read-only audit script`
