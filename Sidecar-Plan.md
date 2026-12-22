# Architecture & Implementation Guide: Astro + Decap CMS + Web Worker Search

## System Context
This project uses **Astro** as the static/SSR framework, **Decap CMS** for content management, and manages a large dataset of approximately **4,000 JSON entries**. 

Because of the dataset size, standard patterns (single JSON files, client-side full-dataset parsing) will cause CMS UI crashes, slow build times, and terrible Core Web Vitals. This document dictates the strict architectural patterns required to handle this scale.

---

## 🛑 Golden Rules & Anti-Patterns

**DO:**
- Use folder-based collections in Decap CMS (one file per item).
- Use Astro Content Collections / Content Layer for type-safe build-time data access.
- Offload data fetching, parsing, and filtering to a Web Worker.
- Paginate or virtualize all large lists on the client.
- Use `document.createDocumentFragment()` when injecting multiple DOM nodes.

**DO NOT:**
- **NEVER** store all 4,000 items in a single `data.json` file for Decap CMS.
- **NEVER** fetch and parse the full dataset on the browser's main thread.
- **NEVER** render more than 50-100 DOM nodes at a time without virtualization.
- **NEVER** use heavy text/descriptions in the client-side search index; keep it lean.

---

## 1. CMS & Data Layer (Decap + Astro)

### Decap CMS Configuration
Decap must be configured to read/write individual JSON files in a folder. This prevents the CMS UI from freezing and keeps Git diffs clean.

```yaml
# decap-cms/config.yml (or admin/config.yml)
collections:
  - name: "items"
    label: "Dataset Items"
    folder: "src/content/items" # Or src/data/items depending on Astro setup
    format: "json"
    identifier_field: "id"
    slug: "{{id}}"
    fields:
      - { label: "ID", name: "id", widget: "string" }
      - { label: "Title", name: "title", widget: "string" }
      - { label: "Category", name: "category", widget: "string" }
      # ... other fields
```

### Astro Content Collections
Use Astro's Content Collections to validate the schema and generate static pages efficiently.

```typescript
// src/content/config.ts
import { z, defineCollection } from 'astro:content';

const itemsCollection = defineCollection({
  type: 'data', // Use 'data' for JSON files
  schema: z.object({
    id: z.string(),
    title: z.string(),
    category: z.string(),
    // Define strict schema for all 4000 items
  }),
});

export const collections = { items: itemsCollection };
```

---

## 2. Build-Time Data Optimization

Do not ship the full 4,000-item dataset to the client for search. 

1. Create an Astro build script or integration that runs after the build.
2. It must read the content collection and generate a **lean** `search-index.json`.
3. **Strip out** heavy fields (long descriptions, markdown, nested objects).
4. **Keep only** fields needed for faceting and display (e.g., `id`, `title`, `category`, `tags`, `thumbnail`, `slug`).
5. Output this to the `public/` directory so it is served as a static, cacheable asset.

---

## 3. Client-Side Search Architecture (Web Worker)

To maintain a 60fps UI and fast Interaction to Next Paint (INP), the Web Worker must own the data lifecycle.

### Worker Responsibilities (`src/workers/search.worker.js`)
- Fetch `/search-index.json` via the Fetch API.
- Parse the JSON off the main thread.
- Build an in-memory inverted index for O(1) facet lookups.
- Process `FILTER` messages, slice the results (pagination), and return only the necessary payload to the main thread.

### Main Thread Responsibilities (`src/components/SearchIsland.astro` or `.tsx`/`.vue`)
- Instantiate the worker using Vite's `new URL(..., import.meta.url)` syntax.
- Send `INIT` and `FILTER` messages.
- Listen for `READY` and `RESULTS` messages.
- Render **only** the paginated subset of results to the DOM.

### Vite Worker Instantiation Pattern
Always use this exact pattern to ensure Vite bundles the worker correctly:

```javascript
// Inside your Astro <script> or framework component
const worker = new Worker(
  new URL('../workers/search.worker.js', import.meta.url),
  { type: 'module' }
);
```

---

## 4. Reference Implementation Snippets

### Web Worker Template
```javascript
// src/workers/search.worker.js
let dataset = [];
let facetIndex = {};
let isReady = false;

function buildIndex(data) {
  const index = { categories: {} };
  data.forEach((item, idx) => {
    if (!index.categories[item.category]) index.categories[item.category] = [];
    index.categories[item.category].push(idx);
  });
  return index;
}

self.onmessage = async (e) => {
  const { type, payload } = e.data;

  if (type === 'INIT') {
    const response = await fetch('/search-index.json');
    dataset = await response.json();
    facetIndex = buildIndex(dataset);
    isReady = true;
    self.postMessage({ type: 'READY', totalItems: dataset.length });
  }

  if (type === 'FILTER' && isReady) {
    const { categories, page = 1, limit = 50 } = payload;
    
    // Filter logic using facetIndex for O(1) lookups...
    let results = dataset; // Simplified for template
    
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
```

### Main Thread UI Template
```javascript
// Inside Astro <script> tag
const worker = new Worker(new URL('../workers/search.worker.js', import.meta.url), { type: 'module' });
const resultsGrid = document.getElementById('results-grid');

worker.postMessage({ type: 'INIT' });

worker.onmessage = (e) => {
  if (e.data.type === 'RESULTS') {
    renderResults(e.data.payload.items);
  }
};

function renderResults(items) {
  // CRITICAL: Use DocumentFragment to prevent layout thrashing
  const fragment = document.createDocumentFragment();
  items.forEach(item => {
    const card = document.createElement('article');
    card.innerHTML = `<h3>${item.title}</h3>`;
    fragment.appendChild(card);
  });
  resultsGrid.replaceChildren(fragment);
}
```

---

## 5. Performance Guardrails for AI Agents

When writing or modifying code for this repository, adhere to these performance constraints:

1. **Debounce Inputs:** If implementing a text search input, wrap the `worker.postMessage({ type: 'FILTER' })` call in a debounce function (minimum 200ms).
2. **Strict Pagination:** Never return more than 50-100 items from the worker to the main thread at once. If the user needs to see more, implement pagination or infinite scroll.
3. **HTTP Caching:** Ensure the build pipeline appends a cache-busting hash to the search index URL (e.g., `/search-index.json?v=${BUILD_HASH}`) and set long `Cache-Control` headers in the hosting configuration.
4. **Lazy Loading:** Do not initialize the Web Worker or fetch the search index until the user actually navigates to the search page or interacts with the search UI.