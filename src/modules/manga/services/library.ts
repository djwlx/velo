import { createHash } from 'node:crypto';
import path from 'node:path';

import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createTaskBatch, hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  addMangaSeriesDownloadedChapters,
  deleteMangaRowsByLocalSeries,
  deleteMangaSeriesByLocalSeriesId,
  getMangaRowByProviderChapter,
  getMangaSeriesByLink,
  getMangaSeriesByLocalSeriesId,
  insertMangaSeries,
  listMangaLocalPathRows,
  listMangaRowsByLocalSeries,
  parseMangaDownloadedChapters,
  resolveMangaLibraryLocalSeriesId as resolveLocalSeriesIdFromRepository,
  updateMangaChapterState,
  updateMangaSeriesLink,
  updateMangaSeriesLocalCoverPath,
  updateMangaSeriesOrganized,
  upsertRemoteMangaChapters,
} from '../repositories/library.js';
import type { MangaRow, MangaSeriesRow } from '../schema.js';
import type { MangaLibrarySeries, MangaProviderKey } from '../types.js';
import { createCbz } from '../utils/cbz.js';
import type { CbzEntry } from '../utils/cbz.js';
import { composeComicInfo, composeSeriesJson } from '../utils/compose.js';
import type { MangaComposedMetadata } from '../utils/compose.js';
import { buildMangaLocalSeriesId } from '../utils/series.js';
import {
  buildMangaChapterPath,
  buildMangaCoverPath,
  buildMangaSeriesDirectory,
  buildMangaSeriesJsonPath,
  mangaLocalEntryExists,
  mangaLocalFileExists,
  removeMangaLocalDirectory,
  removeMangaLocalFile,
  writeMangaLocalFile,
} from '../utils/storage.js';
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

export function seriesRowToSummary(row: MangaSeriesRow): MangaLibrarySeries {
  const metadataInfo = seriesMetadataInfo(row.metadata);
  const provider = isMangaProviderKey(row.linkProvider ?? '')
    ? (row.linkProvider as MangaProviderKey)
    : 'local';
  return {
    localSeriesId: row.localSeriesId,
    provider,
    providerName: row.linkProviderName || provider,
    seriesId: row.linkSeriesId ?? row.localSeriesId,
    title: row.seriesTitle || row.linkSeriesTitle || row.localSeriesId,
    seriesUrl: row.linkSeriesUrl,
    ...(row.linkSeriesCoverUrl ? { coverUrl: row.linkSeriesCoverUrl } : {}),
    ...(row.localCoverPath ? { localCoverPath: row.localCoverPath } : {}),
    description: row.description,
    tags: parseStringArray(row.tags),
    authors: metadataInfo.authors,
    status: metadataInfo.status,
    publisher: metadataInfo.publisher,
    sources:
      row.linkProvider && row.linkSeriesId
        ? [
            {
              provider,
              providerName: row.linkProviderName || provider,
              seriesId: row.linkSeriesId,
              title: row.linkSeriesTitle || row.linkSeriesId,
            },
          ]
        : [],
    chapterCount: 0,
    localChapterCount: 0,
    downloadedCount: 0,
    failedCount: 0,
    lastError: '',
    metadataMissing: row.metadataMissing,
    organized: row.organized,
    downloadedChapters: parseMangaDownloadedChapters(row.downloadedChapters),
    updatePending: row.updatePending,
    updatedAt: row.updatedAt.getTime(),
  };
}

export function providerSeriesMetadata(series: {
  author?: string;
  authors?: string[];
  artists?: string[];
  aliases?: string[];
  status?: string;
  publishedAt?: string;
  pageCount?: number;
}): Record<string, unknown> {
  const authors = series.authors?.length ? series.authors : series.author ? [series.author] : [];
  return {
    ...(authors.length ? { authors, author: authors[0] } : {}),
    ...(series.artists?.length ? { artists: series.artists } : {}),
    ...(series.aliases?.length ? { aliases: series.aliases } : {}),
    ...(series.status ? { status: series.status } : {}),
    ...(series.publishedAt ? { publishedAt: series.publishedAt } : {}),
    ...(series.pageCount !== undefined ? { pageCount: series.pageCount } : {}),
  };
}

