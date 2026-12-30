import type { Dirent } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { listMangaRowsByLocalSeries } from '../repositories/library.js';
import { readCbzComicInfo } from '../utils/cbz.js';
import { parseSeriesJson } from '../utils/metadata-files.js';
import { resolveLocalSeriesDirectory } from '../utils/series.js';
import { resolveMangaStoredPath } from '../utils/storage.js';

const COVER_FILE = /^(?:cover|folder|series|poster)\.(?:jpe?g|png|webp|tbn)$/i;
const SERIES_JSON_FILE = /^series\.json$/i;
const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const ROLE_ORDER: Record<MangaLibraryStructureEntry['role'], number> = {
  seriesJson: 0,
  cover: 1,
  chapter: 2,
  other: 3,
};

export type MangaLibraryStructureChapter = {
  id: number;
  index: number;
  title: string;
  localPath: string;
  kind: 'cbz' | 'folder' | 'missing';
  exists: boolean;
  hasComicInfo: boolean;
  pageCount: number;
};

export type MangaLibraryStructureEntry = {
  name: string;
  kind: 'file' | 'directory';
  size?: number;
  role: 'seriesJson' | 'cover' | 'chapter' | 'other';
  chapterId?: number;
};

export type MangaLibraryStructure = {
  localSeriesId: string;
  directory?: string;
  directoryExists: boolean;
  seriesJson: { exists: boolean; valid: boolean };
  cover: { exists: boolean; fileName?: string };
  chapters: MangaLibraryStructureChapter[];
  entries: MangaLibraryStructureEntry[];
  komgaReady: boolean;
};

async function isFile(absolutePath: string): Promise<boolean> {
  try {
    return (await stat(absolutePath)).isFile();
  } catch {
    return false;
  }
}

export async function getMangaLibraryStructure(
  localSeriesId: string,
): Promise<MangaLibraryStructure | null> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) return null;

  const directory = resolveLocalSeriesDirectory(rows);
  const absoluteDirectory = directory ? resolveMangaStoredPath(directory) : null;
  let directoryExists = false;
  let directoryEntries: Dirent[] = [];
  if (absoluteDirectory) {
    try {
      const info = await stat(absoluteDirectory);
      if (info.isDirectory()) {
        directoryExists = true;
        directoryEntries = await readdir(absoluteDirectory, { withFileTypes: true });
      }
    } catch {
      directoryExists = false;
    }
  }

  const files = directoryEntries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'));
  const coverEntry =
    files.find((entry) => /^cover\./i.test(entry.name) && COVER_FILE.test(entry.name)) ??
    files.find((entry) => COVER_FILE.test(entry.name));
  const seriesJsonEntry = files.find((entry) => SERIES_JSON_FILE.test(entry.name));

  let seriesJsonValid = false;
  if (directoryExists && absoluteDirectory && seriesJsonEntry) {
    try {
      const raw = await readFile(path.join(absoluteDirectory, seriesJsonEntry.name), 'utf8');
      seriesJsonValid = parseSeriesJson(raw) !== null;
    } catch {
      seriesJsonValid = false;
    }
  }

  const chapterAbsoluteByPath = new Map<string, number>();
  for (const row of rows) {
    if (!row.localPath) continue;
    const absolute = resolveMangaStoredPath(row.localPath);
    if (absolute) chapterAbsoluteByPath.set(path.resolve(absolute), row.id);
  }

  const chapters: MangaLibraryStructureChapter[] = [];
  for (const row of rows) {
    const localPath = row.localPath?.trim().replaceAll('\\', '/') ?? '';
    const absoluteChapterPath = row.localPath ? resolveMangaStoredPath(row.localPath) : null;
    let exists = false;
    let kind: MangaLibraryStructureChapter['kind'] = 'missing';
    if (absoluteChapterPath) {
      try {
        const info = await stat(absoluteChapterPath);
        if (info.isDirectory()) {
          exists = true;
          kind = 'folder';
        } else if (info.isFile()) {
          exists = true;
          kind = 'cbz';
        }
      } catch {
        exists = false;
      }
    }
    let hasComicInfo = false;
    if (exists && absoluteChapterPath) {
      if (kind === 'folder') {
        hasComicInfo = await isFile(path.join(absoluteChapterPath, 'ComicInfo.xml'));
      } else if (kind === 'cbz') {
        hasComicInfo = Boolean(await readCbzComicInfo(absoluteChapterPath));
      }
    }
    chapters.push({
      id: row.id,
      index: row.chapterIndex,
      title: row.chapterTitle || `第${row.chapterIndex}话`,
      localPath,
      kind,
      exists,
      hasComicInfo,
      pageCount: row.pageCount ?? 0,
    });
  }

  const entries: MangaLibraryStructureEntry[] = [];
  if (directoryExists && absoluteDirectory) {
    for (const entry of directoryEntries) {
      if (entry.name.startsWith('.')) continue;
      const absoluteEntry = path.resolve(path.join(absoluteDirectory, entry.name));
      const chapterId = chapterAbsoluteByPath.get(absoluteEntry);
      let role: MangaLibraryStructureEntry['role'] = 'other';
      if (seriesJsonEntry && entry.name === seriesJsonEntry.name) role = 'seriesJson';
      else if (coverEntry && entry.name === coverEntry.name) role = 'cover';
      else if (chapterId !== undefined) role = 'chapter';
      let size: number | undefined;
      if (entry.isFile()) {
        try {
          size = (await stat(path.join(absoluteDirectory, entry.name))).size;
        } catch {
          size = undefined;
        }
      }
      entries.push({
        name: entry.name,
        kind: entry.isDirectory() ? 'directory' : 'file',
        ...(size !== undefined ? { size } : {}),
        role,
        ...(chapterId !== undefined ? { chapterId } : {}),
      });
    }
    entries.sort(
      (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || NATURAL_COLLATOR.compare(a.name, b.name),
    );
  }

  const komgaReady =
    directoryExists &&
    Boolean(seriesJsonEntry) &&
    seriesJsonValid &&
    Boolean(coverEntry) &&
    chapters.length > 0 &&
    chapters.every((chapter) => chapter.exists && chapter.hasComicInfo);

  return {
    localSeriesId,
    ...(directory ? { directory } : {}),
    directoryExists,
    seriesJson: { exists: Boolean(seriesJsonEntry), valid: seriesJsonValid },
    cover: {
      exists: Boolean(coverEntry),
      ...(coverEntry ? { fileName: coverEntry.name } : {}),
    },
    chapters,
    entries,
    komgaReady,
  };
}
