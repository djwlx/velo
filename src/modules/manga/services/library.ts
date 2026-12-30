import { createHash } from 'node:crypto';
import path from 'node:path';

import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createTaskBatch, hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  deleteMangaAssociationsByLocalSeries,
  deleteMangaRowById,
  deleteMangaSeriesRows,
  getMangaAssociationBySource,
  getMangaRowById,
  listMangaAssociations,
  listMangaLibrarySeries,
  listMangaLocalPathRows,
  listMangaRowsByLocalSeries,
  listMangaRowsByLocalSeriesSource,
  listMangaRowsBySource,
  listMangaSeriesSources,
  resolveMangaLibraryLocalSeriesId as resolveLocalSeriesIdFromRepository,
  updateMangaChapterOrder,
  updateMangaChapterState,
  updateMangaSeriesMetadata,
  upsertMangaAssociation,
  upsertMangaSeriesChapters,
} from '../repositories/library.js';
import type { MangaLibrarySeriesSummaryRow } from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import type { MangaProviderKey } from '../types.js';
import { createCbz } from '../utils/cbz.js';
import type { CbzEntry } from '../utils/cbz.js';
import { matchesChapterKeys, buildChapterMatchKeys } from '../utils/chapter-match.js';
import { buildMangaLocalSeriesId, selectCanonicalMangaRow } from '../utils/series.js';
import {
  buildMangaChapterPath,
  buildMangaCoverPath,
  buildMangaSeriesDirectory,
  buildMangaSeriesJsonPath,
  mangaLocalEntryExists,
  mangaLocalFileExists,
  moveMangaLocalFile,
  readMangaLocalImage,
  removeMangaLocalDirectory,
  removeMangaLocalFile,
  writeMangaLocalFile,
} from '../utils/storage.js';
import { normalizeMangaLibraryChapterOrder } from './chapter-files.js';
import {
  fetchMangaProviderPageImage,
  fetchMangaProviderProxyImage,
  getMangaDownloadQualities,
  getMangaProviderChapters,
  getMangaProviderName,
  getMangaProviderPagesRaw,
  getMangaProviderSeriesRaw,
  isMangaProviderKey,
  isProviderReady,
  isSupportedMangaQuality,
} from './providers.js';

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export type MangaLibraryProvider = MangaProviderKey | 'local';

export type MangaLibrarySource = {
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
};

export type MangaLibrarySeries = {
  localSeriesId: string;
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
  seriesUrl: string;
  coverUrl?: string;
  localCoverPath?: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
  publisher: string;
  sources: MangaLibrarySource[];
  chapterCount: number;
  localChapterCount: number;
  downloadedCount: number;
  failedCount: number;
  lastError: string;
  updatedAt: number;
};

export type MangaLibraryChapter = {
  id: number;
  provider: MangaLibraryProvider;
  seriesId: string;
  chapterId: string;
  title: string;
  index: number;
  pageCount?: number;
  quality: string;
  localPath?: string;
  localCoverPath?: string;
  downloadStatus: string;
  downloadError: string;
  origin: 'managed' | 'local';
  fileSize?: number;
  downloadedAt?: number;
};

export type MangaLibraryListResult = {
  items: MangaLibrarySeries[];
  total: number;
  page: number;
  pageSize: number;
};

export type MangaLibrarySeriesDetail = {
  series: MangaLibrarySeries;
  chapters: MangaLibraryChapter[];
};

export function mangaSeriesTaskScope(localSeriesId: string): string {
  return `manga:${localSeriesId}`;
}

export function resolveMangaLibraryLocalSeriesId(
  provider: string,
  seriesId: string,
): string | undefined {
  return resolveLocalSeriesIdFromRepository(provider, seriesId);
}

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

function seriesMetadataInfo(raw: string): {
  authors: string[];
  status: string;
  publisher: string;
} {
  const metadata = parseMetadata(raw);
  const authors = Array.isArray(metadata.authors)
    ? metadata.authors
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
    : typeof metadata.author === 'string' && metadata.author.trim()
      ? [metadata.author.trim()]
      : [];
  const status =
    metadata.status === 'completed' || metadata.status === 'ongoing' ? metadata.status : '';
  const publisher = typeof metadata.publisher === 'string' ? metadata.publisher.trim() : '';
  return { authors, status, publisher };
}

