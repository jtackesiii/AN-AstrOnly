# Architecture & Implementation Guide: Astro + Sveltia CMS + Web Worker Search

## System Context
This project uses **Astro v7.5** as the static site framework, **Sveltia** as the headless CMS (replacing Decap CMS), and manages a dataset of approximately **3,661 primary assets + secondary resources**.

The dataset size requires strict architectural patterns to prevent CMS UI crashes, slow builds, and poor Core Web Vitals. This document reflects the **current implemented state** and outlines remaining optimizations for Sveltia integration.

---

## 🛑 Golden Rules & Anti-Patterns

**DO:**
- ✅ Use folder-based collections (one file per item) — implemented at `data/ideas_project_assets/*.json`
- ✅ Use Astro Content Collections / Content Layer for type-safe build-time data access
- ☐ Offload data fetching, parsing, and filtering to a Web Worker — **pending**
- ✅ Paginate or virtualize all large lists on the client — implemented in `SearchBar.astro` (batch 24, infinite scroll)
- ☐ Use `document.createDocumentFragment()` when injecting multiple DOM nodes — **pending** (currently uses `innerHTML`)

**DO NOT:**
- ✅ **NEVER** store all items in a single `data.json` file — split into per-item files
- ☐ **NEVER** fetch and parse the full dataset on the browser's main thread — will be addressed by Web Worker
- ✅ **NEVER** render more than 50-100 DOM nodes at a time without virtualization — batch size 24 enforced
- ✅ **NEVER** use heavy text/descriptions in the client-side search index — lean index generated at build

---

## 📊 Current Implementation Status

| Component | Status | Location |
|-----------|--------|----------|
| **Per-item JSON storage** | ✅ Complete | `data/ideas_project_assets/<id>.json` (3,661 files) |
| **Content Collection loader** | ✅ Complete | `src/content.config.ts` |
| **Zod schema validation** | ✅ Complete | Same file, strict schemas for primary + secondary |
| **Image organization** | ✅ Complete | `assets/media/primary/`, `assets/media/secondary/` |
| **Image resolution** | ✅ Complete | `src/lib/image-loaders.ts` (recursive glob + filename map) |
| **Lean search index** | ✅ Complete | `public/search-index.json` (3,661 items, no descriptions) |
| **Cache-busting** | ✅ Complete | Hash in `public/search-index-hash.txt`, injected via `import.meta.env.SEARCH_INDEX_HASH` |
| **Build pipeline** | ✅ Complete | `npm run build` = `astro check && build:search-index && astro build` |
| **Client pagination** | ✅ Complete | `SearchBar.astro` — 24 items/batch, infinite scroll |
| **Web Worker** | ☐ Planned | `src/workers/search.worker.js` — not yet created |
| **Sveltia CMS config** | ☐ Pending | No `admin/` or `decap-cms/` config exists yet |

---

## 1. CMS & Data Layer (Sveltia + Astro)

### Sveltia CMS Configuration
Sveltia reads/writes individual JSON files in a folder, preventing CMS UI freezes and keeping Git diffs clean. The folder structure mirrors the Decap pattern but targets `data/ideas_project_assets/`:

