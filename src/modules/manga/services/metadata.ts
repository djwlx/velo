import { createHash } from 'node:crypto';

import { rootLogger } from '../../../libs/logger.js';
import {
  listMangaRowsByLocalSeries,
  updateMangaChapterState,
  updateMangaSeriesMetadata,
} from '../repositories/library.js';
import { updateCbzComicInfo } from '../utils/cbz.js';
import { resolveLocalSeriesDirectory, selectCanonicalMangaRow } from '../utils/series.js';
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
  authors?: string[];
  status?: string;
  publisher?: string;
};

export type MangaLibraryMetadataSyncResult = {
  updatedChapters: number;
  syncedSeriesFiles: number;
};

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function parseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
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

function metadataAuthors(metadata: Record<string, unknown>): string[] {
  if (Array.isArray(metadata.authors)) {
    return metadata.authors
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.trim())
      .filter(Boolean);
  }
  if (typeof metadata.author === 'string' && metadata.author.trim()) {
    return [metadata.author.trim()];
  }
  return [];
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
  const tags = normalizeTags(parseStringArray(canonical.tags));
  const metadata = parseMetadata(canonical.metadata);
  const writer = metadataAuthors(metadata).join(', ');
  const publisher = typeof metadata.publisher === 'string' ? metadata.publisher.trim() : '';

  const directories = new Set<string>();
  for (const row of rows) {
    const directory = resolveLocalSeriesDirectory([row]);
    if (directory) directories.add(directory);
  }

  let syncedSeriesFiles = 0;
  const seriesJson = composeSeriesJson(canonical, { title, description, tags });
  for (const directory of directories) {
    const hasLocalEntry = rows.some(
      (row) =>
        resolveLocalSeriesDirectory([row]) === directory &&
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
        writer,
        summary: description,
        publisher,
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
  const canonical = selectCanonicalMangaRow(rows) ?? rows[0]!;
  const metadata = parseMetadata(canonical.metadata);
  const title = input.title.trim();
  const description = input.description.trim();
  const tags = normalizeTags(input.tags);

  if (input.authors !== undefined) {
    const authors = normalizeTags(input.authors);
    if (authors.length) {
      metadata.authors = authors;
      metadata.author = authors[0];
    } else {
      delete metadata.authors;
      delete metadata.author;
    }
  }
  if (input.status !== undefined) {
    const status = input.status.trim();
    if (status === 'ongoing' || status === 'completed') metadata.status = status;
    else delete metadata.status;
  }
  if (input.publisher !== undefined) {
    const publisher = input.publisher.trim();
    if (publisher) metadata.publisher = publisher;
    else delete metadata.publisher;
  }

  updateMangaSeriesMetadata(localSeriesId, {
    seriesTitle: title,
    description,
    tags,
    metadata,
  });
  return syncMangaLibraryFiles(localSeriesId);
}
