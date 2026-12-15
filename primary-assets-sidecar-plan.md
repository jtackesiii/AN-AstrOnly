# Plan: Split primary assets into per-entry JSON sidecars

Status: **Deferred** — further bulk normalizations on the monolith come first.
Decided: Decap/Sveltia CMS, multiple non-technical editors, single-entry
editorial tweaks, sidecars at `data/primary/<slug>.json`.

## Why sidecars (vs. keeping the monolith)

Current state: `data/ideas_project_assets.json` is 5.19 MB / 3,705 entries
(~1.4 KB each, 21 fields), loaded whole-file by a custom loader at
`src/content.config.ts:11`. The 5 `scripts/normalize-*.mjs` rewrite it
wholesale (~10k-line diffs per commit in git history).

With a Decap/Sveltia CMS and multiple editors, the monolith fails:

- Any two editors save to the same file → conflicts / stale overwrites,
  even for unrelated entries.
- A data-file collection must load/rewrite 5.2 MB per save and present
  3,705 entries as one list — unusable in the CMS UI.
- One malformed entry breaks the entire JSON parse and every page.
- Reviewing a one-field fix means a huge, noisy diff.
- Already drifting: stale `ideas_project_assets_with_slugs.json`
  (3,707 entries) + `.bak` sit beside the canonical file.

Per-entry sidecars fix all of this (native folder-collection model, one
~1.4 KB form per save, clean diffs, parallel editing, granular Zod errors;
the `glob` loader pattern is already proven here for `secondary` at
`src/content.config.ts:63`). Costs accepted: one-time migration, bulk
transforms touch many files and lose atomicity (validate-all-then-write),
integrity must be enforced by a validator script (orphan
sidecars/media, slug-vs-filename drift, case-insensitive slug collisions
on Windows), and 3,705 small files slow checkout/watch.

Rejected alternatives: sharding the monolith (still breaks Decap list
editing at hundreds of entries per file); monolith as a generated
artifact (stale-generated risk, no Astro benefit).

## Migration steps (do after bulk normalizations finish)

1. **Pre-clean the canonical file:** decide `ideas_project_assets.json`
   (3,705) vs `_with_slugs.json` (3,707) — the loader uses the former;
   archive/remove the copies. Backfill the 31 entries with no `id`
   (today they all collapse to `id: "undefined"` at
   `src/content.config.ts:14`), the 1 missing slug, and confirm slug
   `-4`. Run any pending bulk normalization *before* splitting, while
   it's still one file.
2. **Split script** (`scripts/split-primary-assets.mjs`, dry-run-first
   like existing scripts): write `data/primary/<slug>.json` (2-space +
   trailing newline), then round-trip verify — reassemble and
   deep-compare against the source, assert counts/uniqueness/no
   case-insensitive collisions.
3. **Swap the loader** in `src/content.config.ts` to
   `glob({ pattern: '**/*.json', base: './data/primary' })` with the
   identical Zod schema; confirm JSON-entry support in Astro 7.4 (fall
   back to a directory-reading custom loader if needed). Pages and
   `src/lib/search-assets.ts` consume `getCollection('assets')`, so they
   should be untouched. Also verify dev-reload behavior:
   `astro.config.mjs:14` currently ignores `data/**` in the watcher.
4. **Adapt the 5 normalize scripts** to iterate the directory, writing
   only changed files (or defer until the next bulk pass is needed).
5. **Add a validator** (unique slug/id, slug == filename stem,
   `filename[0]` exists in `assets/media/`) wired into `npm run check`.
6. **CMS configuration:** Decap/Sveltia collection with fields mirroring
   the Zod schema (list widgets for array fields). **Prototype first
   with ~5 entries** — two open risks: (a) load performance listing
   3,705 entries (Sveltia likely better), (b) the image workflow, since
   `filename` is an array tied to media names like
   `4591-yali-vehicle….jpg`; decide whether editors paste a filename or
   a media widget stores the path.
7. **Cutover in one PR:** sidecars + loader swap + remove monolith;
   parity-check visible counts on `/primary/`, `/primary/[slug]`,
   `/search` before/after, then `npm run check && npm run build`.

## Open decisions

- Migrate `Date` (`DD/MM/YYYY` strings, parsed at
  `src/lib/search-assets.ts:34`) to ISO while touching everything?
- Treat `slug` as immutable (renaming a file in Decap doesn't follow a
  slug-field edit)?