```yaml
# sveltia.config.yml (or equivalent Sveltia config)
collections:
  - name: "primary-assets"
    label: "Primary Assets"
    folder: "data/ideas_project_assets"
    format: "json"
    identifier_field: "id"
    slug: "{{id}}"
    fields:
      - { label: "ID", name: "id", widget: "string", readonly: true }
      - { label: "Title", name: "Title", widget: "string" }
      - { label: "Creator", name: "Creator", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Contributor", name: "Contributor", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Institution", name: "Institution", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Source", name: "Source", widget: "string" }
      - { label: "Rights", name: "Rights", widget: "text" }
      - { label: "Subject", name: "Subject", widget: "list", field: { label: "Tag", name: "tag", widget: "string" } }
      - { label: "Language", name: "Language", widget: "list", field: { label: "Tag", name: "tag", widget: "string" } }
      - { label: "Country", name: "Country", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Region", name: "Region", widget: "string" }
      - { label: "Latitude", name: "Latitude", widget: "string" }
      - { label: "Longitude", name: "Longitude", widget: "string" }
      - { label: "Date (DD/MM/YYYY)", name: "Date", widget: "string" }
      - { label: "Coverage", name: "Coverage", widget: "list", field: { label: "Tag", name: "tag", widget: "string" } }
      - { label: "Type", name: "Type", widget: "string" }
      - { label: "Dimensions", name: "Dimensions", widget: "string" }
      - { label: "Collection", name: "Collection", widget: "string" }
      - { label: "Filename", name: "filename", widget: "list", field: { label: "File", name: "file", widget: "string" } }
      - { label: "Description", name: "description", widget: "text" }
      - { label: "Slug", name: "slug", widget: "string" }
  - name: "secondary-resources"
    label: "Secondary Resources"
    folder: "src/content/secondary"
    format: "frontmatter"
    fields:
      - { label: "Title", name: "title", widget: "string" }
      - { label: "Date", name: "date", widget: "datetime" }
      - { label: "Type", name: "type", widget: "string" }
      - { label: "Contributor", name: "contributor", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Institution", name: "institution", widget: "list", field: { label: "Name", name: "name", widget: "string" } }
      - { label: "Region", name: "region", widget: "string" }
      - { label: "Discipline", name: "discipline", widget: "string" }
      - { label: "Course Level", name: "course-level", widget: "string", required: false }
      - { label: "Tags", name: "tags", widget: "list", field: { label: "Tag", name: "tag", widget: "string" } }
      - { label: "Excerpt", name: "excerpt", widget: "text", required: false }
```

### Astro Content Collections (Current)
```typescript
// src/content.config.ts — already implemented
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { z } from 'astro/zod';
import { readFileSync, readdirSync } from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const itemsDir = join(__dirname, '../data/ideas_project_assets');

const assetsLoader = defineCollection({
  loader: async () => {
    const files = readdirSync(itemsDir).filter(f => f.endsWith('.json')).sort((a, b) => a.localeCompare(b));
    return files.map(file => {
      const raw = JSON.parse(readFileSync(join(itemsDir, file), 'utf-8'));
      return {
        id: String(raw.id),
        Title: raw.Title,
        Creator: raw.Creator ?? [],
        // ... all fields mapped
        filename: raw.filename,
        description: raw.description,
        slug: raw.slug,
      };
    });
  },
  schema: z.object({
    Title: z.string(),
    Creator: z.array(z.string()).default([]),
    // ... strict Zod schema matching the CMS fields
    slug: z.string(),
  }),
});

const secondaryCollection = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/secondary' }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    // ... secondary schema
    excerpt: z.string().optional(),
  }),
});

export const collections = { assets: assetsLoader, secondary: secondaryCollection };
```

---

## 2. Build-Time Data Optimization (Implemented)

1. **Lean search index** generated via `scripts/generate-search-index.mjs`:
   - Reads per-item JSON files directly (no `astro:content` import needed at script time)
   - Strips heavy fields (descriptions, markdown, nested objects)
   - Keeps only faceting/display fields: `id`, `Title`, `Collection`, `Region`, `Type`, `Date`, `Slug`, `Image` (filename)
   - Outputs to `public/search-index.json` (~1.2 MB vs 5 MB source)

2. **Cache-busting hash** generated at same time:
   - Writes `public/search-index-hash.txt` (timestamp base-36)
   - Injected via Vite `define` in `astro.config.mjs`:
     ```js
     define: { 'process.env.SEARCH_INDEX_HASH': JSON.stringify(searchIndexHash) }
     ```
   - Exposed to client via `BaseLayout.astro`:
     ```html
     <script is:inline>
       window.ASSET_CONFIG = window.ASSET_CONFIG || {};
       window.ASSET_CONFIG.searchIndexUrl = '/search-index.json?v=' + import.meta.env.SEARCH_INDEX_HASH;
     </script>
     ```

3. **Build script chain** in `package.json`:
   ```json
   "scripts": {
     "build:search-index": "node scripts/generate-search-index.mjs",
     "build": "astro check && npm run build:search-index && astro build"
   }
   ```

---

## 3. Client-Side Search Architecture (Web Worker — Planned)

