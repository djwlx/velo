import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { rootLogger } from '../../../libs/logger.js';
import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import type { MangaProviderKey } from '../types.js';
import { isSafeMangaProxyImageUrl } from '../utils/proxy.js';
import { normalizeMangaLibraryChapterOrder } from './chapter-files.js';
import { reorderMangaLibraryChapters, updateMangaLibraryChapter } from './chapters.js';
import { checkMangaLibraryUpdates, startMangaLibraryUpdates } from './library-updates.js';
import {
  deleteMangaLibraryChapter,
  deleteMangaLibrarySeries,
  getMangaLibraryCover,
  getMangaLibrarySeries,
  listMangaLibrary,
  resolveMangaLibraryLocalSeriesId,
  startMangaDownload,
} from './library.js';
import type { MangaLibraryProvider } from './library.js';
import { updateMangaLibraryMetadata } from './metadata.js';
import { getMangaLibraryChapterPages, readMangaLibraryChapterPage } from './preview.js';
import type { MangaProviderTestInput } from './providers.js';
import {
  fetchMangaProviderProxyImage,
  getMangaDownloadQualities,
  getMangaProviderChapters,
  getMangaProviderDownloadInfo,
  getMangaProviderPages,
  getMangaProviderSeries,
  isMangaProviderKey,
  isProviderReady,
  isSupportedMangaQuality,
  listMangaProviderSummaries,
  MangaProviderNotConfiguredError,
  searchMangaProvider,
  testMangaProviderConnection,
} from './providers.js';

function parsePage(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return 1;
  if (!/^\d+$/.test(value)) return undefined;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 1000 ? page : undefined;
}

function parsePageSize(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return 24;
  if (!/^\d+$/.test(value)) return undefined;
  const pageSize = Number(value);
  return Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 100 ? pageSize : undefined;
}

function resolveProviderKey(
  value: string | undefined,
  logger: { warn: (obj: Record<string, unknown>, msg: string) => void },
): MangaProviderKey | undefined {
  const key = value?.trim().toLowerCase() ?? '';
  if (isMangaProviderKey(key)) return key;
  logger.warn({ provider: value }, 'unknown manga provider requested');
  return undefined;
}

function resolveLibraryProvider(
  value: string | undefined,
  logger: { warn: (obj: Record<string, unknown>, msg: string) => void },
): MangaLibraryProvider | undefined {
  if (value?.trim().toLowerCase() === 'local') return 'local';
  return resolveProviderKey(value, logger);
}

function resolveLibraryLocalSeriesIdFromQuery(
  c: {
    req: { query: (key: string) => string | undefined };
  },
  logger: { warn: (obj: Record<string, unknown>, msg: string) => void },
): string | undefined {
  const localSeriesId = c.req.query('localSeriesId')?.trim() ?? '';
  if (localSeriesId) return localSeriesId.length <= 500 ? localSeriesId : undefined;
  const provider = resolveLibraryProvider(c.req.query('provider'), logger);
  if (!provider) return undefined;
  const seriesId = c.req.query('seriesId')?.trim() ?? '';
  if (!seriesId || seriesId.length > 500) return undefined;
  return resolveMangaLibraryLocalSeriesId(provider, seriesId);
}

export const listMangaProvidersHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success({ providers: listMangaProviderSummaries() }));
};

