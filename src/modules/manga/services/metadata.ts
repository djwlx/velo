import { createHash } from 'node:crypto';
import path from 'node:path';

import { rootLogger } from '../../../libs/logger.js';
import {
  listMangaRowsByLocalSeries,
  updateMangaChapterState,
  updateMangaSeriesMetadata,
} from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import { updateCbzComicInfo } from '../utils/cbz.js';
import { selectCanonicalMangaRow } from '../utils/series.js';
import {
  buildMangaSeriesJsonPath,
  mangaLocalFileExists,
  readMangaLocalFile,
  statMangaLocalEntry,
  writeMangaLocalFile,
} from '../utils/storage.js';
import { composeComicInfo, composeSeriesJson } from './library.js';

export type MangaLibraryMetadataInput = {
  title: string;
  description: string;
  tags: string[];
};

export type MangaLibraryMetadataSyncResult = {
  updatedChapters: number;
  syncedSeriesFiles: number;
};

function localSeriesDirectory(row: MangaRow): string | undefined {
  const local = row.localPath?.trim() || row.localCoverPath?.trim();
  if (!local) return undefined;
  const normalized = local.replaceAll('\\', '/');
  if (row.localPath && row.chapterId === '.') return normalized;
  return path.posix.dirname(normalized);
}

function normalizeTags(tags: string[]): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    normalized.push(tag);
  }
  return normalized;
}

export async function syncMangaLibraryFiles(
  localSeriesId: string,
): Promise<MangaLibraryMetadataSyncResult | null> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  const first = rows[0];
  if (!first) return null;
  const canonical = selectCanonicalMangaRow(rows) ?? first;
  const title = canonical.seriesTitle || canonical.seriesId;
  const description = canonical.description;
  let rawTags: string[] = [];
  try {
    const parsed: unknown = JSON.parse(canonical.tags);
    if (Array.isArray(parsed)) {
      rawTags = parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    rawTags = [];
  }
  const tags = normalizeTags(rawTags);

  const directories = new Set<string>();
  for (const row of rows) {
    const directory = localSeriesDirectory(row);
    if (directory) directories.add(directory);
  }

  let syncedSeriesFiles = 0;
  const seriesJson = composeSeriesJson(canonical, { title, description, tags });
  for (const directory of directories) {
    const hasLocalEntry = rows.some(
      (row) =>
        localSeriesDirectory(row) === directory &&
        ((row.localPath && statMangaLocalEntry(row.localPath)) ||
          (row.localCoverPath && mangaLocalFileExists(row.localCoverPath))),
    );
    if (!hasLocalEntry) continue;
    await writeMangaLocalFile(buildMangaSeriesJsonPath(directory), Buffer.from(seriesJson, 'utf8'));
    syncedSeriesFiles += 1;
  }

  let updatedChapters = 0;
  for (const row of rows) {
    if (!row.localPath) continue;
    const entry = statMangaLocalEntry(row.localPath);
    if (!entry) continue;
    if (entry.isDirectory) {
      try {
        await writeMangaLocalFile(
          `${row.localPath}/ComicInfo.xml`,
          Buffer.from(composeComicInfo(row, row.pageCount ?? 0), 'utf8'),
        );
        updatedChapters += 1;
      } catch (error) {
        rootLogger.warn(
          { err: error, chapterId: row.id, localPath: row.localPath },
          'sync manga metadata to folder failed',
        );
      }
      continue;
    }
    if (!entry.isFile) continue;
    try {
      const data = await readMangaLocalFile(row.localPath);
      if (!data) throw new Error(`本地章节文件无法读取：${row.localPath}`);
      const updated = updateCbzComicInfo(data, {
        seriesTitle: title,
        tags,
        title: row.chapterTitle || `第${row.chapterIndex}话`,
        number: row.chapterIndex,
      });
      const updatedBuffer = Buffer.from(updated);
      await writeMangaLocalFile(row.localPath, updatedBuffer);
      updateMangaChapterState(row.id, {
        fileSize: updatedBuffer.length,
        fileMtime: Date.now(),
        sha256: createHash('sha256').update(updatedBuffer).digest('hex'),
      });
      updatedChapters += 1;
    } catch (error) {
      rootLogger.warn(
        { err: error, chapterId: row.id, localPath: row.localPath },
        'sync manga metadata to cbz failed',
      );
    }
  }
  return { updatedChapters, syncedSeriesFiles };
}

export async function updateMangaLibraryMetadata(
  localSeriesId: string,
  input: MangaLibraryMetadataInput,
): Promise<MangaLibraryMetadataSyncResult | null> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) return null;
  const metadata: MangaLibraryMetadataInput = {
    title: input.title.trim(),
    description: input.description.trim(),
    tags: normalizeTags(input.tags),
  };
  updateMangaSeriesMetadata(localSeriesId, {
    seriesTitle: metadata.title,
    description: metadata.description,
    tags: metadata.tags,
  });
  return syncMangaLibraryFiles(localSeriesId);
}
