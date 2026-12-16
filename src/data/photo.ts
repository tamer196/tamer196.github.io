import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/profile/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
});

/** Resolves the `profile.photo` file name (src/assets/profile/) to image metadata. Throws if the file is missing, so the build fails (UX Spec §6). */
export function resolveProfilePhoto(name: string | undefined, available = files): ImageMetadata | undefined {
  if (!name) return undefined;
  const hit = Object.entries(available).find(([path]) => path.endsWith(`/${name}`));
  if (!hit) {
    throw new Error(`profile.photo "${name}" was not found in src/assets/profile/. Add the file or leave photo empty.`);
  }
  return hit[1].default;
}
