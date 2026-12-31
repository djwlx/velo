import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import {
  getMangaSeriesByLink,
  getMangaSeriesByLocalSeriesId,
  insertMangaSeries,
  listMangaSeries,
  parseMangaDownloadedChapters,
  updateMangaSeriesDownloadedChapters,
  updateMangaSeriesLink,
  updateMangaSeriesMetadata,
  updateMangaSeriesUpdatePending,
} from '../repositories/library.js';
import type { MangaSeriesRow } from '../schema.js';
import type { MangaLibraryDownloadedChapter, MangaProviderKey } from '../types.js';
import { buildMangaLocalSeriesId } from '../utils/series.js';
import { providerSeriesMetadata, startMangaDownload } from './library.js';
import type { StartMangaDownloadResult } from './library.js';
import {
  getMangaDownloadQualities,
  getMangaProviderChapters,
  getMangaProviderName,
  getMangaProviderSeriesRaw,
  isMangaProviderKey,
  isProviderReady,
  MangaProviderNotConfiguredError,
} from './providers.js';

export type MangaFollowSeries = {
  followId: string;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  seriesUrl: string;
  coverUrl?: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
  publisher: string;
  quality: string;
  includedCount: number;
  downloadedCount: number;
  downloadedChapters: MangaLibraryDownloadedChapter[];
  updatePending: boolean;
  updatedAt: number;
};

export type MangaFollowListResult = {
  items: MangaFollowSeries[];
  total: number;
  page: number;
  pageSize: number;
};

