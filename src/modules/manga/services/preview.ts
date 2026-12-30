import path from 'node:path';

import { lookup } from 'mime-types';

import { getMangaRowById } from '../repositories/library.js';
import { listChapterImageNames, readChapterImage } from '../utils/chapter-content.js';
import { mangaLocalEntryExists } from '../utils/storage.js';

export type MangaLibraryChapterPages = {
  chapterId: number;
  title: string;
  pageCount: number;
  pages: Array<{ index: number; name: string }>;
};

function resolveChapterPath(chapterId: number): { localPath: string } | null {
  const row = getMangaRowById(chapterId);
  if (!row?.localPath || !mangaLocalEntryExists(row.localPath)) return null;
  return { localPath: row.localPath };
}

export async function getMangaLibraryChapterPages(
  chapterId: number,
): Promise<MangaLibraryChapterPages | null> {
  const row = getMangaRowById(chapterId);
  const resolved = resolveChapterPath(chapterId);
  if (!row || !resolved) return null;
  const images = await listChapterImageNames(resolved.localPath);
  if (!images.length) return null;
  return {
    chapterId: row.id,
    title: row.chapterTitle || `第${row.chapterIndex}话`,
    pageCount: images.length,
    pages: images.map((name, index) => ({
      index: index + 1,
      name: path.posix.basename(name.replaceAll('\\', '/')),
    })),
  };
}

export async function readMangaLibraryChapterPage(
  chapterId: number,
  pageIndex: number,
): Promise<{ data: Buffer; contentType: string; name: string } | null> {
  const resolved = resolveChapterPath(chapterId);
  if (!resolved) return null;
  const entry = await readChapterImage(resolved.localPath, pageIndex - 1);
  if (!entry) return null;
  return {
    data: entry.data,
    contentType: entry.contentType || lookup(entry.name) || 'image/jpeg',
    name: entry.name,
  };
}
