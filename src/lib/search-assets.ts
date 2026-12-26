import { getCollection } from 'astro:content';
import type { ImageMetadata } from 'astro';
import placeholderImage from '../assets/secondary-placeholder.svg';
import { resolveImage, resolveAudio } from './image-loaders';

export interface SearchAsset {
  id: string;
  Title: string;
  Description: string;
  Creator: string[];
  Contributor: string[];
  Institution: string[];
  Country: string[];
  Region: string;
  Subject: string[];
  Coverage: string[];
  Language: string[];
  /** Normalized ISO date (YYYY-MM-DD), or '' when missing/unparseable. */
  Date: string;
  Slug: string;
  Image: ImageMetadata;
  collection?: 'primary' | 'secondary';
  href?: string;
  /** Original filename array from the source data (primary assets only). */
  filename?: string[];
}

/** Asset metadata without a resolved image — filters run against this first. */
export type AssetMetadata = Omit<SearchAsset, 'Image'>;

/** Strictly parse a DD/MM/YYYY primary-asset date into ISO YYYY-MM-DD. */
export function parsePrimaryDate(raw: string | undefined): string {
  if (!raw) return '';
  const match = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return '';
  const [, dd, mm, yyyy] = match;
  const date = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== Number(yyyy) ||
    date.getUTCMonth() !== Number(mm) - 1 ||
    date.getUTCDate() !== Number(dd)
  ) {
    return '';
  }
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeValue(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Filter assets by a metadata key/value combination. Array fields
 * (Country, Subject, …) match when any element equals the value;
 * string fields match on equality. Comparison is case-insensitive.
 */
export function filterByMetadata<T extends AssetMetadata>(
  assets: readonly T[],
  key: keyof T,
  value: string | string[],
): T[] {
  const wanted = new Set(
    (Array.isArray(value) ? value : [value]).map(normalizeValue).filter(Boolean),
  );
  if (wanted.size === 0) return [];
  return assets.filter((asset) => {
    const field = asset[key];
    const values = Array.isArray(field)
      ? field
      : typeof field === 'string'
        ? [field]
        : [];
    return values.some((v) => wanted.has(normalizeValue(v)));
  });
}

/**
 * Filter assets whose normalized `Date` falls within the inclusive
 * ISO range [start, end], newest first (title A–Z breaks ties).
 */
export function filterByDateRange<T extends AssetMetadata>(
  assets: readonly T[],
  start: string,
  end: string,
): T[] {
  return assets
    .filter((asset) => asset.Date !== '' && asset.Date >= start && asset.Date <= end)
    .sort(
      (a, b) => b.Date.localeCompare(a.Date) || a.Title.localeCompare(b.Title),
    );
}

/** Inclusive ISO range for the current calendar year to date. */
export function getCurrentYearDateRange(now: Date = new Date()): {
  start: string;
  end: string;
} {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return { start: `${year}-01-01`, end: `${year}-${month}-${day}` };
}

type PrimaryDraft = AssetMetadata & { filename: string[] };
type AssetDraft = PrimaryDraft | AssetMetadata;

async function getPrimaryAssetMetadata(): Promise<PrimaryDraft[]> {
  const entries = await getCollection('assets').catch((error) => {
    console.error('Failed to load primary assets:', error);
    return [];
  });

  return entries
    .filter((entry) => entry.data.slug && entry.data.filename?.[0])
    .map((entry) => {
      const slug = entry.data.slug;
      return {
        id: entry.data.id,
        Title: entry.data.Title,
        Description: entry.data.description ?? '',
        Creator: entry.data.Creator ?? [],
        Contributor: entry.data.Contributor ?? [],
        Institution: entry.data.Institution ?? [],
        Country: entry.data.Country ?? [],
        Region: entry.data.Region ?? '',
        Subject: entry.data.Subject ?? [],
        Coverage: entry.data.Coverage ?? [],
        Language: entry.data.Language ?? [],
        Date: parsePrimaryDate(entry.data.Date),
        Slug: slug,
        collection: 'primary' as const,
        href: `/primary/${slug}`,
        filename: entry.data.filename ?? [],
      };
    });
}

async function getSecondaryAssetMetadata(): Promise<AssetMetadata[]> {
  const entries = await getCollection('secondary').catch((error) => {
    console.error('Failed to load secondary resources:', error);
    return [];
  });

  const sorted = [...entries].sort(
    (a, b) =>
      b.data.date.localeCompare(a.data.date) || a.data.title.localeCompare(b.data.title),
  );

  return sorted.map((entry) => ({
    id: entry.id,
    Title: entry.data.title,
    Description: entry.data.excerpt ?? '',
    Creator: [] as string[],
    Contributor: entry.data.contributor,
    Institution: entry.data.institution,
    Country: [] as string[],
    Region: entry.data.region,
    Subject: [...entry.data.discipline],
    Coverage: [
      entry.data.type,
      ...(entry.data['course-level'] != null
        ? [`Level ${entry.data['course-level']}`]
        : []),
    ],
    Language: [] as string[],
    Date: entry.data.date,
    Slug: entry.id,
    collection: 'secondary' as const,
    href: `/secondary/${entry.id}`,
  }));
}

/** Resolve images only for the drafts that survived filtering. */
async function resolveImages(drafts: readonly AssetDraft[]): Promise<SearchAsset[]> {
  const resolved = await Promise.all(
    drafts.map(async (draft): Promise<SearchAsset | null> => {
      if (draft.collection === 'primary') {
        const { filename, ...meta } = draft as PrimaryDraft;
        // Try each filename in order; use the first resolvable image.
        let image: ImageMetadata | null = null;
        for (const f of filename) {
          image = await resolveImage(f);
          if (image) break;
        }
        if (!image) {
          // No image found. Keep the entry searchable only if it has a
          // resolvable audio file; otherwise preserve prior behavior (drop it).
          const audio = await Promise.all(filename.map((f) => resolveAudio(f)));
          if (!audio.some(Boolean)) return null;
          image = placeholderImage;
        }
        return { ...meta, Image: image, filename };
      }
      return { ...(draft as AssetMetadata), Image: placeholderImage };
    }),
  );
  return resolved.filter((asset): asset is SearchAsset => asset !== null);
}

async function getAllAssetDrafts(): Promise<AssetDraft[]> {
  const [primary, secondary] = await Promise.all([
    getPrimaryAssetMetadata(),
    getSecondaryAssetMetadata(),
  ]);
  return [...primary, ...secondary];
}

export async function getPrimarySearchAssets(): Promise<SearchAsset[]> {
  return resolveImages(await getPrimaryAssetMetadata());
}

export async function getSecondarySearchAssets(): Promise<SearchAsset[]> {
  return resolveImages(await getSecondaryAssetMetadata());
}

export async function getUnifiedSearchAssets(): Promise<SearchAsset[]> {
  return resolveImages(await getAllAssetDrafts());
}

/** Unified assets matching a metadata predicate; images resolve only for matches. */
export async function getFilteredSearchAssets(
  predicate: (asset: AssetMetadata) => boolean,
): Promise<SearchAsset[]> {
  const drafts = await getAllAssetDrafts();
  return resolveImages(drafts.filter(predicate));
}

export interface MetadataFilter {
  key: keyof AssetMetadata;
  value: string | string[];
}

/** Unified assets matching every metadata key/value filter (collection order preserved). */
export async function getSearchAssetsByMetadata(
  ...filters: MetadataFilter[]
): Promise<SearchAsset[]> {
  let drafts = await getAllAssetDrafts();
  for (const { key, value } of filters) {
    drafts = filterByMetadata(drafts, key, value);
  }
  return resolveImages(drafts);
}

/** Unified assets with `Date` in the inclusive ISO range, newest first. */
export async function getSearchAssetsByDateRange(
  start: string,
  end: string,
): Promise<SearchAsset[]> {
  const drafts = await getAllAssetDrafts();
  return resolveImages(filterByDateRange(drafts, start, end));
}