export type MangaFollowResult =
  | { ok: true; follow: MangaFollowSeries }
  | {
      ok: false;
      status: 400 | 404 | 409 | 502;
      code: ErrorCode;
      message: MessageKey;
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

function followQuality(row: MangaSeriesRow): string {
  const metadata = parseMetadata(row.metadata);
  const provider = isMangaProviderKey(row.linkProvider ?? '')
    ? (row.linkProvider as MangaProviderKey)
    : undefined;
  if (!provider) return 'original';
  const stored = typeof metadata.followQuality === 'string' ? metadata.followQuality : '';
  const options = getMangaDownloadQualities(provider);
  if (stored && options.some((option) => option.value === stored)) return stored;
  return options[0]?.value ?? 'original';
}

function followMetadata(row: MangaSeriesRow): {
  authors: string[];
  status: string;
  publisher: string;
} {
  const metadata = parseMetadata(row.metadata);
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

function toFollowSeries(row: MangaSeriesRow, downloadedCount?: number): MangaFollowSeries {
  const provider = isMangaProviderKey(row.linkProvider ?? '')
    ? (row.linkProvider as MangaProviderKey)
    : 'picacg';
  const info = followMetadata(row);
  const downloadedChapters = parseMangaDownloadedChapters(row.downloadedChapters);
  return {
    followId: row.localSeriesId,
    provider,
    providerName: row.linkProviderName || getMangaProviderName(provider),
    seriesId: row.linkSeriesId ?? '',
    title: row.seriesTitle || row.linkSeriesTitle || row.localSeriesId,
    seriesUrl: row.linkSeriesUrl,
    ...(row.linkSeriesCoverUrl ? { coverUrl: row.linkSeriesCoverUrl } : {}),
    description: row.description,
    tags: parseStringArray(row.tags),
    authors: info.authors,
    status: info.status,
    publisher: info.publisher,
    quality: followQuality(row),
    includedCount: downloadedChapters.length,
    downloadedCount: downloadedCount ?? downloadedChapters.length,
    downloadedChapters,
    updatePending: row.updatePending,
    updatedAt: row.updatedAt.getTime(),
  };
}

export function listMangaFollows(options: {
  keyword?: string;
  filter?: 'pendingUpdate';
  page: number;
  pageSize: number;
}): MangaFollowListResult {
  const { rows, total } = listMangaSeries({
    ...(options.keyword ? { keyword: options.keyword } : {}),
    ...(options.filter ? { filter: options.filter } : {}),
    page: options.page,
    pageSize: options.pageSize,
  });
  return {
    items: rows.map((row) => toFollowSeries(row, Number(row.downloadedCount ?? 0))),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export async function addMangaFollow(input: {
  provider: string;
  seriesId: string;
  quality?: string;
}): Promise<MangaFollowResult> {
  const providerValue = input.provider.trim().toLowerCase();
  const seriesId = input.seriesId.trim();
  if (!seriesId || seriesId.length > 500 || !isMangaProviderKey(providerValue)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const provider = providerValue;
  if (!isProviderReady(provider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }
  const quality =
    input.quality?.trim() || getMangaDownloadQualities(provider)[0]?.value || 'original';
  if (!getMangaDownloadQualities(provider).some((option) => option.value === quality)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaDownloadInvalidQuality',
    };
  }
  let series;
  try {
    series = await getMangaProviderSeriesRaw(provider, seriesId);
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'mangaProviderNotConfigured',
      };
    }
    rootLogger.warn({ err: error, provider, seriesId }, 'fetch manga series for follow failed');
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderDetailFailed',
    };
  }

  const existingByLink = getMangaSeriesByLink(provider, seriesId);
  const localSeriesId =
    existingByLink?.localSeriesId ?? buildMangaLocalSeriesId(provider, seriesId);
  let row = getMangaSeriesByLocalSeriesId(localSeriesId);
  const metadata = {
    ...providerSeriesMetadata(series),
    followQuality: quality,
  };
  if (!row) {
    row = insertMangaSeries({
      localSeriesId,
      seriesTitle: series.title || seriesId,
      description: series.description ?? '',
      tags: series.tags ?? [],
      metadata,
      metadataMissing: false,
      organized: false,
    });
  } else {
    updateMangaSeriesMetadata(localSeriesId, {
      seriesTitle: series.title || row.seriesTitle || seriesId,
      description: series.description ?? row.description,
      tags: series.tags?.length ? series.tags : parseStringArray(row.tags),
      metadata: { ...parseMetadata(row.metadata), ...metadata },
      metadataMissing: false,
      linkSeriesCoverUrl: series.coverUrl ?? null,
    });
  }
  updateMangaSeriesLink(localSeriesId, {
    provider,
    providerName: getMangaProviderName(provider),
    seriesId,
    title: series.title || seriesId,
    url: series.pageUrl ?? '',
    coverUrl: series.coverUrl ?? null,
  });
  row = getMangaSeriesByLocalSeriesId(localSeriesId);
  if (!row) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return { ok: true, follow: toFollowSeries(row) };
}

export async function setMangaFollowIncludedChapters(input: {
  followId: string;
  chapterIds: readonly string[];
}): Promise<MangaFollowResult> {
  const followId = input.followId.trim();
  if (!followId || followId.length > 500 || input.chapterIds.length > 10000) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (input.chapterIds.some((id) => typeof id !== 'string')) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const series = getMangaSeriesByLocalSeriesId(followId);
  if (!series || !series.linkProvider || !series.linkSeriesId) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  if (!isMangaProviderKey(series.linkProvider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotFound',
    };
  }
  if (!isProviderReady(series.linkProvider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotConfigured',
    };
  }
  let remoteChapters;
  try {
    remoteChapters = await getMangaProviderChapters(series.linkProvider, series.linkSeriesId);
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'mangaProviderNotConfigured',
      };
    }
    rootLogger.warn(
      { err: error, followId, provider: series.linkProvider, seriesId: series.linkSeriesId },
      'fetch manga chapters for included selection failed',
    );
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'mangaProviderChaptersFailed',
    };
  }
  const selectedIds = new Set(input.chapterIds.map((id) => id.trim()).filter(Boolean));
  const selected = remoteChapters
    .filter((chapter) => selectedIds.has(chapter.id))
    .sort((a, b) => a.index - b.index || a.id.localeCompare(b.id))
    .map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      index: chapter.index,
    }));
  updateMangaSeriesDownloadedChapters(followId, selected);
  updateMangaSeriesUpdatePending(
    followId,
    remoteChapters.some((chapter) => !selectedIds.has(chapter.id)),
  );
  const row = getMangaSeriesByLocalSeriesId(followId);
  if (!row) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return { ok: true, follow: toFollowSeries(row) };
}

export async function downloadMangaFollow(input: {
  followId: string;
  quality?: string;
  chapterIds?: readonly string[];
}): Promise<StartMangaDownloadResult> {
  const followId = input.followId.trim();
  if (!followId || followId.length > 500) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const series = getMangaSeriesByLocalSeriesId(followId);
  if (!series || !series.linkProvider || !series.linkSeriesId) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  if (!isMangaProviderKey(series.linkProvider)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaProviderNotFound',
    };
  }
  const quality = input.quality?.trim() || followQuality(series);
  if (
    input.quality &&
    !getMangaDownloadQualities(series.linkProvider).some((option) => option.value === quality)
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaDownloadInvalidQuality',
    };
  }
  // 持久化所选清晰度，后续更新沿用。
  const metadata = { ...parseMetadata(series.metadata), followQuality: quality };
  updateMangaSeriesMetadata(series.localSeriesId, {
    metadata,
    metadataMissing: false,
  });
  return startMangaDownload({
    provider: series.linkProvider,
    seriesId: series.linkSeriesId,
    quality,
    targetLocalSeriesId: series.localSeriesId,
    ...(input.chapterIds?.length ? { chapterIds: input.chapterIds } : {}),
  });
}
