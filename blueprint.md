# ASIANetwork Digital Resource Hub — Project Blueprint

**Purpose:** This document provides a comprehensive overview of the ASIANetwork Digital Resource Hub Astro project, intended as a reference for AI-assisted development, onboarding, and maintenance.

---

## 1. Project Overview

- **Framework:** Astro v7.5.1 with `@astrojs/check` for strict TypeScript type-checking.
- **Engine requirement:** Node.js >= 22.23.4
- **Styling:** TailwindCSS-inspired CSS variables defined in `src/layouts/BaseLayout.astro`; design tokens documented in `ASIANetwork-style-card.md` v1.0.0.
- **Build pipeline:** `npm run build` = `astro check && npm run build:search-index && astro build`
- **Primary data:** 3,660 primary asset entries loaded from `data/ideas_project_assets.json` via a custom `astro:content` collection.
- **Secondary data:** 10 Markdown files in `src/content/secondary/` with schema defined in `src/content.config.ts`.
- **Build output:** Distributed to `dist/`.

---

## 2. Folder Structure (Key Directories)

| Directory | Purpose |
|---|---|
| `src/pages/` | Page routes (Astro file-based routing). `primary/[slug].astro` and `secondary/[slug].astro` are dynamic routes. |
| `src/components/` | Reusable Astro components: `AssetCard.astro`, `AssetCarousel.astro`, `AssetGallery.astro`, `SearchBar.astro`, `NavBar.astro`, `Footer.astro`, `YouTube.astro`. |
| `src/layouts/` | `BaseLayout.astro` wraps pages with NavBar and Footer; provides CSS custom properties (color tokens, spacing, typography). |
| `src/lib/` | Utility modules: `search-assets.ts` (filtering, date-range, metadata), `image-loaders.ts` (glob-based image resolution). |
| `data/` | `ideas_project_assets.json` — 3,660 primary asset entries with rich metadata. |
| `src/content/secondary/` | Markdown files for secondary resources (lesson plans, syllabi, interviews). |
| `assets/media/` | ~3,679 image files referenced by primary asset filenames (e.g. `4591-yali-vehicle-with-minaksi.webp`). |
| `public/` | Static assets and generated `search-index.json` / `search-index-hash.txt`. |
| `scripts/` | `generate-search-index.mjs` — regenerates the search index from `data/ideas_project_assets.json`. |

---

## 3. Content Collections

### 3.1 Primary Assets (`assets` collection)
- **Source:** `data/ideas_project_assets.json` — each entry is a JSON object with frontmatter-like fields.
- **Loader:** `src/content.config.ts` — `defineCollection` using `readdirSync` on `data/ideas_project_assets/`, parsing each `.json` file.
- **Schema (Zod):** Validates `Title`, `Creator`, `Contributor`, `Institution`, `Source`, `Rights`, `Subject`, `Language`, `Country`, `Region`, `Latitude`, `Longitude`, `Date`, `Coverage`, `Type`, `Dimensions`, `Collection`, `id`, `filename`, `description`, `slug`.
- **Slug requirement:** Each entry must have `entry.data.slug` and `entry.data.filename[0]` for the primary detail page to generate correctly.
- **Page routes:** `/primary/{slug}` generated from `src/pages/primary/[slug].astro`.
- **Build metadata:** `getStaticPaths()` in `src/pages/primary/[slug].astro` fetches all entries and emits a path per slug.

### 3.2 Secondary Resources (`secondary` collection)
- **Source:** Markdown files in `src/content/secondary/*.md`.
- **Loader:** `defineCollection` using `glob({ pattern: '**/*.md', base: './src/content/secondary' })`.
- **Schema (Zod):** `title`, `date`, `type`, `contributor`, `institution`, `region`, `discipline`, `course-level` (union `string | number`), `excerpt`, `youtubeId`.
- **Page routes:** `/secondary/{id}` generated from `src/pages/secondary/[slug].astro`.
- **Content rendering:** Uses Astro content `render()` to convert MDX/MD content to HTML.

---

## 4. Pages and Routing