### Worker Responsibilities (`src/workers/search.worker.js`)
- Fetch `/search-index.json?v=<hash>` via Fetch API (cache-busted)
- Parse JSON off main thread
- Build in-memory inverted index for O(1) facet lookups (Region, Type, Collection, Country, Subject)
- Process `FILTER` messages, slice results (pagination ≤50), return minimal payload

### Main Thread Responsibilities (`src/components/SearchBar.astro`)
- Instantiate worker **lazily** (on mount / search page interaction)
- Send `INIT` and `FILTER` messages
- Listen for `READY` and `RESULTS` messages
- Render **only** paginated subset to DOM using `document.createDocumentFragment()`

### Vite Worker Instantiation Pattern
```javascript
// Inside Astro <script> or framework component
const worker = new Worker(
  new URL('../workers/search.worker.js', import.meta.url),
  { type: 'module' }
);
```

### Message Protocol
```typescript
// Main → Worker
type WorkerMessage =
  | { type: 'INIT' }
  | { type: 'FILTER'; payload: { region?: string; type?: string; collection?: string; page: number; limit: number } };

// Worker → Main
type WorkerResponse =
  | { type: 'READY'; totalItems: number }
  | { type: 'RESULTS'; payload: { items: SearchIndexItem[]; totalMatches: number; page: number } }
  | { type: 'ERROR'; message: string };
```

---

## 4. Reference Implementation — Web Worker Template

```javascript
// src/workers/search.worker.js
let dataset = [];
let facetIndex = { region: {}, type: {}, collection: {}, country: {}, subject: {} };
let ready = false;

function buildFacetIndex(data) {
  const index = { region: {}, type: {}, collection: {}, country: {}, subject: {} };
  data.forEach((item, idx) => {
    if (item.Region) {
      if (!index.region[item.Region]) index.region[item.Region] = [];
      index.region[item.Region].push(idx);
    }
    if (item.Type) {
      if (!index.type[item.Type]) index.type[item.Type] = [];
      index.type[item.Type].push(idx);
    }
    if (item.Collection) {
      if (!index.collection[item.Collection]) index.collection[item.Collection] = [];
      index.collection[item.Collection].push(idx);
    }
    if (item.Country && Array.isArray(item.Country)) {
      item.Country.forEach(c => {
        if (!index.country[c]) index.country[c] = [];
        index.country[c].push(idx);
      });
    }
    if (item.Subject && Array.isArray(item.Subject)) {
      item.Subject.forEach(s => {
        if (!index.subject[s]) index.subject[s] = [];
        index.subject[s].push(idx);
      });
    }
  });
  return index;
}

self.onmessage = async (e) => {
  const { type, payload } = e.data;

  if (type === 'INIT' && !ready) {
    const response = await fetch(self.ASSET_CONFIG?.searchIndexUrl || '/search-index.json');
    dataset = await response.json();
    facetIndex = buildFacetIndex(dataset);
    ready = true;
    self.postMessage({ type: 'READY', totalItems: dataset.length });
  }

  if (type === 'FILTER' && ready) {
    const { region, type: typeFilter, collection, country, subject, page = 1, limit = 50 } = payload;

    let candidateIndices = null;
    if (region) candidateIndices = intersect(candidateIndices, facetIndex.region[region] || []);
    if (typeFilter) candidateIndices = intersect(candidateIndices, facetIndex.type[typeFilter] || []);
    if (collection) candidateIndices = intersect(candidateIndices, facetIndex.collection[collection] || []);
    if (country) candidateIndices = intersect(candidateIndices, facetIndex.country[country] || []);
    if (subject) candidateIndices = intersect(candidateIndices, facetIndex.subject[subject] || []);

    const results = candidateIndices ? candidateIndices.map(i => dataset[i]) : dataset;
    const start = (page - 1) * limit;

    self.postMessage({
      type: 'RESULTS',
      payload: {
        items: results.slice(start, start + limit),
        totalMatches: results.length,
        page
      }
    });
  }
};

function intersect(a, b) {
  if (a === null) return b;
  if (b === null) return [];
  const setB = new Set(b);
  return a.filter(i => setB.has(i));
}
```

---

## 5. Main Thread Integration — SearchBar Updates Needed

Current `SearchBar.astro` does **all filtering client-side** on the full dataset passed via props. To adopt the worker:

