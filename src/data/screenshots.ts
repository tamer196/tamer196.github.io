import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/projects/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
});

/** UX Spec §5.4: screenshots are 16:10 (source 1600x1000), so the image and the placeholder share one box. */
const RATIO = 16 / 10;

/**
 * Resolves a project's `screenshot` file name (src/assets/projects/) to image metadata.
 * Throws if the file is missing or not 16:10, so the build fails (UX Spec §6) instead of shipping a broken or cropped card.
 */
export function resolveProjectScreenshot(name: string | undefined, available = files): ImageMetadata | undefined {
  if (!name) return undefined;
  const hit = Object.entries(available).find(([path]) => path.endsWith(`/${name}`));
  if (!hit) {
    throw new Error(
      `screenshot "${name}" was not found in src/assets/projects/. Add the file or leave screenshot empty.`,
    );
  }
  const meta = hit[1].default;
  if (Math.abs(meta.width / meta.height - RATIO) > 0.01) {
    throw new Error(
      `screenshot "${name}" is ${meta.width}x${meta.height}; it must be 16:10 (source 1600x1000) so it fits the card without cropping.`,
    );
  }
  return meta;
}
