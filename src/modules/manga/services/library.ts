import { createHash } from 'node:crypto';
import path from 'node:path';

import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createTaskBatch, hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  listMangaLibrarySeries,
  listMangaRowsBySeries,
  updateMangaChapterState,
  upsertMangaSeriesChapters,
} from '../repositories/library.js';
import type { MangaLibrarySeriesSummaryRow } from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import type { MangaProviderKey } from '../types.js';
import { createCbz } from '../utils/cbz.js';
import type { CbzEntry } from '../utils/cbz.js';
import {
  buildMangaChapterPath,
  buildMangaCoverPath,
  buildMangaSeriesDirectory,
  buildMangaSeriesJsonPath,
  mangaLocalFileExists,
  readMangaLocalImage,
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

export type MangaLibraryProvider = MangaProviderKey | 'local';

export type MangaLibrarySeries = {
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
  seriesUrl: string;
  coverUrl?: string;
  localCoverPath?: string;
  description: string;
  tags: string[];
  chapterCount: number;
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

function summaryRowToSeries(row: MangaLibrarySeriesSummaryRow): MangaLibrarySeries {
  return {
    provider: row.provider as MangaLibraryProvider,
    providerName: row.providerName,
    seriesId: row.seriesId,
    title: row.seriesTitle || row.seriesId,
    seriesUrl: row.seriesUrl,
    ...(row.seriesCoverUrl ? { coverUrl: row.seriesCoverUrl } : {}),
    ...(row.localCoverPath ? { localCoverPath: row.localCoverPath } : {}),
    description: row.description,
    tags: parseStringArray(row.tags),
    chapterCount: Number(row.chapterCount ?? 0),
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
    ...(row.fileSize !== null ? { fileSize: row.fileSize } : {}),
    ...(row.downloadedAt ? { downloadedAt: row.downloadedAt.getTime() } : {}),
  };
}

function rowsToSeriesDetail(rows: MangaRow[]): MangaLibrarySeriesDetail | null {
  const first = rows[0];
  if (!first) return null;
  const downloadedCount = rows.filter((row) => row.downloadStatus === 'done').length;
  const failedCount = rows.filter((row) => row.downloadStatus === 'failed').length;
  return {
    series: {
      provider: first.provider as MangaLibraryProvider,
      providerName: first.providerName,
      seriesId: first.seriesId,
      title: first.seriesTitle || first.seriesId,
      seriesUrl: first.seriesUrl,
      ...(first.seriesCoverUrl ? { coverUrl: first.seriesCoverUrl } : {}),
      ...(first.localCoverPath ? { localCoverPath: first.localCoverPath } : {}),
      description: first.description,
      tags: parseStringArray(first.tags),
      chapterCount: rows.length,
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
  return {
    items: rows.map(summaryRowToSeries),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export function getMangaLibrarySeries(
  provider: MangaLibraryProvider,
  seriesId: string,
): MangaLibrarySeriesDetail | null {
  return rowsToSeriesDetail(listMangaRowsBySeries(provider, seriesId));
}

export async function getMangaLibraryCover(
  provider: MangaLibraryProvider,
  seriesId: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const rows = listMangaRowsBySeries(provider, seriesId);
  const coverPath =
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
      seriesTitle: string;
      chapterCount: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

function existingSeriesDirectory(rows: MangaRow[]): string | undefined {
  for (const row of rows) {
    if (row.localPath) return path.posix.dirname(row.localPath);
    if (row.localCoverPath) return path.posix.dirname(row.localCoverPath);
  }
  return undefined;
}

export async function startMangaDownload(input: {
  provider: string;
  seriesId: string;
  quality?: string;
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
  const scope = `${provider}:${seriesId}`;
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, scope)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }

  const series = await getMangaProviderSeriesRaw(provider, seriesId);
  const chapters = await getMangaProviderChapters(provider, seriesId);
  if (!chapters.length) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaChaptersEmpty',
    };
  }

  const existingRows = listMangaRowsBySeries(provider, seriesId);
  const seriesDirectory =
    existingSeriesDirectory(existingRows) ??
    buildMangaSeriesDirectory({
      date: new Date(),
      title: series.title,
      seriesId,
    });
  const localCoverPath =
    existingRows.find((row) => row.localCoverPath)?.localCoverPath ??
    buildMangaCoverPath(seriesDirectory);
  const usedIndexes = new Set<number>();
  const sortedChapters = [...chapters].sort(
    (a, b) => a.index - b.index || a.id.localeCompare(b.id),
  );
  const rowsInput = sortedChapters.map((chapter) => {
    let chapterIndex = Math.max(1, chapter.index || 1);
    while (usedIndexes.has(chapterIndex)) chapterIndex += 1;
    usedIndexes.add(chapterIndex);
    return {
      provider,
      providerName: getMangaProviderName(provider),
      seriesId,
      seriesTitle: series.title,
      seriesUrl: series.pageUrl ?? '',
      ...(series.coverUrl ? { seriesCoverUrl: series.coverUrl } : {}),
      description: series.description ?? '',
      tags: series.tags,
      metadata: {
        author: series.author,
        authors: series.authors,
        artists: series.artists,
        aliases: series.aliases,
        status: series.status,
        publishedAt: series.publishedAt,
        pageCount: series.pageCount,
      },
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      chapterIndex,
      ...(chapter.pageCount !== undefined ? { pageCount: chapter.pageCount } : {}),
      quality,
      localPath: buildMangaChapterPath(seriesDirectory, chapterIndex, chapter.title),
      localCoverPath,
    };
  });

  const rows = upsertMangaSeriesChapters(rowsInput);
  const batch = createTaskBatch({
    scope,
    tasks: [
      {
        type: TASK_TYPE.mangaDownloadSeries,
        title: `下载漫画：${series.title}`,
        scope,
        extra: {
          provider,
          seriesId,
          quality,
          title: series.title,
        },
      },
    ],
  });
  const task = batch.tasks[0];
  return {
    ok: true,
    batchId: batch.batchId,
    taskId: task?.id ?? '',
    seriesTitle: series.title,
    chapterCount: rows.length,
  };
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
  return JSON.stringify(
    {
      version: '1.0.0',
      metadata: {
        type: 'comicSeries',
        name: title,
        description_text: description,
        description_formatted: description,
        publisher: first.providerName,
        tags,
        ...(status ? { status } : {}),
      },
    },
    null,
    2,
  );
}

function composeComicInfo(row: MangaRow, pageCount: number): string {
  const metadata = parseMetadata(row.metadata);
  const authors = Array.isArray(metadata.authors)
    ? metadata.authors.filter((value): value is string => typeof value === 'string')
    : [];
  const fallbackAuthor = typeof metadata.author === 'string' ? metadata.author : '';
  const writer = authors.length ? authors.join(', ') : fallbackAuthor;
  const tags = parseStringArray(row.tags);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ComicInfo>',
    `  <Series>${escapeXml(row.seriesTitle || row.seriesId)}</Series>`,
    `  <Title>${escapeXml(row.chapterTitle || `第${row.chapterIndex}话`)}</Title>`,
    `  <Number>${row.chapterIndex}</Number>`,
    writer ? `  <Writer>${escapeXml(writer)}</Writer>` : '',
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
    provider: string;
    seriesId: string;
    quality: string;
  },
  onProgress?: (progress: MangaDownloadProgress) => void,
): Promise<MangaDownloadResult> {
  if (!isMangaProviderKey(input.provider)) throw new Error('漫画提供商不存在');
  const provider = input.provider;
  if (!isSupportedMangaQuality(provider, input.quality)) throw new Error('下载清晰度无效');
  const quality = input.quality;
  const rows = listMangaRowsBySeries(provider, input.seriesId);
  const first = rows[0];
  if (!first) throw new Error('本地漫画记录不存在');
  const seriesTitle = first.seriesTitle || first.seriesId;
  const seriesDirectory =
    existingSeriesDirectory(rows) ??
    buildMangaSeriesDirectory({ date: new Date(), title: seriesTitle, seriesId: input.seriesId });
  const coverPath = first.localCoverPath ?? buildMangaCoverPath(seriesDirectory);

  await writeMangaLocalFile(
    buildMangaSeriesJsonPath(seriesDirectory),
    Buffer.from(composeSeriesJson(first), 'utf8'),
  );

  if (first.seriesCoverUrl) {
    try {
      const cover = await fetchMangaProviderProxyImage(provider, first.seriesCoverUrl);
      const jpeg = await sharp(Buffer.from(cover.data))
        .rotate()
        .resize({ width: 1200, height: 1800, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();
      await writeMangaLocalFile(coverPath, jpeg);
      if (coverPath !== first.localCoverPath) {
        for (const row of rows) {
          if (row.localCoverPath !== coverPath) {
            updateMangaChapterState(row.id, { localCoverPath: coverPath });
          }
        }
      }
    } catch (error) {
      rootLogger.warn(
        { err: error, provider, seriesId: input.seriesId },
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
    if (row.downloadStatus === 'done' && row.localPath && mangaLocalFileExists(row.localPath)) {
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
      const pages = await getMangaProviderPagesRaw(provider, row.chapterId, { quality });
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
        const image = await fetchMangaProviderPageImage(provider, page, { quality });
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
        { err: error, provider, seriesId: input.seriesId, chapterId: row.chapterId },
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