| Path | File | Description |
|---|---|---|
| `/` | `src/pages/index.astro` | Home page: hero title, search form, recent assets carousel. |
| `/search` | `src/pages/search.astro` | Full-search page with filters, infinite scroll, card grid. |
| `/primary/{slug}` | `src/pages/primary/[slug].astro` | Detail page for a primary asset: title, metadata table, image gallery (single or multi). |
| `/secondary/{slug}` | `src/pages/secondary/[slug].astro` | Detail page for a secondary resource: title, excerpt, metadata, YouTube embed, TOC, main content. |
| `/primary/` | `src/pages/primary/index.astro` | Browse all primary assets with SearchBar filter. |
| `/secondary/` | `src/pages/secondary/index.astro` | Browse all secondary resources with SearchBar filter. |

### `src/pages/index.astro` (Home)
- Imports `AssetCarousel` with recent assets (filtered by current year date range).
- Renders a search form that GETs to `/search/`.
- Displays a welcome message and intro.

### `src/pages/search.astro` (Search)
- Accepts `?q=` query param.
- Calls `getUnifiedSearchAssets()` to fetch all assets with resolved images.
- Renders `SearchBar` with the full asset set.

### `src/pages/primary/[slug].astro` (Primary Detail)
- Uses `getStaticPaths()` to generate paths from collection entries.
- Receives `entry` as a prop; renders title, ID, image(s) via `<Image>` from `astro:assets`, and a metadata table.
- Falls back to `AssetGallery` if multiple valid images exist; shows "Image not available" placeholder if none.

### `src/pages/secondary/[slug].astro` (Secondary Detail)
- Fetches entry via `getCollection('secondary')`.
- Renders title, excerpt, metadata grid (type, contributor, institution, region, discipline, course-level, date).
- Conditionally embeds YouTube video via `YouTube` component if `youtubeId` is present.
- Renders full Markdown content via `render(entry)` and a Table of Contents from `h2` headings.

---

## 5. Components Library

| Component | Props | Key Features |
|---|---|---|
| `AssetCard.astro` | `id`, `title`, `filename?`, `image?`, `slug`, `href?`, `badge?` | Renders image via `<Image>` from `astro:assets`; lazy-loaded with widths `[360, 720]`; shows collection badge (`Primary`/`Secondary`); fallback "Image not available" placeholder. |
| `AssetCarousel.astro` | `title`, `assets`, `id?` | Horizontal scrollable carousel of `AssetCard`s; prev/next controls with aria labels; auto-initializes scroll logic; respects `prefers-reduced-motion`. |
| `AssetGallery.astro` | `images: ImageMetadata[]`, `title` | Grid gallery of images with responsive columns (1fr on mobile, 2 on 640px, 3 on 1024px). Uses `<Image>` with widths/sizes for responsive imaging. |
| `SearchBar.astro` | `assets`, `basePath?`, `itemNoun?`, `searchPlaceholder?`, `facetFields?`, `initialQuery?` | Full-featured search with: query input, filter accordions (Country, Region, Subject, Creator, Contributor, Institution, Coverage, Language), facet chips (selected filters), infinite scroll (load more), and results count. Filters are applied client-side via selected facet Map. |
| `NavBar.astro` | None (static links) | Sticky header with ASIANetwork logo + links: ASIANetwork-Home, Home, Primary, Secondary. Active link highlighted via `aria-current`. Logo image from `assets/brand/hero-logo.png`. |
| `Footer.astro` | None | Copyright year `© {year} ASIANetwork`. |
| `YouTube.astro` | `videoId`, `title?` | 16:9 responsive iframe wrapper; sets `allow` permissions; `loading="lazy"`. |

---

## 6. Layouts

### `BaseLayout.astro`
- **Includes:** NavBar, a `<slot />` for page content, Footer.
- **CSS Custom Properties:** Defines all design tokens (colors, typography, spacing, effects).
- **Search index config:** Injects `window.ASSET_CONFIG.searchIndexUrl = '/search-index.json?v=' + import.meta.env.SEARCH_INDEX_HASH` for client-side search.
- **Body layout:** Flex column, min-height `100dvh`, body > * `flex-shrink: 0`, main `flex: 1 0 auto`.

---

## 7. Search and Filtering System

