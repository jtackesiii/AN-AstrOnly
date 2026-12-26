import type { ImageMetadata } from 'astro';

/** Shared glob for all media images (recursive) — evaluated once per dev server start. */
export const imageLoaders = import.meta.glob<ImageMetadata>(
  '../../assets/media/**/*.{jpg,jpeg,png,gif,webp}',
  { import: 'default' },
);

/** Shared glob for all media audio files (recursive) — evaluated once per dev server start. */
export const audioLoaders = import.meta.glob<string>(
  '../../assets/media/**/*.{mp3,wav,ogg,flac}',
  { import: 'default' },
);

/**
 * Reverse-lookup map from bare filename to its glob loader.
 * Built once at module load for O(1) resolution.
 */
const imageLoaderByFilename = new Map<string, () => Promise<ImageMetadata>>();
for (const [path, loader] of Object.entries(imageLoaders)) {
  const filename = path.split('/').pop() ?? '';
  imageLoaderByFilename.set(filename, loader as () => Promise<ImageMetadata>);
}

const audioLoaderByFilename = new Map<string, () => Promise<string>>();
for (const [path, loader] of Object.entries(audioLoaders)) {
  const filename = path.split('/').pop() ?? '';
  audioLoaderByFilename.set(filename, loader as () => Promise<string>);
}

/**
 * Represents a resolved media asset — either an image (ImageMetadata) or
 * an audio file (bare src string).
 */
export type MediaAsset = { kind: 'image'; metadata: ImageMetadata } | { kind: 'audio'; src: string };

/**
 * Normalize a path-like value to its bare filename.
 */
function bareFilename(value: string): string {
  return value.split('/').pop() ?? value;
}

/**
 * Resolve a single media file by filename.
 * Returns an ImageMetadata wrapper for images, a src-string wrapper for audio,
 * or `null` if no matching file is found.
 */
export async function resolveMedia(filename: string): Promise<MediaAsset | null> {
  const name = bareFilename(filename);
  const imageLoader = imageLoaderByFilename.get(name);
  if (imageLoader) {
    const metadata = await imageLoader();
    return { kind: 'image', metadata };
  }
  const audioLoader = audioLoaderByFilename.get(name);
  if (audioLoader) {
    const src = await audioLoader();
    return { kind: 'audio', src };
  }
  return null;
}

/**
 * Resolve a single image by filename (backwards-compatible alias).
 * Returns `null` if no matching image is found.
 */
export async function resolveImage(filename: string): Promise<ImageMetadata | null> {
  const asset = await resolveMedia(filename);
  return asset?.kind === 'image' ? asset.metadata : null;
}

/**
 * Resolve a single audio file by filename.
 * Returns the audio src string, or `null` if no matching audio file is found.
 */
export async function resolveAudio(filename: string): Promise<string | null> {
  const asset = await resolveMedia(filename);
  return asset?.kind === 'audio' ? asset.src : null;
}