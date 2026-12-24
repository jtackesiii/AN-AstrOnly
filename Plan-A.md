# Sveltia CMS Implementation Plan — ASIANetwork Digital Resource Hub

**Audience:** implementing AI agent. **Companion doc:** `blueprint.md` (authoritative for project structure).
**Goal:** add a Git-based admin UI at `/admin/` for the two content collections, integrated with the
existing Astro build, image pipeline, and search-index generation — without changing site behavior.
**Docs:** Consult Astro MCP and Sveltia MCP connections in Opencode before guessing option names.

---

## 0. Operating rules (read first)

1. Execute phases **in order**. Each phase has TASKS → VERIFY → ON FAILURE. Do not start phase N+1
   until phase N's VERIFY passes. Commit at each phase boundary (suggested messages included).
2. `npm run build` must be green at every phase boundary. It is gated by `astro check` (blueprint §9.1).
3. **Never edit Zod schemas or `src/content.config.ts` to accommodate the CMS.** Make the CMS config
   match the schemas. The only permitted `src/` change is the image-path adapter in Phase 3a.
4. Do all editing tests via the **local development workflow** (Phase 2) before enabling remote auth.
   Local workflow requires a **Chromium-based browser** (Chrome/Edge/Brave) — no proxy server needed.
5. Dev-server gotcha (blueprint §14): Vite ignores `**/data/**` and `**/assets/media/**`. After any CMS
   edit to primary data or images, **restart `npm run dev`**. Secondary `.md` edits hot-reload normally.