### 7.1 Unified Search Assets
- `getUnifiedSearchAssets()` → resolves images for all primary and secondary assets.
- `getSearchAssetsByMetadata(...filters)` → filters by any metadata key/value (case-insensitive; array fields match any element).
- `getSearchAssetsByDateRange(start, end)` → filters by ISO date range, sorted newest first.

### 7.2 Client-Side Search Bar (`SearchBar.astro`)
- **Searchable text:** Combines `Title`, `Description`, `Creator`, `Contributor`, `Institution`, `Country`, `Region`, `Subject`, `Coverage`, `Language` per asset.
- **Facet filters:** Accordion-based UI for `Country`, `Region`, `Subject`, `Coverage`, `Contributor`, `Institution`.
- **Selected filters:** Shown as interactive chips; removable.
- **Infinite scroll:** Batches of 24 results; sentinel-based `IntersectionObserver` for loading more.
- **Initial query:** If `?q=` param exists in URL and differs from `initialQuery`, the search input is pre-filled and results render immediately.

### 7.3 Search Index
- Generated by `scripts/generate-search-index.mjs` → writes `public/search-index.json` and `public/search-index-hash.txt`.
- Hash (`my0fp0qz`) is used as cache-busting query param `?v=` in the search index URL.
- `astro.config.mjs` reads the hash and exposes it as `process.env.SEARCH_INDEX_HASH` and `import.meta.env.SEARCH_INDEX_HASH`.

---

## 8. Image Handling and Optimization

### 8.1 Primary Assets
- Images referenced by `filename[0]` field in each JSON entry.
- `src/lib/image-loaders.ts` — shared glob `import.meta.glob<ImageMetadata>('../../assets/media/**/*.{jpg,jpeg,png,gif,webp}')` built once per dev server start.
- `resolveImage(filename)` → O(1) map lookup → returns `ImageMetadata` or `null`.
- `AssetCard` uses `resolveImage(firstFilename)`; if `null`, shows placeholder "Image not available".
- `src/pages/primary/[slug].astro` resolves images and falls back to `AssetGallery` (multi) or placeholder (none).
- `SearchBar.astro` uses `getImage({ src: a.Image, widths: [360, 720] })` to transform images via Astro's image service.

### 8.2 Secondary Resources
- No image resolution from `assets/media/`; uses a placeholder `src/assets/secondary-placeholder.svg`.
- `SearchBar.astro` for secondary sets `Image: placeholderImage` for every asset.
- Detail page `src/pages/secondary/[slug].astro` has no image rendering beyond the placeholder.

### 8.3 Astro Image Optimization
- All image rendering uses Astro's `<Image>` component (from `astro:assets` or `astro:content`).
- Supports `widths`, `sizes`, `formats`, `loading="lazy"`, and `object-fit: cover`.
- Image placeholders are used when no resolvable image exists.

---

## 9. Build and Development Process

### 9.1 Commands
| Command | Action |
|---|---|
| `npm install` | Installs dependencies (`astro`, `@astrojs/check`, etc.). |
| `npm run dev` | Starts dev server at `localhost:4321`. Note: Vite ignores `**/assets/media/**` and `**/data/**` — changes to assets/data require server restart or full rebuild. |
| `npm run build` | Runs `astro check && npm run build:search-index && astro build`. **Check must pass first** — build won't run if typecheck fails. |
| `npm run preview` | Preview production build locally. |
| `npm run check` | Run `astro check` only. |
| `npm run lint` | `eslint src --ext .astro,.ts,.js` — only source files. |
| `npm run build:search-index` | Generates `public/search-index.json` and `search-index-hash.txt` from `data/ideas_project_assets.json`. |

### 9.2 Astro Configuration (`astro.config.mjs`)
- `compressHTML: true`, `inlineStylesheets: 'auto'`.
- Vite `server.watch.ignored: ['**/assets/media/**', '**/data/**']` — excludes media and data from HMR watch; edits require restart.
- `define: { 'process.env.SEARCH_INDEX_HASH': JSON.stringify(searchIndexHash) }` for cache-busting.

### 9.3 TypeScript
- `tsconfig.json` extends `astro/tsconfigs/strict`, includes `.astro/types.d.ts` and `**/*`, excludes `dist`.
- All `.astro` and `.ts` files in `src/` are type-checked.