1. **Remove inline dataset** — stop passing `assets` prop to SearchBar for search pages
2. **Lazy worker init** — create worker on `onMount` or first search interaction
3. **Debounce FILTER** — ≥200ms debounce on text input
4. **Render via DocumentFragment** — replace `innerHTML` with fragment-based DOM injection
5. **Pagination UI** — keep infinite scroll sentinel but drive it from worker pages

```astro
<!-- src/components/SearchBar.astro (search page variant) -->
<script>
  let worker = null;
  let isWorkerReady = false;

  async function initWorker() {
    if (worker) return;
    worker = new Worker(new URL('../workers/search.worker.js', import.meta.url), { type: 'module' });
    
    worker.onmessage = (e) => {
      if (e.data.type === 'READY') {
        isWorkerReady = true;
        // trigger initial filter
      }
      if (e.data.type === 'RESULTS') {
        renderResults(e.data.payload.items, e.data.payload.totalMatches, e.data.payload.page);
      }
    };
    
    worker.postMessage({ type: 'INIT' });
  }

  function debounce(fn, ms) {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  const debouncedFilter = debounce((query, facets) => {
    if (!isWorkerReady) return;
    worker.postMessage({ type: 'FILTER', payload: { ...facets, q: query, page: 1, limit: 50 } });
  }, 200);

  function renderResults(items, total, page) {
    const grid = document.querySelector('.card-grid');
    const frag = document.createDocumentFragment();
    items.forEach(item => {
      const card = document.createElement('article');
      card.className = 'asset-card';
      card.innerHTML = `<a href="/primary/${item.Slug}"><img src="${item.Image}" loading="lazy"/><h3>${item.Title}</h3></a>`;
      frag.appendChild(card);
    });
    if (page === 1) grid.innerHTML = '';
    grid.appendChild(frag);
  }
</script>
```

---

## 6. Further Optimizations for Sveltia CMS Integration

### 6.1 Sveltia-Specific Configuration
| Task | Priority | Notes |
|------|----------|-------|
| Create `sveltia.config.yml` | 🔴 Critical | Map to existing `data/ideas_project_assets/` and `src/content/secondary/` |
| Configure Sveltia auth (Netlify Identity / Git Gateway) | 🔴 Critical | Required for CMS UI access |
| Add preview/deploy webhooks | 🟡 High | Trigger rebuilds on content changes |
| Define media library path | 🟡 High | Point to `assets/media/primary/` for primary assets |
| Set up local development proxy | 🟢 Medium | `npm run dev` + Sveltia local proxy |

### 6.2 Media Handling Improvements
| Task | Priority | Notes |
|------|----------|-------|
| **Upload → optimize pipeline** | 🔴 Critical | Sveltia uploads should trigger `sharp` WebP conversion + multiple widths |
| **Filename collision handling** | 🟡 High | Auto-generate `<id>-<slug>.webp` on upload; enforce uniqueness |
| **Alt text field in CMS** | 🟡 High | Add `altText` field to schema; use in `<Image alt={...}>` |
| **Focal point / cropping** | 🟢 Medium | Use `astro:assets` `getImage()` with `fit: 'cover'` + focal point |

### 6.3 Build & Performance
| Task | Priority | Notes |
|------|----------|-------|
| **Incremental Content Layer** | 🔴 Critical | Switch from `defineCollection` loader to Content Layer v2 for faster dev server |
| **ISR / on-demand revalidation** | 🟡 High | If moving to hybrid/SSR, use `astro:content` `watch` + webhook revalidate |
| **Search index differential updates** | 🟢 Medium | Only rebuild changed items in `generate-search-index.mjs` |
| **Bundle analysis** | 🟢 Medium | Add `@astrojs/bundle-analyzer` to CI |

### 6.4 Developer Experience
| Task | Priority | Notes |
|------|----------|-------|
| **Type-safe CMS config** | 🟡 High | Generate TypeScript types from Sveltia config → share with Astro schemas |
| **Content validation scripts** | 🟡 High | Pre-commit hook: `node scripts/validate-content.mjs` |
| **CMS preview URLs** | 🟢 Medium | Configure Sveltia preview to `/primary/{slug}` and `/secondary/{slug}` |
| **Migration tooling** | 🟢 Medium | Script to import legacy JSON/CSV into per-item files |

