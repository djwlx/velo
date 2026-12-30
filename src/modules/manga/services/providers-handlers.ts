import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import type { MangaProviderKey } from '../types.js';
import { isSafeMangaProxyImageUrl } from '../utils/proxy.js';
import {
  getMangaLibraryCover,
  getMangaLibrarySeries,
  listMangaLibrary,
  startMangaDownload,
} from './library.js';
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

export const getMangaLibrarySeriesHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const seriesId = c.req.query('seriesId')?.trim() ?? '';
  if (!seriesId || seriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = getMangaLibrarySeries(provider, seriesId);
  if (!result) {
    return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
};

export const getMangaLibraryCoverHandler: Handler = async (c) => {
  const provider = resolveProviderKey(c.req.query('provider'), c.get('logger'));
  if (!provider) {
    return c.json(fail('mangaProviderNotFound', ErrorCode.ValidationFailed), 400);
  }
  const seriesId = c.req.query('seriesId')?.trim() ?? '';
  if (!seriesId || seriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const cover = await getMangaLibraryCover(provider, seriesId);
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

export const downloadMangaLibraryHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const provider = typeof record.provider === 'string' ? record.provider : '';
  const seriesId = typeof record.seriesId === 'string' ? record.seriesId : '';
  const quality = typeof record.quality === 'string' ? record.quality : undefined;
  try {
    const result = await startMangaDownload({ provider, seriesId, quality });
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
