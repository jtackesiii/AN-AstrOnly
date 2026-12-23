import type { ImageMetadata } from 'astro';

/** Shared glob for all media images (recursive) — evaluated once per dev server start. */
export const imageLoaders = import.meta.glob<ImageMetadata>(
  '../../assets/media/**/*.{jpg,jpeg,png,gif,webp}',
  { import: 'default' },
);

/**
 * Reverse-lookup map from bare filename (e.g. "4591-yali-vehicle.webp")
 * to its glob loader. Built once at module load for O(1) resolution.
 */
const loaderByFilename = new Map<string, () => Promise<ImageMetadata>>();
for (const [path, loader] of Object.entries(imageLoaders)) {
  const filename = path.split('/').pop() ?? '';
  loaderByFilename.set(filename, loader as () => Promise<ImageMetadata>);
}

/**
 * Resolve a single image by filename using the shared glob.
 * Returns `null` if no matching loader is found.
 */
export async function resolveImage(filename: string): Promise<ImageMetadata | null> {
  // Normalize to bare filename (same logic as map construction)
  const bareFilename = filename.split('/').pop() ?? filename;
  const loader = loaderByFilename.get(bareFilename);
  return loader ? await loader() : null;
}