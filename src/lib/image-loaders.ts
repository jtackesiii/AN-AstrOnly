import type { ImageMetadata } from 'astro';

/** Shared glob for all media images — evaluated once per dev server start. */
export const imageLoaders = import.meta.glob<ImageMetadata>(
  '../../assets/media/*.{jpg,jpeg,png,gif,webp}',
  { import: 'default' },
);

/**
 * Resolve a single image by filename using the shared glob.
 * Returns `null` if no matching loader is found.
 */
export async function resolveImage(filename: string): Promise<ImageMetadata | null> {
  const loader = imageLoaders[`../../assets/media/${filename}`];
  return loader ? await loader() : null;
}