### 9.4 Normalization Scripts (reference)
- `scripts/normalize-*.mjs` — process `data/ideas_project_assets.json` to fix descriptions, titles, sources, rights. Apply with `--write` flag. Enforce invariants (email/URL/ellipsis/decimal counts preserved) and idempotency.

---

## 10. Design Tokens (from `ASIANetwork-style-card.md` v1.0.0)

### Colors
| Token | HEX | Tailwind |
|---|---|---|
| `color.primary` | `#1E3A5F` | `blue-900` |
| `color.accent` | `#C84B31` | `orange-700` |
| `color.accent.hover` | `#A83C26` | `orange-800` |
| `color.secondary` | `#B89B5E` | `yellow-700` |
| `color.bg` | `#FAFAF9` | `stone-50` |
| `color.surface` | `#FFFFFF` | `white` |
| `color.text.primary` | `#1C1917` | `stone-900` |
| `color.text.muted` | `#57534E` | `stone-600` |

### Typography
- Heading font: `Merriweather`, Georgia, serif
- Body font: `Inter`, system-ui, -apple-system, sans-serif

### Spacing Scale
- `--space-xs: 0.5rem` (8px)
- `--space-sm: 1rem` (16px)
- `--space-md: 1.5rem` (24px)
- `--space-lg: 2rem` (32px)
- `--space-xl: 3rem` (48px)
- `--space-2xl: 4rem` (64px)

### Border Radius
- `--radius-sm: 4px`
- `--radius-md: 8px`
- `--radius-button: 6px`
- `--radius-pill: 9999px`

### Shadows
- `--shadow-sm: 0 1px 3px rgba(0,0,0,0.05)`
- `--shadow-md: 0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)`

### Transitions
- `--transition-base: all 0.2s ease-in-out`

---

## 11. Key Technical Details and Anti-Patterns

### Anti-Patterns (from consolidated expert guidelines)

| Anti-Pattern | Why It Fails | Correct Approach |
|---|---|---|
| Using React/Vue for static-only UI | Ships unnecessary JS; kills Astro's zero-JS default | Use `.astro` components for static content |
| Raw `` tags instead of `<Image>` | Misses LCP optimization, format conversion, lazy loading | Use `<Image>` from `astro:assets` always |
| Content without Zod schema | Frontmatter errors surface at runtime, not build time | Define schema in `src/content/config.ts` |
| `client:load` for everything | Loads all island JS on page load; defeats partial hydration | Use `client:idle` or `client:visible` for below-fold islands |
| `Astro.glob()` for structured content | Returns untyped; no schema validation | Use `getCollection()` from `astro:content` |

### Important Conventions
- **Island hydration:** All island components explicitly use `client:*` directives where needed; never rely on defaults.
- **Content collections:** All structured content uses `defineCollection()` + Zod schema — frontmatter errors caught at build time.
- **Image optimization:** Every image rendered through Astro's `<Image>` component; raw `` tags are prohibited in new code.
- **Date parsing:** Primary asset dates in `DD/MM/YYYY` format parsed via `parsePrimaryDate()` in `src/lib/search-assets.ts` to ISO `YYYY-MM-DD`. Secondary dates expected ISO `YYYY-MM-DD`.
- **Search index hash:** Generated via `Date.now().toString(36)`; used for cache-busting. Must be regenerated when assets data changes.

---

## 12. Files Summary

