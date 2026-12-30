import { createHash } from 'node:crypto';
import path from 'node:path';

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
  writeMangaLocalFile,
} from '../utils/storage.js';
import { composeSeriesJson } from './library.js';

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
  return path.posix.dirname(local.replaceAll('\\', '/'));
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

export async function updateMangaLibraryMetadata(
  localSeriesId: string,
  input: MangaLibraryMetadataInput,
): Promise<MangaLibraryMetadataSyncResult | null> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  const first = rows[0];
  if (!first) return null;
  const canonical = selectCanonicalMangaRow(rows) ?? first;

  const metadata: MangaLibraryMetadataInput = {
    title: input.title.trim(),
    description: input.description.trim(),
    tags: normalizeTags(input.tags),
  };

  const directories = new Set<string>();
  for (const row of rows) {
    const directory = localSeriesDirectory(row);
    if (directory) directories.add(directory);
  }

  let syncedSeriesFiles = 0;
  const seriesJson = composeSeriesJson(canonical, metadata);
  for (const directory of directories) {
    const hasLocalFile = rows.some(
      (row) =>
        localSeriesDirectory(row) === directory &&
        ((row.localPath && mangaLocalFileExists(row.localPath)) ||
          (row.localCoverPath && mangaLocalFileExists(row.localCoverPath))),
    );
    if (!hasLocalFile) continue;
    await writeMangaLocalFile(buildMangaSeriesJsonPath(directory), Buffer.from(seriesJson, 'utf8'));
    syncedSeriesFiles += 1;
  }

  let updatedChapters = 0;
  for (const row of rows) {
    if (!row.localPath || !mangaLocalFileExists(row.localPath)) continue;
    const data = await readMangaLocalFile(row.localPath);
    if (!data) throw new Error(`本地章节文件无法读取：${row.localPath}`);
    const updated = updateCbzComicInfo(data, {
      seriesTitle: metadata.title,
      tags: metadata.tags,
    });
    const updatedBuffer = Buffer.from(updated);
    await writeMangaLocalFile(row.localPath, updatedBuffer);
    updateMangaChapterState(row.id, {
      fileSize: updatedBuffer.length,
      sha256: createHash('sha256').update(updatedBuffer).digest('hex'),
    });
    updatedChapters += 1;
  }

  updateMangaSeriesMetadata(localSeriesId, {
    seriesTitle: metadata.title,
    description: metadata.description,
    tags: metadata.tags,
  });
  return { updatedChapters, syncedSeriesFiles };
}