function summaryRowToSeries(
  row: MangaLibrarySeriesSummaryRow,
  sources: MangaLibrarySource[],
): MangaLibrarySeries {
  const canonical =
    sources.find(
      (source) => buildMangaLocalSeriesId(source.provider, source.seriesId) === row.localSeriesId,
    ) ?? sources[0];
  const metadataInfo = seriesMetadataInfo(row.metadata);
  return {
    localSeriesId: row.localSeriesId,
    provider: (canonical?.provider ?? row.provider) as MangaLibraryProvider,
    providerName: canonical?.providerName ?? row.providerName,
    seriesId: canonical?.seriesId ?? row.seriesId,
    title: row.seriesTitle || row.seriesId,
    seriesUrl: row.seriesUrl,
    ...(row.seriesCoverUrl ? { coverUrl: row.seriesCoverUrl } : {}),
    ...(row.localCoverPath ? { localCoverPath: row.localCoverPath } : {}),
    description: row.description,
    tags: parseStringArray(row.tags),
    authors: metadataInfo.authors,
    status: metadataInfo.status,
    publisher: metadataInfo.publisher,
    sources,
    chapterCount: Number(row.chapterCount ?? 0),
    localChapterCount: Number(row.localChapterCount ?? 0),
    downloadedCount: Number(row.downloadedCount ?? 0),
    failedCount: Number(row.failedCount ?? 0),
    lastError: row.lastError ?? '',
    updatedAt: Number(row.updatedAt ?? 0),
  };
}

function rowToChapter(row: MangaRow): MangaLibraryChapter {
  return {
    id: row.id,
    provider: row.provider as MangaLibraryProvider,
    seriesId: row.seriesId,
    chapterId: row.chapterId,
    title: row.chapterTitle || `第${row.chapterIndex}话`,
    index: row.chapterIndex,
    ...(row.pageCount !== null ? { pageCount: row.pageCount } : {}),
    quality: row.quality,
    ...(row.localPath ? { localPath: row.localPath } : {}),
    ...(row.localCoverPath ? { localCoverPath: row.localCoverPath } : {}),
    downloadStatus: row.downloadStatus,
    downloadError: row.downloadError,
    origin: row.origin === 'local' ? 'local' : 'managed',
    ...(row.fileSize !== null ? { fileSize: row.fileSize } : {}),
    ...(row.downloadedAt ? { downloadedAt: row.downloadedAt.getTime() } : {}),
  };
}

function rowsToSeriesDetail(
  rows: MangaRow[],
  sources: MangaLibrarySource[],
): MangaLibrarySeriesDetail | null {
  const first = rows[0];
  if (!first) return null;
  const canonical = selectCanonicalMangaRow(rows) ?? first;
  const downloadedCount = rows.filter((row) => row.downloadStatus === 'done').length;
  const failedCount = rows.filter((row) => row.downloadStatus === 'failed').length;
  const localChapterCount = rows.filter((row) => row.origin === 'local').length;
  const metadataInfo = seriesMetadataInfo(canonical.metadata);
  return {
    series: {
      localSeriesId: first.localSeriesId,
      provider: canonical.provider as MangaLibraryProvider,
      providerName: canonical.providerName,
      seriesId: canonical.seriesId,
      title: canonical.seriesTitle || canonical.seriesId,
      seriesUrl: canonical.seriesUrl,
      ...(canonical.seriesCoverUrl ? { coverUrl: canonical.seriesCoverUrl } : {}),
      ...(canonical.localCoverPath ? { localCoverPath: canonical.localCoverPath } : {}),
      description: canonical.description,
      tags: parseStringArray(canonical.tags),
      authors: metadataInfo.authors,
      status: metadataInfo.status,
      publisher: metadataInfo.publisher,
      sources,
      chapterCount: rows.length,
      localChapterCount,
      downloadedCount,
      failedCount,
      lastError: rows.find((row) => row.downloadStatus === 'failed')?.downloadError ?? '',
      updatedAt: Math.max(...rows.map((row) => row.updatedAt.getTime())),
    },
    chapters: rows.map(rowToChapter),
  };
}

