import type { PicItem, ProviderPicImage } from '../types.js';

export function normalizeSeriesImages(pic: PicItem): ProviderPicImage[] {
  const images: ProviderPicImage[] = [];
  const seen = new Set<string>();
  for (const image of pic.images) {
    if (!image.url || seen.has(image.url)) continue;
    seen.add(image.url);
    images.push(image);
  }
  if (!seen.has(pic.url) && pic.url) {
    images.push({
      url: pic.url,
      ...(pic.width ? { width: pic.width } : {}),
      ...(pic.height ? { height: pic.height } : {}),
    });
  }
  return images;
}