6. In dev, always open **`http://localhost:4321/admin/index.html`** (not `/admin/` — Astro's dev server
   won't serve the directory index from `public/`). On the built site, `/admin/` works.
7. Delete every test entry/asset created during verification before committing. Never commit test data.
8. Never change a published entry's `slug` (breaks `/primary/{slug}` URLs). Never hand-edit
   `public/search-index-hash.txt`. Never point the CMS at `data/ideas_project_assets_with_slugs.json`
   unless Phase 0 proves it is the loader's actual source.

**Invariants checklist (re-check at every phase boundary):**
- [ ] `npm run build` passes
- [ ] Existing `/primary/{slug}` and `/secondary/{id}` URLs unchanged
- [ ] All images still render via Astro `<Image>` (no raw `<img>` introduced)
- [ ] No changes to design tokens, components, or hydration strategy
- [ ] `git status` clean of test artifacts

---

## Phase 0 — Preflight audit (read-only, no code changes)

**Why first:** the blueprint is ambiguous about the primary data source (§1/§12 say monolithic
`data/ideas_project_assets.json`; §3.1 says a directory of per-entry `.json` files). The correct CMS
collection type depends on the answer. Field types/optionality are also unspecified.

TASKS:
1. Read `src/content.config.ts`. Record: (a) does the `assets` loader read the monolith JSON or
   `readdirSync('data/ideas_project_assets/')`? (b) exact Zod types and `.optional()` flags for every
   field in both collections.
2. Read `src/lib/image-loaders.ts`. Record: is the lookup map keyed by **basename** or full glob path?
   Does `resolveImage()` normalize its input?
3. Read `scripts/generate-search-index.mjs`. Record which data source it reads (must match the loader).
4. Run the audit script (Appendix C): `node scripts/audit-cms-readiness.mjs`. Record: entry count,
   `id` type, `Subject` array-vs-string, `Latitude/Longitude` types, `Date` values that are NOT
   `DD/MM/YYYY`, duplicate/missing slugs, `filename[0]` values with no matching file in `assets/media/`,
   distinct `Type` values, secondary `type`/`course-level`/`date` shapes.
5. Confirm `git rev-parse --is-inside-work-tree` succeeds and `node --version` ≥ 22.23.4.
6. **Decision gate:**
   - Loader reads monolith → **Option A** (single-file collection, Appendix A). No data migration.
   - Loader reads directory → **Option B** (folder collection, Appendix B). No data migration.
   - Loader and data disagree → STOP and report; do not invent a migration.
7. Baseline: run `npm run build`. Must pass before any changes.

VERIFY: findings written to `docs/cms-audit-notes.md` (loader shape, Zod optionality map, field types,
Date outliers, decision A/B). Baseline build green.
ON FAILURE: if baseline build fails, fix nothing CMS-related — report the pre-existing failure and stop.
COMMIT: `docs: CMS preflight audit notes + read-only audit script`

---

## Phase 1 — Admin shell (zero-risk smoke test)

TASKS:
1. Create `public/admin/index.html` exactly:

   ```html
   <!DOCTYPE html>
   <html>
     <head>
       <meta charset="utf-8" />
       <meta name="robots" content="noindex" />
       <title>ASIANetwork Content Manager</title>
     </head>
     <body>
       <script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js"></script>
     </body>
   </html>
   ```

   Rules: no CSS `<link>`, no `type="module"`, no version pin in the CDN URL. Never implement the admin
   as `src/pages/admin.astro` (Vite live-reload corrupts saves).
2. Create `public/admin/config.yml` containing ONLY: the schema comment line, `backend: { name: test }`,
   `output: { omit_empty_optional_fields: true }`, and the full `secondary` collection block from
   Appendix A. (Test backend = browser storage; nothing touches the repo yet.)
3. Set the secondary `type` select options and `required` flags to the values recorded in Phase 0.

VERIFY:
- `npm run dev` → open `http://localhost:4321/admin/index.html` in Chromium → sign in with the test
  backend option → UI renders, no config errors on the login screen, both widget forms open.
- Create a dummy secondary entry in the test backend; confirm the YouTube-ID pattern rejects `abc`
  and accepts `dQw4w9WgXcQ`. (Browser storage only — nothing on disk.)
- `npm run build` passes; `dist/admin/index.html` exists.

ON FAILURE: blank page → check script tag rules above / browser console. Config error → read the
login-screen validation message; validate YAML against the schema URL. 404 → wrong URL (use
`/admin/index.html`).
COMMIT: `feat(cms): static admin shell + secondary collection config (test backend)`

---

## Phase 2 — GitHub backend + local workflow + secondary collection (10 files, low risk)

TASKS:
1. In `config.yml`, replace the test backend with:

   ```yaml
   backend:
     name: github
     repo: YOUR_ORG/YOUR_REPO   # actual remote
     branch: main
   ```

   No `base_url` yet — the local workflow needs no OAuth.
2. Local editing session: `npm run dev` → `/admin/index.html` → **"Work with Local Repository"** →
   select the project root (must contain `.git`).
3. Edit ONE existing secondary `.md` (e.g., tweak `excerpt`), save.
4. Create ONE new test secondary entry with all required fields; leave `course-level`, `excerpt`,
   `youtubeId` empty in a second variant to test optionality.

VERIFY:
- `git diff` shows only the intended frontmatter change; **no empty optional keys** were added
  (`omit_empty_optional_fields` working). Body Markdown preserved.
- `npm run check` then `npm run build` pass with the new entry present; `/secondary/{id}` renders
  (dev server hot-reloads secondary content). `render(entry)` and the TOC work.
- Delete the test entry via the CMS; `git status` clean; build still green.

ON FAILURE: `astro check` "data does not match collection schema" → an optional field was written as
`""`/`null` (check `output` block) or a `required` flag mismatches Zod (fix config, not schema).
`course-level` type error → keep `widget: string` (Zod union accepts string). Date error → confirm
`widget: datetime, type: date` writes `YYYY-MM-DD`.
COMMIT: `feat(cms): github backend + local workflow, secondary collection live`

---

## Phase 3 — Primary assets collection (the complex one; split into 3 sub-steps)

### 3a. Image-path adapter (only permitted `src/` change; isolated commit)

The CMS writes image values as `public_folder + filename` → `/assets/media/4591-….webp`, while the
site expects bare filenames. Normalize on BOTH sides of the lookup so either form works (idempotent
for existing bare filenames):

```ts
// src/lib/image-loaders.ts
const basename = (p: string) => p.split('/').pop() ?? p;
// map construction: key = basename(globPath)
// resolveImage:     return imageMap.get(basename(filename)) ?? null;
```

Read the actual implementation first and apply the minimal equivalent. Then grep for other consumers
of `filename` (`src/lib/search-assets.ts`, `scripts/generate-search-index.mjs`) and normalize there too
if they do path/filename comparisons.

VERIFY 3a: `npm run build` green; spot-check 3 existing `/primary/{slug}` pages (single-image,
multi-image gallery, and a known "Image not available" entry) — behavior identical to baseline.
COMMIT 3a: `fix(images): basename-normalize filename lookups (CMS path compatibility)`

### 3b. Add the primary collection; edit one existing entry

1. Append to `config.yml`: top-level `site_url`, `display_url`, `media_folder`, `public_folder` and the
   `primary` block — Appendix A (Option A) or Appendix B (Option B), per the Phase 0 decision.
2. Set every `required` flag and widget type from the Phase 0 Zod map. Specifically:
   - `id`: `widget: number` only if Zod expects number; else `string`.
   - `Subject`: `widget: list` only if it's an array in the data; else `string`.
   - `Latitude`/`Longitude`: `value_type: float` only if Zod expects numbers.
   - `Date`: keep `format: 'DD/MM/YYYY'` ONLY if the audit found zero non-conforming values;
     otherwise use `{ widget: string, pattern: ['^\\d{2}/\\d{2}/\\d{4}$', 'Use DD/MM/YYYY'], required: false }`
     and note that legacy outliers remain editable as text.
3. Reload the CMS locally. Open ONE existing primary entry; change only `description`; save.

VERIFY 3b:
- Option A: `git diff data/ideas_project_assets.json` shows ONLY that one property changed — all other
  entries and all undefined properties preserved (single-file collections keep properties not defined
  as CMS fields). Option B: only that one `.json` file changed.
- `npm run build` green; the entry's `/primary/{slug}` page renders with image(s) intact.
- Revert the description edit via the CMS (or `git checkout -- <file>`).

ON FAILURE 3b: whole-file reformatting/property loss → stop, re-check you're on the right collection
type. Image disappeared → 3a adapter or glob extension mismatch (blueprint §14). Zod failure →
widget type vs schema (number/string, list/string). Login-screen config error → Option A forbids
`slug`/`path`/`extension` options and editorial workflow (see caveats box below).

### 3c. Full create/delete cycle

1. Via CMS, create ONE test primary entry: unique `id`, unique lowercase-hyphen `slug`, `filename`
   pointing at an EXISTING image (reuse a known-good file; uploads are tested in Phase 4), all
   required metadata.
2. Restart `npm run dev` (data/ is watch-ignored). Verify `/primary/{test-slug}` renders.
3. `npm run build:search-index` → confirm the test entry is in `public/search-index.json` and the hash
   changed. Full `npm run build` green.
4. Delete the test entry via CMS; regenerate the index; `git status` clean of test data.

COMMIT 3b+3c: `feat(cms): primary assets collection (Option A|B) with curation views`

> **Option A caveats (single-file collection) — by design, not bugs:**
> `publish_mode: simple` is mandatory (editorial workflow unsupported); entry identity = array
> position, so `preview_path` must use `{{fields.slug}}`, never `{{slug}}`; every save rewrites the
> whole file (fat diffs); concurrent editors should take turns; `thumbnail`/`preview_path` cannot use
> the CMS slug. If these become painful, propose Option B migration as a separate, audited task
> (split script + update `generate-search-index.mjs` + match filenames to `slug` template).

---

## Phase 4 — Media upload pipeline

TASKS:
1. Add the top-level `media_libraries` block and the `filename` field's `media_libraries` block from
   Appendix A (slugify, 5 MB cap, WebP q85 ≤2048px conversion, `filename_template: '{{fields.id}}-{{fields.slug}}'`).
2. Local CMS session: create a test primary entry and UPLOAD a fresh `.jpg` via the Images field.

VERIFY:
- Primary assets land in `assets/media/primary/` as `{id}-{slug}.webp` (converted, slugified); the entry's `filename`
  value matches the actual saved name (CMS appends `-1` etc. on collisions — the written value is the
  source of truth).
- Restart dev server → image renders on the detail page and in `AssetCard`/search (Astro `<Image>`
  variants still generated at build — CMS conversion is upload-time only; the existing ~3,679 files
  are untouched).
- `npm run build` green. Delete test entry AND test image; regenerate index; `git status` clean.

ON FAILURE: template not applied → files uploaded via the Asset Library (no entry context) can't use
`{{fields.*}}`; upload from within the entry editor. HEIC rejected → expected unless transformation
configured; convert manually. Slow conversion in Safari → known; use Chromium.
COMMIT: `feat(cms): media pipeline (webp conversion, naming convention, size cap)`

---

## Phase 5 — Curation UX & validation polish

TASKS: confirm/enable in the primary block (already present in Appendix A): `table_columns`,
`sortable_fields` with one `default_sort`, `view_groups` (collapsed), `view_filters` using
`empty: true` (Missing image / Missing description / Missing rights), `summary`, `thumbnail`.
Optional: convert `Country`/`Region`/`Type` to `select` with the distinct values recorded in Phase 0
only if the value set is small and stable; otherwise keep free string + rely on normalization scripts.

VERIFY: reload CMS → table view shows chosen columns; sort by `id` works; "Missing image" filter
returns exactly the entries the audit flagged; grouping collapses by default; thumbnails render
(if `thumbnail: 'filename.*'` warns, fall back to `thumbnail: false` — cosmetic only).
`npm run build` green (config-only phase).
COMMIT: `feat(cms): curation views, filters, and validation polish`

---

## Phase 6 — Authentication for remote editors

Choose ONE path (record the choice in `docs/cms-audit-notes.md`):

- **Path 1 — solo/small dev team (default, zero infra):** nothing to configure. Editors use
  "Sign In with Token" on the login screen with a fine-grained PAT: repository Contents **Read/Write**
  + Pull requests **Read/Write**. Document this in the project README.
- **Path 2 — team with GitHub accounts:** deploy Sveltia CMS Authenticator
  (https://github.com/sveltia/sveltia-cms-auth) to Cloudflare Workers with a **GitHub App** installed
  only on this repo; follow that repo's README exactly (env vars, callback URL). Then set
  `backend.base_url` to the Worker URL. Note: GitHub App auth is incompatible with Open Authoring —
  fine, Open Authoring is out of scope.
- **Path 3 — editors without GitHub accounts (optional, defer):** Sveltia CMS Additions
  (https://sveltiacms.app/docs/additions) — roles, entry locks, comments. Separate project; do not
  block earlier phases on it.

VERIFY: on the deployed site (or `npm run preview`), sign in remotely; edit one secondary entry;
confirm the commit appears on GitHub with the expected message; revert the test commit.
ON FAILURE: "authentication aborted" → `base_url` wrong/Worker not deployed; repo write access
missing (read-only users can't sign in); protected branch blocking saves is expected for simple
workflow — see Phase 8.
COMMIT: `feat(cms): remote authentication (token|authenticator)`

---

## Phase 7 — CI/CD & search-index automation (kills the stale-hash gotcha)

**Principle:** CMS commits → CI runs `npm run build` → `astro check` + fresh `search-index.json` +
fresh hash + `astro build`. Editors never run scripts; the hash can never go stale on the live site.

TASKS:
1. If hosting on Netlify/Vercel/Cloudflare Pages: set build command `npm run build`, output `dist`,
   Node **22**, auto-deploy on push to `main`. Done — no workflow file needed.
2. If hosting on GitHub Pages: add `.github/workflows/deploy.yml` from Appendix D; enable
   Pages → Source: GitHub Actions. (Assumes the site is served at a domain root; if it's a project
   Pages site under `/repo/`, Astro `base` and all `preview_path`/`site_url` values need adjusting —
   flag this before proceeding.)
3. Keep the local rule from blueprint §13: after editing data locally, run `npm run build:search-index`
   so the committed index stays in sync.

VERIFY (end-to-end): make a trivial secondary edit through the REMOTE CMS → watch CI run `astro check`
→ build → deploy → live site shows the change, `search-index-hash.txt` value changed, and the new
content is findable via `/search`.
ON FAILURE: CI `astro check` failure that local CMS didn't catch → tighten the field's
`required`/`pattern` to match Zod (config fix, not schema fix). Node engine error → pin Node 22 in CI.
COMMIT: `ci: rebuild + deploy on CMS commits (search index auto-regeneration)`

---

## Phase 8 — (Optional) Editorial workflow for secondary resources

Only if contributors need review (e.g., faculty-submitted lesson plans).

TASKS: add top-level `publish_mode: editorial_workflow`; keep `publish_mode: simple` on the primary
collection if Option A (mandatory). Requires PR permissions on the auth token/App (Phase 6).
VERIFY: save a secondary draft → a labeled PR/branch appears on GitHub → Publish merges it → CI
deploys. Works with protected `main` (simple-workflow collections become read-only for users who
can't push directly; editorial workflow still functions).
Rollback: remove the top-level `publish_mode` line.
COMMIT: `feat(cms): editorial workflow for secondary resources`

---

## Phase 9 — (Optional) polish

- Branding: `logo_url` (must be a publicly served URL — copy `assets/brand/hero-logo.png` to
  `public/admin/logo.png` first), custom title; preview styles using the style-card tokens
  (`#1E3A5F`, `#C84B31`, Merriweather/Inter) via the JS API — see Customization docs.
- AI-assisted maintenance: Sveltia ships an MCP server, Agent Skill, and `llms.txt`
  (https://sveltiacms.app/docs/working-with-ai) — register them for future config work.
- Keep the `# yaml-language-server: $schema=…` line for VS Code validation/autocomplete.

---

## Appendix A — Reference `public/admin/config.yml` (final state, Option A)

Build this up incrementally per phases (P1: backend=test + output + secondary; P2: backend=github;
P3: site_url/display_url/media folders + primary; P4: media_libraries). Replace ALL-CAPS placeholders.
Set `required` flags and audited widget types from Phase 0 — the flags below assume only
`Title`/`id`/`slug`/`filename` are required on primary; correct them against Zod.

```yaml
# yaml-language-server: $schema=https://unpkg.com/@sveltia/cms/schema/sveltia-cms.json

backend:
  name: github
  repo: YOUR_ORG/YOUR_REPO
  branch: main
  # base_url: https://YOUR_AUTHENTICATOR.workers.dev   # Phase 6, Path 2 only

site_url: https://YOUR_SITE_URL
display_url: https://YOUR_SITE_URL

media_folder: /assets/media        # repo path the Astro glob reads (blueprint §8.1)
public_folder: /assets/media       # value written into entries; Phase 3a adapter normalizes

media_libraries:
  all:
    slugify_filename: true
    max_file_size: 5242880         # 5 MB
    transformations:
      raster_image: { format: webp, quality: 85, width: 2048 }

output:
  omit_empty_optional_fields: true # required for Zod .optional() compatibility

collections:
  - name: secondary
    label: Secondary Resources
    label_singular: Secondary Resource
    folder: src/content/secondary
    create: true
    identifier_field: title
    summary: '{{title}} — {{type}} ({{date}})'
    sortable_fields: [title, date, type, region]
    view_groups:
      - { label: Type, field: type }
      - { label: Region, field: region }
    fields:
      - { name: title, label: Title, widget: string }
      - { name: date, label: Date, widget: datetime, type: date }        # YYYY-MM-DD
      - { name: type, label: Type, widget: select, options: [Lesson Plan, Syllabus, Interview] } # AUDIT values
      - { name: contributor, label: Contributor, widget: string }
      - { name: institution, label: Institution, widget: string }
      - { name: region, label: Region, widget: string }
      - { name: discipline, label: Discipline, widget: string }
      - { name: course-level, label: Course Level, widget: string, required: false }
      - { name: excerpt, label: Excerpt, widget: text, required: false }
      - { name: youtubeId, label: YouTube ID, widget: string, required: false,
          pattern: ['^[A-Za-z0-9_-]{11}$', 'Must be an 11-character YouTube video ID'] }
      - { name: body, label: Body, widget: markdown }

  - name: primary
    label: Primary Assets
    label_singular: Primary Asset
    file: data/ideas_project_assets.json   # Option A: single-file collection (JSON array)
    publish_mode: simple                   # editorial workflow unsupported for single-file
    identifier_field: Title
    summary: '{{Title}} ({{id}})'
    preview_path: 'primary/{{fields.slug}}' # slug FIELD, not CMS slug (= array position here)
    thumbnail: 'filename.*'                 # fallback: false, if config warns
    table_columns: [Title, id, Type, Country, Date]
    sortable_fields:
      - Title
      - { field: id, default_sort: asc }
      - Country
      - Type
    view_groups:
      - { label: Country, field: Country, collapsed: true }
      - { label: Type, field: Type, collapsed: true }
    view_filters:
      - { label: Missing image, field: filename, empty: true }
      - { label: Missing description, field: description, empty: true }
      - { label: Missing rights, field: Rights, empty: true }
    fields:
      - { name: Title, label: Title, widget: string }
      - { name: id, label: ID, widget: number }                          # AUDIT: number vs string
      - { name: slug, label: Slug, widget: string,
          pattern: ['^[a-z0-9]+(?:-[a-z0-9]+)*$', 'Lowercase letters, numbers and hyphens only'],
          hint: 'URL key for /primary/{slug}. Never change after publishing.' }
      - name: filename
        label: Images
        widget: image
        multiple: true
        min: 1
        media_folder: /assets/media
        public_folder: /assets/media
        media_libraries:
          all:
            filename_template: '{{fields.id}}-{{fields.slug}}'           # 4591-yali-….webp convention
      - { name: description, label: Description, widget: text, required: false }
      - { name: Creator, label: Creator, widget: string, required: false }        # AUDIT required flags
      - { name: Contributor, label: Contributor, widget: string, required: false }
      - { name: Institution, label: Institution, widget: string, required: false }
      - { name: Source, label: Source, widget: string, required: false }
      - { name: Rights, label: Rights, widget: string, required: false }
      - { name: Subject, label: Subject, widget: list, required: false }          # AUDIT: list vs string
      - { name: Language, label: Language, widget: string, required: false }
      - { name: Country, label: Country, widget: string, required: false }
      - { name: Region, label: Region, widget: string, required: false }
      - { name: Latitude, label: Latitude, widget: number, value_type: float, required: false }
      - { name: Longitude, label: Longitude, widget: number, value_type: float, required: false }
      - { name: Date, label: Date (DD/MM/YYYY), widget: datetime, type: date, format: 'DD/MM/YYYY', required: false }
      - { name: Coverage, label: Coverage, widget: string, required: false }
      - { name: Type, label: Type, widget: string, required: false }
      - { name: Dimensions, label: Dimensions, widget: string, required: false }
      - { name: Collection, label: Collection, widget: string, required: false }
```

## Appendix B — Option B variant (only if Phase 0 found a per-entry directory loader)

Replace the primary collection's `file`/`publish_mode` lines with:

```yaml
    folder: data/ideas_project_assets
    format: json
    extension: json
    slug: '{{fields.id}}-{{slug}}'   # AUDIT: must match the existing file-naming convention exactly
```

Keep everything else from Appendix A. Differences: editorial workflow becomes available; per-entry
diffs; `preview_path` still uses `{{fields.slug}}` (URL slug ≠ filename). Confirm
`generate-search-index.mjs` reads the same directory; if it reads the monolith, align it as a
separate audited task before enabling CMS writes.

## Appendix C — `scripts/audit-cms-readiness.mjs` (read-only)

```js
// Preflight audit for the Sveltia CMS integration. Read-only; safe to re-run.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const MONO = 'data/ideas_project_assets.json';
const DIR = 'data/ideas_project_assets';
const MEDIA = 'assets/media';

const hasMono = existsSync(MONO);
const hasDir = existsSync(DIR);
console.log('== Source shape ==', { monolith: hasMono, directory: hasDir });

let entries = [];
if (hasMono) entries = JSON.parse(readFileSync(MONO, 'utf8'));
else if (hasDir)
  entries = readdirSync(DIR).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')));
console.log('entries:', entries.length);

console.log('== Field types (first entry) ==');
const e0 = entries[0] ?? {};
for (const k of ['id', 'Title', 'slug', 'filename', 'Subject', 'Latitude', 'Longitude', 'Date', 'description']) {
  const v = e0[k];
  console.log(k, Array.isArray(v) ? 'array' : typeof v, JSON.stringify(v)?.slice(0, 80));
}

const dateRe = /^\d{2}\/\d{2}\/\d{4}$/;
const badDates = entries.filter((e) => e.Date && !dateRe.test(String(e.Date)));
console.log('== Dates NOT DD/MM/YYYY ==', badDates.length, badDates.slice(0, 5).map((e) => e.Date));

const slugs = entries.map((e) => e.slug);
const dupes = [...new Set(slugs.filter((s, i) => s && slugs.indexOf(s) !== i))];
console.log('== Duplicate slugs ==', dupes.slice(0, 10));
console.log('== Missing slug or filename[0] ==', entries.filter((e) => !e.slug || !e.filename?.[0]).length);

const media = new Set(
  existsSync(MEDIA) ? readdirSync(MEDIA, { recursive: true }).map((p) => basename(String(p))) : []
);
const missing = entries.filter((e) => e.filename?.[0] && !media.has(basename(e.filename[0])));
console.log('== filename[0] with no file in assets/media ==', missing.length,
  missing.slice(0, 5).map((e) => e.filename[0]));

const distinct = (k) => [...new Set(entries.flatMap((e) => (Array.isArray(e[k]) ? e[k] : [e[k]])).filter(Boolean))];
console.log('== Distinct Type ==', distinct('Type'));
console.log('== Distinct Country (count) ==', distinct('Country').length);

console.log('== Secondary frontmatter (heuristic) ==');
const SEC = 'src/content/secondary';
if (existsSync(SEC)) {
  for (const f of readdirSync(SEC).filter((f) => f.endsWith('.md'))) {
    const fm = readFileSync(join(SEC, f), 'utf8').split('---')[1] ?? '';
    const pick = (k) => (fm.match(new RegExp(`^${k}:.*$`, 'm')) ?? ['(missing)'])[0];
    console.log(f, '|', pick('type'), '|', pick('date'), '|', pick('course-level'));
  }
}
console.log('\nNEXT: read src/content.config.ts (loader + Zod optionality),',
  'src/lib/image-loaders.ts (map keys), scripts/generate-search-index.mjs (data source).');
```

## Appendix D — `.github/workflows/deploy.yml` (GitHub Pages hosting only)

```yaml
name: Deploy site
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build        # astro check + search index + hash + astro build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

## Appendix E — Symptom → cause → fix

| Symptom | Likely cause | Fix |
|---|---|---|
| Blank `/admin` page | `type="module"` / CSS link added; script blocked | Use exact Phase 1 HTML; check console/CSP |
| `/admin/` 404 in dev | Astro dev doesn't serve public dir indexes | Open `/admin/index.html` |
| Config error on login screen | Invalid option (e.g. `slug` on single-file collection) | Read error; validate vs schema; Appendix A/B rules |
| `astro check` fails after CMS save | Empty optional written; widget type ≠ Zod | `omit_empty_optional_fields: true`; fix widget/required |
| Image "Image not available" after CMS edit | Path-form filename vs basename map; extension not in glob | Phase 3a adapter; check `{jpg,jpeg,png,gif,webp}` |
| Edits invisible in dev | Vite watch ignores `data/`, `assets/media/` | Restart `npm run dev` |
| Duplicate `getStaticPaths` error | Test entry reused a `slug` | Unique slugs; audit dupes |
| New asset missing from search | Index not regenerated locally | `npm run build:search-index` (CI does it on deploy) |
| Whole JSON reformatted / props lost | Wrong collection type for loader shape | Re-run Phase 0 decision; Option A preserves undefined props |
| Auth aborted remotely | `base_url`/Worker misconfig; no repo write access | Phase 6 checks; PAT needs Contents+PRs RW |
| Saves refused on protected branch | Simple workflow commits directly | Phase 8 editorial workflow, or grant push rights |
| Upload named `IMG_1234.jpg` | Uploaded via Asset Library (no entry context) | Upload from the entry's Images field |

## Appendix F — Source docs (consulted; append `.md` for raw Markdown)

- Start guide: https://sveltiacms.app/docs/start
- Astro integration: https://sveltiacms.app/docs/frameworks/astro
- Local workflow (no proxy, Chromium-only): https://sveltiacms.app/docs/workflows/local
- GitHub backend & auth: https://sveltiacms.app/docs/backends/github
- Authenticator: https://github.com/sveltia/sveltia-cms-auth
- Entry collections / single-file: https://sveltiacms.app/docs/collections/entries/single-file
- Entry views (sort/group/filter): https://sveltiacms.app/docs/collections/entries/views
- Entry slugs: https://sveltiacms.app/docs/collections/entries/slugs
- Media folders: https://sveltiacms.app/docs/media/internal/folders
- Media features (webp, slugify, filename_template): https://sveltiacms.app/docs/media/features
- Image field: https://sveltiacms.app/docs/fields/image
- DateTime field: https://sveltiacms.app/docs/fields/datetime
- Editorial workflow: https://sveltiacms.app/docs/workflows/editorial
- Deployments: https://sveltiacms.app/docs/deployments