export function listMangaLibrary(options: {
  keyword?: string;
  page: number;
  pageSize: number;
}): MangaLibraryListResult {
  const { rows, total } = listMangaLibrarySeries({
    ...(options.keyword ? { keyword: options.keyword } : {}),
    page: options.page,
    pageSize: options.pageSize,
  });
  const sourceRows = listMangaSeriesSources(rows.map((row) => row.localSeriesId));
  const groupedSources = new Map<string, MangaLibrarySource[]>();
  for (const sourceRow of sourceRows) {
    const list = groupedSources.get(sourceRow.localSeriesId) ?? [];
    list.push({
      provider: sourceRow.provider as MangaLibraryProvider,
      providerName: sourceRow.providerName,
      seriesId: sourceRow.seriesId,
      title: sourceRow.title,
    });
    groupedSources.set(sourceRow.localSeriesId, list);
  }
  return {
    items: rows.map((row) => summaryRowToSeries(row, groupedSources.get(row.localSeriesId) ?? [])),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export function getMangaLibrarySeries(localSeriesId: string): MangaLibrarySeriesDetail | null {
  const associations = listMangaAssociations(localSeriesId);
  const sources: MangaLibrarySource[] = associations.map((association) => ({
    provider: association.provider as MangaLibraryProvider,
    providerName: association.providerName,
    seriesId: association.providerSeriesId,
    title: association.title || association.providerSeriesId,
  }));
  return rowsToSeriesDetail(listMangaRowsByLocalSeries(localSeriesId), sources);
}

export async function getMangaLibraryCover(
  localSeriesId: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  const canonical = selectCanonicalMangaRow(rows) ?? rows[0];
  const coverPath =
    canonical?.localCoverPath ??
    rows.find((row) => row.localCoverPath)?.localCoverPath ??
    (rows.find((row) => row.localPath)
      ? buildMangaCoverPath(path.posix.dirname(rows.find((row) => row.localPath)!.localPath!))
      : null);
  if (!coverPath) return null;
  return readMangaLocalImage(coverPath);
}

export type StartMangaDownloadResult =
  | {
      ok: true;
      batchId: string;
      taskId: string;
      localSeriesId: string;
      seriesTitle: string;
      chapterCount: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export type PreparedMangaSourceDownload = {
  localSeriesId: string;
  seriesTitle: string;
  chapterCount: number;
  merged: boolean;
};

export class MangaDownloadPreparationError extends Error {
  readonly messageKey: MessageKey;

  constructor(messageKey: MessageKey) {
    super(messageKey);
    this.name = 'MangaDownloadPreparationError';
    this.messageKey = messageKey;
  }
}

function existingSeriesDirectory(rows: MangaRow[]): string | undefined {
  for (const row of rows) {
    if (row.localPath) {
      const normalized = row.localPath.replaceAll('\\', '/');
      if (row.chapterId === '.') return normalized;
      return path.posix.dirname(normalized);
    }
    if (row.localCoverPath) return path.posix.dirname(row.localCoverPath.replaceAll('\\', '/'));
  }
  return undefined;
}

export type DeleteMangaLibraryResult =
  | { ok: true; deletedChapters: number }
  | {
      ok: false;
      status: 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

type MangaLocalPathRow = {
  localPath: string | null;
  localCoverPath: string | null;
};

function normalizeLocalPath(value: string): string {
  return value.trim().replaceAll('\\', '/');
}

function localDirectoryOf(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = normalizeLocalPath(value);
  if (!normalized) return undefined;
  const directory = path.posix.dirname(normalized);
  return directory && directory !== '.' ? directory : undefined;
}

function rowFilePaths(row: MangaRow): string[] {
  const files: string[] = [];
  if (row.localPath) files.push(normalizeLocalPath(row.localPath));
  if (row.localCoverPath) files.push(normalizeLocalPath(row.localCoverPath));
  return files;
}

function collectRowDirectories(rows: MangaRow[]): Set<string> {
  const directories = new Set<string>();
  for (const row of rows) {
    for (const file of rowFilePaths(row)) {
      const directory = localDirectoryOf(file);
      if (directory) directories.add(directory);
    }
  }
  return directories;
}

function collectLocalFileSet(rows: MangaLocalPathRow[]): Set<string> {
  const files = new Set<string>();
  for (const row of rows) {
    if (row.localPath) files.add(normalizeLocalPath(row.localPath));
    if (row.localCoverPath) files.add(normalizeLocalPath(row.localCoverPath));
  }
  return files;
}

function isPathInDirectory(value: string | null | undefined, directory: string): boolean {
  if (!value) return false;
  const normalized = normalizeLocalPath(value);
  return normalized === directory || normalized.startsWith(`${directory}/`);
}

function isDirectoryUsedByRows(directory: string, rows: MangaLocalPathRow[]): boolean {
  return rows.some(
    (row) =>
      isPathInDirectory(row.localPath, directory) ||
      isPathInDirectory(row.localCoverPath, directory),
  );
}

async function removeMangaLocalData(
  directories: Set<string>,
  removedRows: MangaRow[],
  remainingRows: MangaLocalPathRow[],
): Promise<void> {
  const remainingFiles = collectLocalFileSet(remainingRows);
  const removedFiles = new Set<string>();
  for (const row of removedRows) {
    for (const file of rowFilePaths(row)) removedFiles.add(file);
  }
  for (const directory of directories) {
    if (!isDirectoryUsedByRows(directory, remainingRows)) {
      await removeMangaLocalDirectory(directory);
      continue;
    }
    const sharedArtifacts = new Set([
      buildMangaCoverPath(directory),
      buildMangaSeriesJsonPath(directory),
    ]);
    for (const file of removedFiles) {
      if (!isPathInDirectory(file, directory)) continue;
      if (sharedArtifacts.has(file) || remainingFiles.has(file)) continue;
      await removeMangaLocalFile(file);
    }
  }
}

export async function deleteMangaLibrarySeries(
  localSeriesId: string,
): Promise<DeleteMangaLibraryResult> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(localSeriesId))) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }
  const hasLocalOrigin = rows.some((row) => row.origin === 'local' || row.provider === 'local');
  const directories = collectRowDirectories(rows);
  deleteMangaAssociationsByLocalSeries(localSeriesId);
  deleteMangaSeriesRows(localSeriesId);
  // 本地目录中的原始文件只从索引移除，不删除磁盘内容。
  if (!hasLocalOrigin) {
    await removeMangaLocalData(directories, rows, listMangaLocalPathRows());
  }
  return { ok: true, deletedChapters: rows.length };
}