### 6.5 Content Modeling for Sveltia
| Improvement | Rationale |
|-------------|-----------|
| **Reference fields** (e.g., `Contributor` → separate "People" collection) | Avoids duplicate strings; enables bio pages |
| **Controlled vocabularies** for Region, Subject, Type | Consistent faceting; CMS dropdown instead of free text |
| **Versioning / drafts** | Sveltia supports draft/published; map to `draft: true` frontmatter |
| **Localization fields** | If multilingual needed, add `locale` and `translations` reference |

---

## 7. Performance Guardrails (Updated for Current State)

When writing or modifying code for this repository, adhere to these constraints:

1. **Debounce Inputs:** Text search inputs → wrap `worker.postMessage({ type: 'FILTER' })` in ≥200ms debounce.
2. **Strict Pagination:** Worker returns ≤50 items/page. Main thread renders only that page. Infinite scroll sentinel triggers next page.
3. **HTTP Caching:** `search-index.json` served with `Cache-Control: public, max-age=31536000, immutable` + cache-busting hash (`?v=<hash>`).
4. **Lazy Loading:** Web Worker instantiated only when user navigates to `/search/` or interacts with search UI. Never on initial page load.
5. **DocumentFragment Injection:** All multi-node DOM updates use `document.createDocumentFragment()` → single reflow.
6. **Image Optimization:** Always use `<Image>` from `astro:assets`. Never raw `<img>`. Widths: `[360, 720, 1200]` for cards; `[800, 1200, 1600]` for detail.
7. **Build-Time Validation:** `astro check` must pass before `astro build`. CI enforces this.
8. **No Monolithic JSON:** Any new data source must use folder-based per-item files (JSON or Markdown).
9. **Worker-Only Filtering:** Full-dataset filtering never runs on main thread. Main thread receives pre-filtered, paginated results only.
10. **Cache-Busting Discipline:** Every build regenerates `search-index-hash.txt`. Hosting config must serve `search-index.json` with long TTL + immutable.

---

## 8. Migration Checklist: Decap → Sveltia

| Item | Status | Notes |
|------|--------|-------|
| Per-item JSON files in `data/ideas_project_assets/` | ✅ Done | 3,661 files |
| Content Collection loader reading per-item files | ✅ Done | `src/content.config.ts` |
| Zod schemas matching CMS fields | ✅ Done | Strict validation |
| Image subfolders (`primary/`, `secondary/`) | ✅ Done | 3,678 images moved |
| Lean search index generation | ✅ Done | `scripts/generate-search-index.mjs` |
| Cache-busting hash + client injection | ✅ Done | `astro.config.mjs` + `BaseLayout.astro` |
| Sveltia config file | ☐ Pending | Create `sveltia.config.yml` |
| Sveltia auth + preview | ☐ Pending | Netlify Identity + preview URLs |
| Media upload → optimization pipeline | ☐ Pending | Requires Sveltia media library config |
| Web Worker implementation | ☐ Planned | `src/workers/search.worker.js` |
| SearchBar worker integration | ☐ Planned | Replace inline filtering |
| Content Layer v2 migration | ☐ Optional | Faster dev server, better DX |

---

## 9. Quick Reference — Key File Paths

| Purpose | Path |
|---------|------|
| Primary asset JSON files | `data/ideas_project_assets/<id>.json` |
| Secondary Markdown files | `src/content/secondary/*.md` |
| Content Collection config | `src/content.config.ts` |
| Image loader (recursive glob) | `src/lib/image-loaders.ts` |
| Search index generator | `scripts/generate-search-index.mjs` |
| Build config (cache-busting) | `astro.config.mjs` |
| Base layout (client config) | `src/layouts/BaseLayout.astro` |
| Search component | `src/components/SearchBar.astro` |
| Primary asset pages | `src/pages/primary/[slug].astro` |
| Secondary resource pages | `src/pages/secondary/[slug].astro` |
| Search page | `src/pages/search.astro` |
| **Web Worker (to create)** | `src/workers/search.worker.js` |
| **Sveltia config (to create)** | `sveltia.config.yml` |

---

*Last updated: 2026-12-22 — reflects build state after per-item JSON migration, image subfolder reorganization, lean search index generation, and cache-busting implementation. Web Worker and Sveltia CMS integration remain as next milestones.*