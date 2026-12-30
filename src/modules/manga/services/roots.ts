import { statSync } from 'node:fs';
import path from 'node:path';

import { setConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { getMangaLibraryRoots } from '../utils/roots.js';

export function listMangaLibraryRoots(): string[] {
  return getMangaLibraryRoots();
}

export type SaveMangaLibraryRootsResult =
  | { ok: true; roots: string[] }
  | { ok: false; message: 'invalidMangaLibraryRoots' | 'mangaLibraryRootNotFound' };

export function saveMangaLibraryRoots(input: readonly string[]): SaveMangaLibraryRootsResult {
  const roots: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const trimmed = raw.trim();
    if (
      !trimmed ||
      /[\r\n]/.test(trimmed) ||
      trimmed.includes('\u0000') ||
      !path.isAbsolute(trimmed)
    ) {
      return { ok: false, message: 'invalidMangaLibraryRoots' };
    }
    const normalized = path.resolve(trimmed);
    if (normalized === path.parse(normalized).root) {
      return { ok: false, message: 'invalidMangaLibraryRoots' };
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    try {
      const stat = statSync(normalized);
      if (!stat.isDirectory()) return { ok: false, message: 'mangaLibraryRootNotFound' };
    } catch {
      return { ok: false, message: 'mangaLibraryRootNotFound' };
    }
    roots.push(normalized);
    if (roots.length > 50) return { ok: false, message: 'invalidMangaLibraryRoots' };
  }
  setConfigValue(ConfigKey.mangaLibraryRoots, roots.length ? JSON.stringify(roots) : '');
  return { ok: true, roots };
}