| File | Purpose |
|---|---|
| `astro.config.mjs` | Astro build config; Vite watch exclusions; search-index hash. |
| `tsconfig.json` | Strict TS config extending `astro/tsconfigs/strict`. |
| `package.json` | Scripts: `dev`, `build`, `check`, `lint`, `preview`, `build:search-index`. |
| `data/ideas_project_assets.json` | 3,660 primary asset entries (JSON). |
| `data/ideas_project_assets_with_slugs.json` | Same data with additional `slug` field (used for some workflows). |
| `scripts/generate-search-index.mjs` | Generates `public/search-index.json` + hash. |
| `src/content.config.ts` | Defines `assets` and `secondary` content collections with Zod schemas. |
| `src/lib/search-assets.ts` | Core search/filtering logic: `getUnifiedSearchAssets`, `getSearchAssetsByMetadata`, `getSearchAssetsByDateRange`, `filterByMetadata`, `filterByDateRange`. |
| `src/lib/image-loaders.ts` | Shared glob map for resolving `assets/media/` images by filename. |
| `src/layouts/BaseLayout.astro` | Root layout with CSS tokens, NavBar, Footer, search-index config. |
| `src/pages/index.astro` | Home page with carousel and search form. |
| `src/pages/search.astro` | Full-search page with filterable card grid. |
| `src/pages/primary/[slug].astro` | Primary asset detail page. |
| `src/pages/secondary/[slug].astro` | Secondary resource detail page. |
| `src/pages/primary/index.astro` | Browse all primary assets with SearchBar. |
| `src/pages/secondary/index.astro` | Browse all secondary resources with SearchBar. |
| `src/components/NavBar.astro` | Sticky header with navigation links. |
| `src/components/Footer.astro` | Copyright footer. |
| `src/components/SearchBar.astro` | Full-featured search and filter component. |
| `src/components/AssetCard.astro` | Individual asset card with image and badge. |
| `src/components/AssetCarousel.astro` | Horizontal carousel of asset cards. |
| `src/components/AssetGallery.astro` | Grid gallery of images. |
| `src/components/YouTube.astro` | YouTube embed wrapper. |
| `ASIANetwork-style-card.md` | Design token reference (colors, typography, spacing). |
| `public/search-index.json` | Generated search index (3,660 items approx.). |
| `public/search-index-hash.txt` | Cache-busting hash (`my0fp0qz`). |

---

## 13. Extending the Project

### Adding a New Primary Asset
1. Add a new JSON entry to `data/ideas_project_assets.json` with all required fields: `Title`, `id`, `filename` (at least one), `slug`, and other metadata.
2. Ensure the image file exists in `assets/media/` with a matching filename.
3. Run `npm run build:search-index` to regenerate the search index (or the hash will be stale).
4. The new asset will automatically appear at `/primary/{slug}` and in the browse/search pages.

### Adding a New Secondary Resource
1. Create a new `.md` file in `src/content/secondary/` with frontmatter matching the Zod schema (`title`, `date`, `type`, `contributor`, `institution`, `region`, `discipline`, `course-level?`, `excerpt?`, `youtubeId?`).
2. The new resource will automatically appear at `/secondary/{id}` and in the browse/search pages.

### Adding a New Filter Facet
1. Add the facet key to `FACET_FIELDS` in `src/components/SearchBar.astro`.
2. Add filtering logic in the client script if needed (currently the facet system is auto-generated from `FACET_FIELDS`).
3. Update the CSS as needed for the new filter chip/accordion styling.

### Changing Design Tokens
1. Edit the CSS custom properties in `src/layouts/BaseLayout.astro` (colors, spacing, typography).
2. Update `ASIANetwork-style-card.md` to document the changes.
3. Re-run `npm run build` to propagate changes.

---

## 14. Known Quirks and Gotchas

- **Dev server HMR exclusion:** `vite.server.watch.ignored` excludes `**/assets/media/**` and `**/data/**`. Editing asset data or images requires restarting `npm run dev` for changes to reflect.
- **`astro check` is gatekeeping:** `npm run build` won't run if `astro check` fails. Common failures include mismatched content collection types or invalid frontmatter.
- **Image filename matching:** When adding a primary asset image, the filename must match one of the globbed patterns in `src/lib/image-loaders.ts` (`../../assets/media/**/*.{jpg,jpeg,png,gif,webp}`); otherwise the image will be `null` and show "Image not available".
- **Search index hash staleness:** The hash in `search-index-hash.txt` is based on `Date.now()` at generation time. If you regenerate the search index manually, the hash will change, which may break cached search results.
- **`client:*` hydration defaults:** Astro's default island hydration is `client:load`. Be explicit about hydration strategy if a component should not load immediately.
- **Secondary content rendering:** `src/pages/secondary/[slug].astro` uses `render(entry)` which converts the MDX/MD content to HTML. Ensure frontmatter schema is consistent so `render` doesn't fail.
