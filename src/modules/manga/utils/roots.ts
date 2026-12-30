import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';

export function parseMangaLibraryRoots(raw: string | undefined): string[] {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return [];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return [];
    const roots: string[] = [];
    const seen = new Set<string>();
    for (const value of parsed) {
      if (typeof value !== 'string') continue;
      const root = value.trim();
      if (!root || seen.has(root)) continue;
      seen.add(root);
      roots.push(root);
    }
    return roots;
  } catch {
    return [];
  }
}

export function getMangaLibraryRoots(): string[] {
  return parseMangaLibraryRoots(getConfigValue(ConfigKey.mangaLibraryRoots));
}