function seriesComposedMetadata(series: MangaSeriesRow): MangaComposedMetadata {
  const info = seriesMetadataInfo(series.metadata);
  return {
    title: series.seriesTitle || series.linkSeriesTitle || series.localSeriesId,
    description: series.description,
    tags: parseStringArray(series.tags),
    authors: info.authors,
    status: info.status,
    publisher:
      info.publisher ||
      (series.linkProvider && series.linkProviderName ? series.linkProviderName : ''),
  };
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

export async function prepareMangaSourceDownload(input: {
  provider: MangaProviderKey;
  seriesId: string;
  quality: string;
  targetLocalSeriesId?: string;
  chapterIds?: readonly string[];
}): Promise<PreparedMangaSourceDownload> {
  const { provider, seriesId, quality } = input;
  const [sourceSeries, remoteChapters] = await Promise.all([
    getMangaProviderSeriesRaw(provider, seriesId),
    getMangaProviderChapters(provider, seriesId),
  ]);
  if (!remoteChapters.length) {
    throw new MangaDownloadPreparationError('mangaChaptersEmpty');
  }

  let targetLocalSeriesId = input.targetLocalSeriesId?.trim() || undefined;
  let series = targetLocalSeriesId ? getMangaSeriesByLocalSeriesId(targetLocalSeriesId) : undefined;
  if (targetLocalSeriesId && !series) {
    throw new MangaDownloadPreparationError('mangaLibrarySeriesNotFound');
  }
  const linkedSeries = getMangaSeriesByLink(provider, seriesId);
  if (!targetLocalSeriesId) {
    if (linkedSeries) {
      targetLocalSeriesId = linkedSeries.localSeriesId;
      series = linkedSeries;
    } else {
      targetLocalSeriesId = buildMangaLocalSeriesId(provider, seriesId);
      series = getMangaSeriesByLocalSeriesId(targetLocalSeriesId);
    }
  } else if (linkedSeries && linkedSeries.localSeriesId !== targetLocalSeriesId) {
    throw new MangaDownloadPreparationError('mangaAssociationConflict');
  }
  if (
    series?.linkProvider &&
    series.linkSeriesId &&
    (series.linkProvider !== provider || series.linkSeriesId !== seriesId)
  ) {
    throw new MangaDownloadPreparationError('mangaSeriesAlreadyLinked');
  }

  const providerName = getMangaProviderName(provider);
  const seriesTitle = series?.seriesTitle || sourceSeries.title || seriesId;
  if (!series) {
    series = insertMangaSeries({
      localSeriesId: targetLocalSeriesId!,
      seriesTitle,
      description: sourceSeries.description ?? '',
      tags: sourceSeries.tags ?? [],
      metadata: providerSeriesMetadata(sourceSeries),
      metadataMissing: false,
      organized: false,
    });
  }
  updateMangaSeriesLink(series.localSeriesId, {
    provider,
    providerName,
    seriesId,
    title: sourceSeries.title || seriesTitle,
    url: sourceSeries.pageUrl ?? '',
    coverUrl: sourceSeries.coverUrl ?? null,
  });
  series = getMangaSeriesByLocalSeriesId(series.localSeriesId)!;

  const targetRows = listMangaRowsByLocalSeries(series.localSeriesId).filter(
    (row) => row.origin !== 'local' && row.provider !== 'local',
  );
  const downloadedIds = new Set(
    parseMangaDownloadedChapters(series.downloadedChapters).map((chapter) => chapter.id),
  );
  const requestedIds = input.chapterIds ? new Set(input.chapterIds) : undefined;
  const candidates = remoteChapters
    .filter((chapter) => !downloadedIds.has(chapter.id))
    .filter((chapter) => !requestedIds || requestedIds.has(chapter.id))
    .sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
  if (!candidates.length) {
    throw new MangaDownloadPreparationError('mangaChaptersEmpty');
  }

  const seriesDirectory =
    existingSeriesDirectory(targetRows) ??
    buildMangaSeriesDirectory({
      date: new Date(),
      title: seriesTitle,
      seriesId: series.linkSeriesId ?? seriesId,
    });
  const coverPath =
    series.localCoverPath ??
    targetRows.find((row) => row.localCoverPath)?.localCoverPath ??
    buildMangaCoverPath(seriesDirectory);
  if (!series.localCoverPath) {
    updateMangaSeriesLocalCoverPath(series.localSeriesId, coverPath);
  }

  let maxIndex = targetRows.reduce((max, row) => Math.max(max, row.chapterIndex), 0);
  const rowsInput = candidates.map((chapter) => {
    const existing = getMangaRowByProviderChapter(provider, seriesId, chapter.id);
    let chapterIndex: number;
    if (existing) {
      chapterIndex = existing.chapterIndex;
    } else {
      maxIndex += 1;
      chapterIndex = maxIndex;
    }
    return {
      localSeriesId: series.localSeriesId,
      provider,
      providerName,
      seriesId,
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
  upsertRemoteMangaChapters(rowsInput);
  const rows = listMangaRowsByLocalSeries(series.localSeriesId).filter(
    (row) => row.origin !== 'local' && row.provider !== 'local',
  );
  return {
    localSeriesId: series.localSeriesId,
    seriesTitle,
    chapterCount: rows.length,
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
  chapterIds?: readonly string[];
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

  const linkedSeries = getMangaSeriesByLink(provider, seriesId);
  let resolvedLocalSeriesId: string;
  if (targetLocalSeriesId) {
    if (!getMangaSeriesByLocalSeriesId(targetLocalSeriesId)) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'mangaLibrarySeriesNotFound',
      };
    }
    resolvedLocalSeriesId = targetLocalSeriesId;
  } else if (linkedSeries) {
    resolvedLocalSeriesId = linkedSeries.localSeriesId;
  } else {
    resolvedLocalSeriesId = buildMangaLocalSeriesId(provider, seriesId);
  }
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(resolvedLocalSeriesId))) {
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
      ...(input.chapterIds?.length ? { chapterIds: input.chapterIds } : {}),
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
      const notFound = error.messageKey === 'mangaLibrarySeriesNotFound';
      const conflict =
        error.messageKey === 'mangaSeriesAlreadyLinked' ||
        error.messageKey === 'mangaAssociationConflict';
      return {
        ok: false,
        status: notFound ? 404 : conflict ? 409 : 400,
        code: notFound
          ? ErrorCode.ResourceNotFound
          : conflict
            ? ErrorCode.ResourceConflict
            : ErrorCode.ValidationFailed,
        message: error.messageKey,
      };
    }
    throw error;
  }
}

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