export const searchMangaHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const keyword = c.req.query('keyword')?.trim() ?? '';
  if (!keyword) {
    return c.json(fail('mangaKeywordRequired', ErrorCode.ValidationFailed), 400);
  }
  const page = parsePage(c.req.query('page'));
  if (page === undefined) {
    return c.json(fail('mangaPageInvalid', ErrorCode.ValidationFailed), 400);
  }
  if (!isProviderReady(provider)) {
    return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await searchMangaProvider(provider, {
      keyword,
      page,
      signal: c.req.raw.signal,
    });
    return c.json(success(result));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, keyword },
      'manga provider search failed',
    );
    return c.json(fail('mangaProviderSearchFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaProviderSeriesHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.param('key'), c.get('logger'));
  const id = c.req.param('id')?.trim() ?? '';
  if (!provider || !id) {
    return c.json(
      fail(!provider ? 'mangaProviderNotFound' : 'invalidRequest', ErrorCode.ValidationFailed),
      400,
    );
  }
  if (!isProviderReady(provider)) {
    return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await getMangaProviderSeries(provider, id, {
      signal: c.req.raw.signal,
    });
    return c.json(success(result));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, id },
      'manga provider series failed',
    );
    return c.json(fail('mangaProviderDetailFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaProviderChaptersHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.param('key'), c.get('logger'));
  const id = c.req.param('id')?.trim() ?? '';
  if (!provider || !id) {
    return c.json(
      fail(!provider ? 'mangaProviderNotFound' : 'invalidRequest', ErrorCode.ValidationFailed),
      400,
    );
  }
  if (!isProviderReady(provider)) {
    return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await getMangaProviderChapters(provider, id, {
      signal: c.req.raw.signal,
    });
    return c.json(success({ provider, seriesId: id, chapters: result }));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, id },
      'manga provider chapters failed',
    );
    return c.json(fail('mangaProviderChaptersFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaProviderPagesHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.param('key'), c.get('logger'));
  const id = c.req.param('id')?.trim() ?? '';
  if (!provider || !id) {
    return c.json(
      fail(!provider ? 'mangaProviderNotFound' : 'invalidRequest', ErrorCode.ValidationFailed),
      400,
    );
  }
  if (!isProviderReady(provider)) {
    return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await getMangaProviderPages(provider, id, {
      signal: c.req.raw.signal,
    });
    return c.json(success({ provider, chapterId: id, pages: result }));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, id },
      'manga provider pages failed',
    );
    return c.json(fail('mangaProviderPagesFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaDownloadInfoHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const seriesId = c.req.query('seriesId')?.trim() ?? '';
  if (!seriesId || seriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const quality =
    c.req.query('quality')?.trim() || getMangaDownloadQualities(provider)[0]?.value || 'original';
  if (!isSupportedMangaQuality(provider, quality)) {
    return c.json(fail('mangaDownloadInvalidQuality', ErrorCode.ValidationFailed), 400);
  }
  try {
    const info = await getMangaProviderDownloadInfo(provider, seriesId, quality, {
      signal: c.req.raw.signal,
    });
    return c.json(success(info));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, seriesId },
      'manga download info failed',
    );
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaQualitiesHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  return c.json(
    success({
      provider,
      qualities: getMangaDownloadQualities(provider).map((option) => ({ ...option })),
    }),
  );
};

export const listMangaLibraryHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePage(c.req.query('page'));
  const pageSize = parsePageSize(c.req.query('pageSize'));
  if (page === undefined || pageSize === undefined) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const keyword = c.req.query('keyword')?.trim() ?? '';
  return c.json(success(listMangaLibrary({ ...(keyword ? { keyword } : {}), page, pageSize })));
};

export const getMangaLibrarySeriesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const localSeriesId = resolveLibraryLocalSeriesIdFromQuery(c, c.get('logger'));
  if (!localSeriesId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (!getMangaLibrarySeries(localSeriesId)) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  await normalizeMangaLibraryChapterOrder(localSeriesId);
  const result = getMangaLibrarySeries(localSeriesId);
  if (!result) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
};

export const getMangaLibraryCoverHandler: Handler = async (c) => {
  const localSeriesId = resolveLibraryLocalSeriesIdFromQuery(c, c.get('logger'));
  if (!localSeriesId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const cover = await getMangaLibraryCover(localSeriesId);
  if (!cover) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return new Response(Buffer.from(cover.data), {
    status: 200,
    headers: {
      'Content-Type': cover.contentType,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

export const updateMangaLibraryMetadataHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  let localSeriesId = typeof record.localSeriesId === 'string' ? record.localSeriesId.trim() : '';
  if (localSeriesId) {
    if (localSeriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
  } else {
    const provider = resolveLibraryProvider(
      typeof record.provider === 'string' ? record.provider : '',
      c.get('logger'),
    );
    if (!provider) {
      return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
    }
    const seriesId = typeof record.seriesId === 'string' ? record.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    localSeriesId = resolveMangaLibraryLocalSeriesId(provider, seriesId) ?? '';
    if (!localSeriesId) {
      return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
    }
  }
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  if (!title || title.length > 300) {
    return c.json(fail('mangaMetadataTitleInvalid', ErrorCode.ValidationFailed), 400);
  }
  if (record.description !== undefined && typeof record.description !== 'string') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const description = typeof record.description === 'string' ? record.description.trim() : '';
  if (description.length > 10000) {
    return c.json(fail('mangaMetadataDescriptionInvalid', ErrorCode.ValidationFailed), 400);
  }
  if (!Array.isArray(record.tags) || record.tags.some((tag) => typeof tag !== 'string')) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const tags = [...new Set(record.tags.map((tag) => (tag as string).trim()).filter(Boolean))];
  if (tags.length > 100 || tags.some((tag) => tag.length > 50)) {
    return c.json(fail('mangaMetadataTagsInvalid', ErrorCode.ValidationFailed), 400);
  }
  let authors: string[] | undefined;
  if (record.authors !== undefined) {
    if (!Array.isArray(record.authors) || record.authors.some((item) => typeof item !== 'string')) {
      return c.json(fail('mangaMetadataAuthorsInvalid', ErrorCode.ValidationFailed), 400);
    }
    authors = [...new Set(record.authors.map((item) => (item as string).trim()).filter(Boolean))];
    if (authors.length > 20 || authors.some((author) => author.length > 100)) {
      return c.json(fail('mangaMetadataAuthorsInvalid', ErrorCode.ValidationFailed), 400);
    }
  }
  let status: string | undefined;
  if (record.status !== undefined) {
    if (
      typeof record.status !== 'string' ||
      !['', 'ongoing', 'completed'].includes(record.status.trim())
    ) {
      return c.json(fail('mangaMetadataStatusInvalid', ErrorCode.ValidationFailed), 400);
    }
    status = record.status.trim();
  }
  let publisher: string | undefined;
  if (record.publisher !== undefined) {
    if (typeof record.publisher !== 'string' || record.publisher.trim().length > 200) {
      return c.json(fail('mangaMetadataPublisherInvalid', ErrorCode.ValidationFailed), 400);
    }
    publisher = record.publisher.trim();
  }
  try {
    const result = await updateMangaLibraryMetadata(localSeriesId, {
      title,
      description,
      tags,
      ...(authors !== undefined ? { authors } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(publisher !== undefined ? { publisher } : {}),
    });
    if (!result) {
      return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
    }
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'update manga library metadata failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
  const detail = getMangaLibrarySeries(localSeriesId);
  if (!detail) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(detail));
};

export const deleteMangaLibrarySeriesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  let localSeriesId = typeof record.localSeriesId === 'string' ? record.localSeriesId.trim() : '';
  if (localSeriesId) {
    if (localSeriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
  } else {
    const provider = resolveLibraryProvider(
      typeof record.provider === 'string' ? record.provider : '',
      c.get('logger'),
    );
    if (!provider) {
      return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
    }
    const seriesId = typeof record.seriesId === 'string' ? record.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    localSeriesId = resolveMangaLibraryLocalSeriesId(provider, seriesId) ?? '';
    if (!localSeriesId) {
      return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
    }
  }
  try {
    const result = await deleteMangaLibrarySeries(localSeriesId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success({ deletedChapters: result.deletedChapters }));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'delete manga library series failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const deleteMangaLibraryChapterHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const chapterId = parsePositiveChapterId(c.req.param('id'));
  if (!chapterId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await deleteMangaLibraryChapter(chapterId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success({ deletedChapters: result.deletedChapters }));
  } catch (error) {
    rootLogger.error({ err: error, chapterId }, 'delete manga library chapter failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const checkMangaLibraryUpdatesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const result = await checkMangaLibraryUpdates({ signal: c.req.raw.signal });
  return c.json(success(result));
};

export const checkMangaLibrarySeriesUpdatesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = typeof record.localSeriesId === 'string' ? record.localSeriesId.trim() : '';
  if (!localSeriesId || localSeriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (!getMangaLibrarySeries(localSeriesId)) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  const result = await checkMangaLibraryUpdates({
    signal: c.req.raw.signal,
    localSeriesId,
  });
  return c.json(success(result));
};

export const updateMangaLibrarySeriesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record || !Array.isArray(record.items) || record.items.length === 0) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (record.items.length > 200) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const targets: Array<{ localSeriesId: string }> = [];
  for (const rawItem of record.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    const item = rawItem as Record<string, unknown>;
    let localSeriesId = typeof item.localSeriesId === 'string' ? item.localSeriesId.trim() : '';
    if (localSeriesId) {
      if (localSeriesId.length > 500) {
        return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
      }
    } else {
      const provider = typeof item.provider === 'string' ? item.provider.trim().toLowerCase() : '';
      const seriesId = typeof item.seriesId === 'string' ? item.seriesId.trim() : '';
      if (!isMangaProviderKey(provider) || !seriesId || seriesId.length > 500) {
        return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
      }
      localSeriesId = resolveMangaLibraryLocalSeriesId(provider, seriesId) ?? '';
      if (!localSeriesId) {
        return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
      }
    }
    targets.push({ localSeriesId });
  }
  try {
    const result = await startMangaLibraryUpdates(targets);
    return c.json(success(result));
  } catch (error) {
    rootLogger.error({ err: error }, 'update manga library series failed');
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

function parsePositiveChapterId(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export const updateMangaLibraryChapterHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const chapterId = parsePositiveChapterId(c.req.param('id'));
  if (!chapterId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const hasTitle = record.title !== undefined;
  const hasIndex = record.index !== undefined;
  if (!hasTitle && !hasIndex) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  let title: string | undefined;
  if (hasTitle) {
    if (typeof record.title !== 'string') {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    title = record.title.trim();
    if (!title || title.length > 300) {
      return c.json(fail('mangaChapterTitleInvalid', ErrorCode.ValidationFailed), 400);
    }
  }
  let index: number | undefined;
  if (hasIndex) {
    if (
      typeof record.index !== 'number' ||
      !Number.isSafeInteger(record.index) ||
      record.index < 1
    ) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    index = record.index;
  }
  try {
    const result = await updateMangaLibraryChapter(chapterId, {
      ...(title !== undefined ? { title } : {}),
      ...(index !== undefined ? { index } : {}),
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success({ id: result.id, title: result.title, index: result.index }));
  } catch (error) {
    rootLogger.error({ err: error, chapterId }, 'update manga library chapter failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const reorderMangaLibraryChaptersHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = typeof record.localSeriesId === 'string' ? record.localSeriesId.trim() : '';
  if (!localSeriesId || localSeriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (
    !Array.isArray(record.chapterIds) ||
    record.chapterIds.length === 0 ||
    record.chapterIds.length > 10000
  ) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const chapterIds: number[] = [];
  for (const value of record.chapterIds) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    chapterIds.push(value);
  }
  try {
    const result = await reorderMangaLibraryChapters(localSeriesId, chapterIds);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success({ chapterIds: result.chapterIds }));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'reorder manga library chapters failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const getMangaLibraryChapterPagesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const chapterId = parsePositiveChapterId(c.req.param('id'));
  if (!chapterId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = await getMangaLibraryChapterPages(chapterId);
  if (!result) {
    return c.json(fail('mangaLibraryChapterNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
};

export const getMangaLibraryChapterPageHandler: Handler = async (c) => {
  const chapterId = parsePositiveChapterId(c.req.param('id'));
  const pageIndex = parsePositiveChapterId(c.req.param('index'));
  if (!chapterId || !pageIndex) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const page = await readMangaLibraryChapterPage(chapterId, pageIndex);
  if (!page) {
    return c.json(fail('mangaLibraryPageNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return new Response(Buffer.from(page.data), {
    status: 200,
    headers: {
      'Content-Type': page.contentType,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

export const downloadMangaLibraryHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const provider = typeof record.provider === 'string' ? record.provider : '';
  const seriesId = typeof record.seriesId === 'string' ? record.seriesId : '';
  const quality = typeof record.quality === 'string' ? record.quality : undefined;
  const targetLocalSeriesId =
    typeof record.targetLocalSeriesId === 'string' ? record.targetLocalSeriesId : undefined;
  try {
    const result = await startMangaDownload({
      provider,
      seriesId,
      quality,
      ...(targetLocalSeriesId ? { targetLocalSeriesId } : {}),
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider, seriesId },
      'start manga download failed',
    );
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaProxyImageHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const url = c.req.query('url')?.trim() ?? '';
  if (!isSafeMangaProxyImageUrl(url)) {
    return c.json(fail('mangaImageUrlInvalid', ErrorCode.ValidationFailed), 400);
  }
  if (!isProviderReady(provider)) {
    return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
  }
  try {
    const image = await fetchMangaProviderProxyImage(provider, url, {
      signal: c.req.raw.signal,
    });
    if (!image.contentType.toLowerCase().startsWith('image/')) {
      return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
    }
    return new Response(Buffer.from(image.data), {
      status: 200,
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider },
      'manga proxy image failed',
    );
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

function parseTestInput(body: unknown): MangaProviderTestInput | undefined {
  if (body === null || body === undefined) return {};
  if (typeof body !== 'object' || Array.isArray(body)) return undefined;
  const record = body as Record<string, unknown>;
  const input: MangaProviderTestInput = {};
  for (const key of ['email', 'username', 'password', 'baseUrl', 'cookie'] as const) {
    const value = record[key];
    if (value === undefined) continue;
    if (typeof value !== 'string') return undefined;
    input[key] = value;
  }
  return input;
}

export const testMangaProviderHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.param('key'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const rawBody = await c.req.text();
  let body: unknown;
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
  }
  const input = parseTestInput(body);
  if (!input) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await testMangaProviderConnection(provider, { signal: c.req.raw.signal }, input);
    return c.json(success({ provider, ...result }));
  } catch (error) {
    if (error instanceof MangaProviderNotConfiguredError) {
      return c.json(fail('mangaProviderNotConfigured', ErrorCode.ValidationFailed), 400);
    }
    c.get('logger').error(
      { error: error instanceof Error ? error.message : 'unknown error', provider },
      'manga provider test failed',
    );
    return c.json(
      success({
        provider,
        available: false,
        message: error instanceof Error ? error.message : '连接失败',
      }),
    );
  }
};