export async function deleteMangaLibraryChapter(
  chapterId: number,
): Promise<DeleteMangaLibraryResult> {
  const row = getMangaRowById(chapterId);
  if (!row) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibraryChapterNotFound',
    };
  }
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(row.localSeriesId))) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }
  const directories = collectRowDirectories([row]);
  deleteMangaRowById(chapterId);
  if (row.origin !== 'local' && row.provider !== 'local') {
    await removeMangaLocalData(directories, [row], listMangaLocalPathRows());
  }
  await normalizeMangaLibraryChapterOrder(row.localSeriesId);
  return { ok: true, deletedChapters: 1 };
}

export async function prepareMangaSourceDownload(input: {
  provider: MangaProviderKey;
  seriesId: string;
  quality: string;
  targetLocalSeriesId?: string;
}): Promise<PreparedMangaSourceDownload> {
  const { provider, seriesId, quality } = input;
  const sourceRowsBefore = listMangaRowsBySource(provider, seriesId);
  const sourceAssociation = getMangaAssociationBySource(provider, seriesId);
  const sourceLocalSeriesId =
    sourceAssociation?.localSeriesId ?? sourceRowsBefore[0]?.localSeriesId;
  let targetLocalSeriesId: string;
  let targetRows: MangaRow[];
  let movingSource = false;
  if (input.targetLocalSeriesId) {
    targetLocalSeriesId = input.targetLocalSeriesId;
    targetRows = listMangaRowsByLocalSeries(targetLocalSeriesId);
    if (!targetRows.length) {
      throw new MangaDownloadPreparationError('mangaLibrarySeriesNotFound');
    }
    movingSource = Boolean(sourceLocalSeriesId && sourceLocalSeriesId !== targetLocalSeriesId);
  } else if (sourceLocalSeriesId) {
    targetLocalSeriesId = sourceLocalSeriesId;
    targetRows = listMangaRowsByLocalSeries(targetLocalSeriesId);
  } else {
    targetLocalSeriesId = buildMangaLocalSeriesId(provider, seriesId);
    targetRows = [];
  }

  const series = await getMangaProviderSeriesRaw(provider, seriesId);
  const chapters = await getMangaProviderChapters(provider, seriesId);
  if (!chapters.length) {
    throw new MangaDownloadPreparationError('mangaChaptersEmpty');
  }
  const localOriginRows = targetRows.filter(
    (row) => row.origin === 'local' || row.provider === 'local',
  );
  const localMatchKeys = buildChapterMatchKeys(
    localOriginRows.flatMap((row) => [
      row.chapterTitle,
      row.localPath ? path.posix.basename(row.localPath.replaceAll('\\', '/')) : '',
    ]),
  );
  const remainingChapters = localMatchKeys.size
    ? chapters.filter((chapter) => !matchesChapterKeys(localMatchKeys, [chapter.title]))
    : chapters;

  const canonicalTarget = selectCanonicalMangaRow(targetRows);
  const seriesTitle = canonicalTarget?.seriesTitle || canonicalTarget?.seriesId || series.title;
  const description = canonicalTarget?.description ?? series.description ?? '';
  const tags = canonicalTarget ? parseStringArray(canonicalTarget.tags) : series.tags;
  const metadata = canonicalTarget
    ? parseMetadata(canonicalTarget.metadata)
    : {
        author: series.author,
        authors: series.authors,
        artists: series.artists,
        aliases: series.aliases,
        status: series.status,
        publishedAt: series.publishedAt,
        pageCount: series.pageCount,
      };
  const seriesUrl = canonicalTarget?.seriesUrl ?? series.pageUrl ?? '';
  const seriesCoverUrl = canonicalTarget?.seriesCoverUrl ?? series.coverUrl;
  const seriesDirectory =
    existingSeriesDirectory(targetRows) ??
    existingSeriesDirectory(sourceRowsBefore) ??
    buildMangaSeriesDirectory({
      date: new Date(),
      title: seriesTitle,
      seriesId: canonicalTarget?.seriesId ?? seriesId,
    });
  const coverPath =
    targetRows.find((row) => row.localCoverPath)?.localCoverPath ??
    sourceRowsBefore.find((row) => row.localCoverPath)?.localCoverPath ??
    buildMangaCoverPath(seriesDirectory);

  if (movingSource) {
    const oldDirectories = collectRowDirectories(sourceRowsBefore);
    let maxIndex = targetRows.reduce((max, row) => Math.max(max, row.chapterIndex), 0);
    const orderedSourceRows = [...sourceRowsBefore].sort(
      (a, b) => a.chapterIndex - b.chapterIndex || a.id - b.id,
    );
    for (const row of orderedSourceRows) {
      const nextIndex = maxIndex + 1;
      maxIndex = nextIndex;
      const nextLocalPath = buildMangaChapterPath(
        seriesDirectory,
        nextIndex,
        row.chapterTitle || `第${nextIndex}话`,
      );
      let finalLocalPath = nextLocalPath;
      if (row.localPath && row.localPath !== nextLocalPath && mangaLocalFileExists(row.localPath)) {
        const moved = await moveMangaLocalFile(row.localPath, nextLocalPath);
        if (!moved) finalLocalPath = row.localPath;
      }
      updateMangaChapterState(row.id, {
        localSeriesId: targetLocalSeriesId,
        chapterIndex: nextIndex,
        localPath: finalLocalPath,
        localCoverPath: coverPath,
      });
    }
    await removeMangaLocalData(oldDirectories, [], listMangaLocalPathRows());
  }

  const existingRows = listMangaRowsByLocalSeriesSource(targetLocalSeriesId, provider, seriesId);
  const existingByChapterId = new Map(existingRows.map((row) => [row.chapterId, row]));
  const targetRowsAfterMove = listMangaRowsByLocalSeries(targetLocalSeriesId);
  let placeholderIndex = targetRowsAfterMove.reduce(
    (max, row) => Math.max(max, row.chapterIndex),
    0,
  );
  const sortedChapters = [...remainingChapters].sort(
    (a, b) => a.index - b.index || a.id.localeCompare(b.id),
  );
  const newChapterIds = new Set<string>();
  const rowsInput = sortedChapters.map((chapter) => {
    const existing = existingByChapterId.get(chapter.id);
    let chapterIndex: number;
    if (existing) {
      chapterIndex = existing.chapterIndex;
    } else {
      placeholderIndex += 1;
      chapterIndex = placeholderIndex;
      newChapterIds.add(chapter.id);
    }
    return {
      localSeriesId: targetLocalSeriesId,
      provider,
      providerName: getMangaProviderName(provider),
      seriesId,
      seriesTitle,
      seriesUrl,
      ...(seriesCoverUrl ? { seriesCoverUrl } : {}),
      description,
      tags,
      metadata,
      chapterId: chapter.id,
      chapterTitle: existing?.chapterTitle || chapter.title,
      chapterIndex,
      ...(chapter.pageCount !== undefined ? { pageCount: chapter.pageCount } : {}),
      quality,
      localPath:
        existing?.localPath ?? buildMangaChapterPath(seriesDirectory, chapterIndex, chapter.title),
      localCoverPath: existing?.localCoverPath ?? coverPath,
    };
  });

  upsertMangaSeriesChapters(rowsInput);
  updateMangaSeriesMetadata(targetLocalSeriesId, {
    seriesTitle,
    seriesUrl,
    ...(seriesCoverUrl !== undefined ? { seriesCoverUrl } : {}),
    description,
    tags,
    metadata,
  });
  upsertMangaAssociation({
    localSeriesId: targetLocalSeriesId,
    provider,
    providerName: getMangaProviderName(provider),
    providerSeriesId: seriesId,
    title: series.title || seriesTitle,
  });

  if (newChapterIds.size) {
    const allRows = listMangaRowsByLocalSeries(targetLocalSeriesId);
    const sourceRowsAfter = listMangaRowsByLocalSeriesSource(
      targetLocalSeriesId,
      provider,
      seriesId,
    );
    const newRowByChapterId = new Map(
      sourceRowsAfter
        .filter((row) => newChapterIds.has(row.chapterId))
        .map((row) => [row.chapterId, row.id]),
    );
    const newRowIds = new Set(newRowByChapterId.values());
    const order = allRows.map((row) => row.id).filter((id) => !newRowIds.has(id));
    const providerRankByChapterId = new Map(
      sortedChapters.map((chapter, index) => [chapter.id, index]),
    );
    const rankByRowId = new Map<number, number>();
    for (const row of sourceRowsAfter) {
      if (newRowIds.has(row.id)) continue;
      const rank = providerRankByChapterId.get(row.chapterId);
      if (rank !== undefined) rankByRowId.set(row.id, rank);
    }
    for (const chapter of sortedChapters) {
      if (!newChapterIds.has(chapter.id)) continue;
      const rowId = newRowByChapterId.get(chapter.id);
      if (rowId === undefined) continue;
      const rank = providerRankByChapterId.get(chapter.id)!;
      let insertAt = -1;
      for (let index = 0; index < order.length; index += 1) {
        const existingRank = rankByRowId.get(order[index]!);
        if (existingRank !== undefined && existingRank > rank) {
          insertAt = index;
          break;
        }
      }
      if (insertAt < 0) {
        let lastSourceIndex = -1;
        for (let index = 0; index < order.length; index += 1) {
          if (rankByRowId.has(order[index]!)) lastSourceIndex = index;
        }
        insertAt = lastSourceIndex >= 0 ? lastSourceIndex + 1 : order.length;
      }
      order.splice(insertAt, 0, rowId);
      rankByRowId.set(rowId, rank);
    }
    updateMangaChapterOrder(targetLocalSeriesId, order);
  }
  await normalizeMangaLibraryChapterOrder(targetLocalSeriesId);
  const rows = listMangaRowsByLocalSeries(targetLocalSeriesId);
  return {
    localSeriesId: targetLocalSeriesId,
    seriesTitle,
    chapterCount: rows.length,
    merged: movingSource,
  };
}