function collectLocalFileSet(
  rows: Array<{ localPath: string | null; localCoverPath: string | null }>,
): Set<string> {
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

function isDirectoryUsedByRows(
  directory: string,
  rows: Array<{ localPath: string | null; localCoverPath: string | null }>,
): boolean {
  return rows.some(
    (row) =>
      isPathInDirectory(row.localPath, directory) ||
      isPathInDirectory(row.localCoverPath, directory),
  );
}

async function removeMangaLocalData(
  directories: Set<string>,
  removedRows: MangaRow[],
  remainingRows: Array<{ localPath: string | null; localCoverPath: string | null }>,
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

export async function deleteMangaFollowSeries(
  localSeriesId: string,
): Promise<
  | { ok: true; deletedChapters: number }
  | { ok: false; status: 404 | 409; code: ErrorCode; message: MessageKey }
> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  const series = getMangaSeriesByLocalSeriesId(localSeriesId);
  if (!rows.length && !series) {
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
  const managedRows = rows.filter((row) => row.origin !== 'local' && row.provider !== 'local');
  const directories = collectRowDirectories(managedRows);
  deleteMangaRowsByLocalSeries(localSeriesId);
  deleteMangaSeriesByLocalSeriesId(localSeriesId);
  await removeMangaLocalData(directories, managedRows, listMangaLocalPathRows());
  return { ok: true, deletedChapters: managedRows.length };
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
  const allRows = listMangaRowsByLocalSeries(input.localSeriesId);
  const rows = allRows.filter((row) => row.origin !== 'local' && row.provider !== 'local');
  const series = getMangaSeriesByLocalSeriesId(input.localSeriesId);
  if (!series || (!rows.length && !allRows.length)) throw new Error('追更漫画记录不存在');
  if (!rows.length) {
    return { totalChapters: 0, downloadedChapters: 0, skippedChapters: 0, failedChapters: 0 };
  }
  const seriesTitle = series.seriesTitle || series.linkSeriesTitle || series.localSeriesId;
  const seriesDirectory =
    existingSeriesDirectory(rows) ??
    buildMangaSeriesDirectory({
      date: new Date(),
      title: seriesTitle,
      seriesId: series.linkSeriesId ?? series.localSeriesId,
    });
  const coverPath =
    series.localCoverPath ??
    rows.find((row) => row.localCoverPath)?.localCoverPath ??
    buildMangaCoverPath(seriesDirectory);

  await writeMangaLocalFile(
    buildMangaSeriesJsonPath(seriesDirectory),
    Buffer.from(composeSeriesJson(seriesComposedMetadata(series)), 'utf8'),
  );

  if (
    !mangaLocalFileExists(coverPath) &&
    series.linkSeriesCoverUrl &&
    series.linkProvider &&
    isMangaProviderKey(series.linkProvider)
  ) {
    try {
      const cover = await fetchMangaProviderProxyImage(
        series.linkProvider,
        series.linkSeriesCoverUrl,
      );
      const jpeg = await sharp(Buffer.from(cover.data)).rotate().jpeg({ quality: 90 }).toBuffer();
      await writeMangaLocalFile(coverPath, jpeg);
      updateMangaSeriesLocalCoverPath(series.localSeriesId, coverPath);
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
  if (mangaLocalFileExists(coverPath)) {
    updateMangaSeriesOrganized(series.localSeriesId, true);
  }

  const total = rows.length;
  let downloadedChapters = 0;
  let skippedChapters = 0;
  let failedChapters = 0;
  onProgress?.({ current: 0, total, message: `${seriesTitle} 准备中` });
  const metadata = seriesComposedMetadata(series);

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const chapterLabel = row.chapterTitle || `第${row.chapterIndex}话`;
    const markDownloaded = () => {
      addMangaSeriesDownloadedChapters(series.localSeriesId, [
        { id: row.chapterId, title: row.chapterTitle || row.chapterId, index: row.chapterIndex },
      ]);
    };
    if (row.downloadStatus === 'done' && row.localPath && mangaLocalEntryExists(row.localPath)) {
      markDownloaded();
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
        data: Buffer.from(
          composeComicInfo(
            metadata,
            { title: chapterLabel, index: row.chapterIndex },
            pages.length,
          ),
          'utf8',
        ),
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
      markDownloaded();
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