export function createMangaDownloadTask(input: {
  localSeriesId: string;
  seriesTitle: string;
  quality: string;
}): { batchId: string; taskId: string } {
  const scope = mangaSeriesTaskScope(input.localSeriesId);
  const batch = createTaskBatch({
    scope,
    tasks: [
      {
        type: TASK_TYPE.mangaDownloadSeries,
        title: `下载漫画：${input.seriesTitle}`,
        scope,
        extra: {
          localSeriesId: input.localSeriesId,
          quality: input.quality,
          title: input.seriesTitle,
        },
      },
    ],
  });
  return { batchId: batch.batchId, taskId: batch.tasks[0]?.id ?? '' };
}

export async function startMangaDownload(input: {
  provider: string;
  seriesId: string;
  quality?: string;
  targetLocalSeriesId?: string;
}): Promise<StartMangaDownloadResult> {
  const providerValue = input.provider.trim().toLowerCase();
  if (!isMangaProviderKey(providerValue)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotFound',
    };
  }
  const provider = providerValue;
  const seriesId = input.seriesId.trim();
  if (!seriesId || seriesId.length > 500) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const targetLocalSeriesId = input.targetLocalSeriesId?.trim() || undefined;
  if (targetLocalSeriesId && targetLocalSeriesId.length > 500) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const quality =
    input.quality?.trim() || getMangaDownloadQualities(provider)[0]?.value || 'original';
  if (!isSupportedMangaQuality(provider, quality)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaDownloadInvalidQuality',
    };
  }
  if (!isProviderReady(provider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }

  const sourceRows = listMangaRowsBySource(provider, seriesId);
  const sourceAssociation = getMangaAssociationBySource(provider, seriesId);
  const sourceLocalSeriesId = sourceAssociation?.localSeriesId ?? sourceRows[0]?.localSeriesId;
  let resolvedLocalSeriesId: string;
  if (targetLocalSeriesId) {
    if (!listMangaRowsByLocalSeries(targetLocalSeriesId).length) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'mangaLibrarySeriesNotFound',
      };
    }
    resolvedLocalSeriesId = targetLocalSeriesId;
  } else if (sourceLocalSeriesId) {
    resolvedLocalSeriesId = sourceLocalSeriesId;
  } else {
    resolvedLocalSeriesId = buildMangaLocalSeriesId(provider, seriesId);
  }
  if (
    hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(resolvedLocalSeriesId)) ||
    (sourceLocalSeriesId &&
      sourceLocalSeriesId !== resolvedLocalSeriesId &&
      hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(sourceLocalSeriesId)))
  ) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }

  try {
    const prepared = await prepareMangaSourceDownload({
      provider,
      seriesId,
      quality,
      ...(targetLocalSeriesId ? { targetLocalSeriesId } : {}),
    });
    const task = createMangaDownloadTask({
      localSeriesId: prepared.localSeriesId,
      seriesTitle: prepared.seriesTitle,
      quality,
    });
    return {
      ok: true,
      batchId: task.batchId,
      taskId: task.taskId,
      localSeriesId: prepared.localSeriesId,
      seriesTitle: prepared.seriesTitle,
      chapterCount: prepared.chapterCount,
    };
  } catch (error) {
    if (error instanceof MangaDownloadPreparationError) {
      return {
        ok: false,
        status: error.messageKey === 'mangaLibrarySeriesNotFound' ? 404 : 400,
        code:
          error.messageKey === 'mangaLibrarySeriesNotFound'
            ? ErrorCode.ResourceNotFound
            : ErrorCode.ValidationFailed,
        message: error.messageKey,
      };
    }
    throw error;
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function composeSeriesJson(
  first: MangaRow,
  overrides?: { title?: string; description?: string; tags?: string[] },
): string {
  const metadata = parseMetadata(first.metadata);
  const statusValue = typeof metadata.status === 'string' ? metadata.status : '';
  const status =
    statusValue === 'completed' ? 'Ended' : statusValue === 'ongoing' ? 'Continuing' : undefined;
  const title = overrides?.title ?? (first.seriesTitle || first.seriesId);
  const description = overrides?.description ?? first.description;
  const tags = overrides?.tags ?? parseStringArray(first.tags);
  const authors = Array.isArray(metadata.authors)
    ? metadata.authors.filter((value): value is string => typeof value === 'string')
    : typeof metadata.author === 'string' && metadata.author.trim()
      ? [metadata.author.trim()]
      : [];
  const publisher =
    typeof metadata.publisher === 'string' && metadata.publisher.trim()
      ? metadata.publisher.trim()
      : first.provider !== 'local' && first.providerName
        ? first.providerName
        : undefined;
  return JSON.stringify(
    {
      version: '1.0.0',
      metadata: {
        type: 'comicSeries',
        name: title,
        description_text: description,
        description_formatted: description,
        ...(publisher ? { publisher } : {}),
        ...(authors.length ? { authors } : {}),
        tags,
        ...(status ? { status } : {}),
      },
    },
    null,
    2,
  );
}

export function composeComicInfo(row: MangaRow, pageCount: number): string {
  const metadata = parseMetadata(row.metadata);
  const authors = Array.isArray(metadata.authors)
    ? metadata.authors.filter((value): value is string => typeof value === 'string')
    : [];
  const fallbackAuthor = typeof metadata.author === 'string' ? metadata.author : '';
  const writer = authors.length ? authors.join(', ') : fallbackAuthor;
  const publisher = typeof metadata.publisher === 'string' ? metadata.publisher.trim() : '';
  const tags = parseStringArray(row.tags);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo>',
    `  <Series>${escapeXml(row.seriesTitle || row.seriesId)}</Series>`,
    `  <Title>${escapeXml(row.chapterTitle || `第${row.chapterIndex}话`)}</Title>`,
    `  <Number>${row.chapterIndex}</Number>`,
    writer ? `  <Writer>${escapeXml(writer)}</Writer>` : '',
    row.description ? `  <Summary>${escapeXml(row.description)}</Summary>` : '',
    publisher ? `  <Publisher>${escapeXml(publisher)}</Publisher>` : '',
    tags.length ? `  <Genre>${escapeXml(tags.join(', '))}</Genre>` : '',
    tags.length ? `  <Tags>${escapeXml(tags.join(', '))}</Tags>` : '',
    `  <PageCount>${pageCount}</PageCount>`,
    '  <Manga>YesAndRightToLeft</Manga>',
    '  <LanguageISO>zh</LanguageISO>',
    '</ComicInfo>',
  ]
    .filter(Boolean)
    .join('\n');
}

function extensionFromContentType(contentType: string): string {
  const mime = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return MIME_EXTENSIONS[mime] ?? 'jpg';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type MangaDownloadProgress = {
  current: number;
  total: number;
  message: string;
};

export type MangaDownloadResult = {
  totalChapters: number;
  downloadedChapters: number;
  skippedChapters: number;
  failedChapters: number;
};

export async function downloadMangaSeries(
  input: {
    localSeriesId: string;
    quality?: string;
  },
  onProgress?: (progress: MangaDownloadProgress) => void,
): Promise<MangaDownloadResult> {
  const rows = listMangaRowsByLocalSeries(input.localSeriesId);
  const first = rows[0];
  if (!first) throw new Error('本地漫画记录不存在');
  const canonical = selectCanonicalMangaRow(rows) ?? first;
  const seriesTitle = canonical.seriesTitle || canonical.seriesId;
  const seriesDirectory =
    existingSeriesDirectory(rows) ??
    buildMangaSeriesDirectory({
      date: new Date(),
      title: seriesTitle,
      seriesId: canonical.seriesId,
    });
  const coverPath =
    canonical.localCoverPath ??
    rows.find((row) => row.localCoverPath)?.localCoverPath ??
    buildMangaCoverPath(seriesDirectory);

  await writeMangaLocalFile(
    buildMangaSeriesJsonPath(seriesDirectory),
    Buffer.from(composeSeriesJson(canonical), 'utf8'),
  );

  if (canonical.seriesCoverUrl && isMangaProviderKey(canonical.provider)) {
    try {
      const cover = await fetchMangaProviderProxyImage(
        canonical.provider,
        canonical.seriesCoverUrl,
      );
      const jpeg = await sharp(Buffer.from(cover.data))
        .rotate()
        .resize({ width: 1200, height: 1800, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();
      await writeMangaLocalFile(coverPath, jpeg);
      for (const row of rows) {
        if (row.localCoverPath !== coverPath) {
          updateMangaChapterState(row.id, { localCoverPath: coverPath });
        }
      }
    } catch (error) {
      rootLogger.warn(
        { err: error, localSeriesId: input.localSeriesId },
        'manga cover download failed',
      );
    }
  }

  const total = rows.length;
  let downloadedChapters = 0;
  let skippedChapters = 0;
  let failedChapters = 0;
  onProgress?.({ current: 0, total, message: `${seriesTitle} 准备中` });

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const chapterLabel = row.chapterTitle || `第${row.chapterIndex}话`;
    if (row.downloadStatus === 'done' && row.localPath && mangaLocalEntryExists(row.localPath)) {
      skippedChapters += 1;
      onProgress?.({
        current: index + 1,
        total,
        message: `${seriesTitle} · ${chapterLabel}（已存在）`,
      });
      continue;
    }

    updateMangaChapterState(row.id, { downloadStatus: 'downloading', downloadError: '' });
    try {
      if (!isMangaProviderKey(row.provider)) {
        throw new Error('漫画来源无效');
      }
      const fallbackQuality =
        input.quality && isSupportedMangaQuality(row.provider, input.quality)
          ? input.quality
          : (getMangaDownloadQualities(row.provider)[0]?.value ?? 'original');
      const rowQuality = isSupportedMangaQuality(row.provider, row.quality)
        ? row.quality
        : fallbackQuality;
      const pages = await getMangaProviderPagesRaw(row.provider, row.chapterId, {
        quality: rowQuality,
      });
      if (!pages.length) throw new Error('章节没有图片');
      updateMangaChapterState(row.id, { pageCount: pages.length });

      const entries: CbzEntry[] = [];
      for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
        const page = pages[pageIndex]!;
        onProgress?.({
          current: index,
          total,
          message: `${chapterLabel}（${pageIndex + 1}/${pages.length}）`,
        });
        const image = await fetchMangaProviderPageImage(row.provider, page, {
          quality: rowQuality,
        });
        if (!image.contentType.toLowerCase().startsWith('image/')) {
          throw new Error(`第 ${pageIndex + 1} 页不是图片`);
        }
        entries.push({
          name: `${String(page.index || pageIndex + 1).padStart(4, '0')}.${extensionFromContentType(image.contentType)}`,
          data: image.data,
        });
      }
      entries.push({
        name: 'ComicInfo.xml',
        data: Buffer.from(composeComicInfo(row, pages.length), 'utf8'),
      });

      const cbz = createCbz(entries);
      const localPath =
        row.localPath ?? buildMangaChapterPath(seriesDirectory, row.chapterIndex, row.chapterTitle);
      const bytes = Buffer.from(cbz);
      await writeMangaLocalFile(localPath, bytes);
      updateMangaChapterState(row.id, {
        downloadStatus: 'done',
        downloadError: '',
        localPath,
        localCoverPath: coverPath,
        pageCount: pages.length,
        fileSize: bytes.length,
        fileMtime: Date.now(),
        sha256: createHash('sha256').update(cbz).digest('hex'),
        downloadedAt: new Date(),
      });
      downloadedChapters += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      updateMangaChapterState(row.id, {
        downloadStatus: 'failed',
        downloadError: message.slice(0, 500),
      });
      failedChapters += 1;
      rootLogger.warn(
        {
          err: error,
          localSeriesId: input.localSeriesId,
          provider: row.provider,
          chapterId: row.chapterId,
        },
        'manga chapter download failed',
      );
    }
    onProgress?.({
      current: index + 1,
      total,
      message: `${seriesTitle} · ${chapterLabel}`,
    });
    await sleep(30);
  }

  return {
    totalChapters: total,
    downloadedChapters,
    skippedChapters,
    failedChapters,
  };
}
